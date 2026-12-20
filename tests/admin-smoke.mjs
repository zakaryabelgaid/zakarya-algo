import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@libsql/client";
import { hash } from "@node-rs/argon2";

const port = 4331;
const base = `http://127.0.0.1:${port}`;
const tempDir = path.join(os.tmpdir(), "opencode", `zakarya-admin-test-${randomUUID()}`);
const dbPath = path.join(tempDir, "test.db");
fs.mkdirSync(tempDir, { recursive: true });

const db = createClient({ url: `file:${dbPath}` });
for (const file of fs
  .readdirSync("db/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort()) {
  await db.executeMultiple(fs.readFileSync(path.join("db/migrations", file), "utf8"));
}

const lessonId = randomUUID();
const now = Date.now();
await db.execute({
  sql: `INSERT INTO lessons (id, slug, year, semester, order_index, minutes, status, is_override, created_at, updated_at)
    VALUES (?, 'test-lesson', 1, 1, 99, 10, 'published', 0, ?, ?)`,
  args: [lessonId, now, now],
});
for (const lang of ["fr", "ar", "en"]) {
  await db.execute({
    sql: `INSERT INTO lesson_translations
      (id, lesson_id, lang, title, description, body, status, is_override, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'published', 0, ?)`,
    args: [
      randomUUID(),
      lessonId,
      lang,
      `Test lesson ${lang}`,
      `Description ${lang}`,
      `## Explanation\n\nTest body ${lang}.\n\n<Exercise n="1" level="easy" type="write">\n<div slot="statement">Statement</div>\n<div slot="hint">Hint</div>\n<div slot="solution">\`\`\`c\nint x = 1;\n\`\`\`</div>\n<div slot="explanation">Explanation</div>\n</Exercise>\n`,
      now,
    ],
  });
}
await db.execute({
  sql: `INSERT INTO resources
    (id, url, title_fr, title_ar, title_en, description_fr, description_ar, description_en, attribution, position, active, updated_at)
    VALUES (?, 'https://example.com/', 'Ressource', 'مورد', 'Resource', 'Description', 'وصف', 'Description', 'Test', 0, 1, ?)`,
  args: [randomUUID(), now],
});
await db.execute({
  sql: `INSERT INTO study_tips (id, lang, title, ordered, items, position, status, updated_at)
    VALUES (?, 'fr', 'Test tip', 1, '["One","Two"]', 0, 'published', ?)`,
  args: [randomUUID(), now],
});
await db.execute({
  sql: `INSERT INTO cheatsheet_sections (id, lang, title, body, position, status, updated_at)
    VALUES (?, 'fr', 'Test section', 'A **test** section.\n\n\`\`\`c\nint x;\n\`\`\`', 0, 'published', ?)`,
  args: [randomUUID(), now],
});
await db.execute({
  sql: `INSERT INTO settings (key, value, updated_at) VALUES ('contact_email', 'test@example.com', ?)`,
  args: [now],
});

const password = randomBytes(24).toString("base64url");
const passwordHash = await hash(password, {
  algorithm: 2,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
  outputLen: 32,
});
const sessionSecret = randomBytes(48).toString("base64url");
const username = "test-owner";

const child = spawn(
  process.execPath,
  ["node_modules/astro/astro.js", "dev", "--port", String(port), "--host", "127.0.0.1"],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: `file:${dbPath}`,
      ADMIN_USERNAME: username,
      ADMIN_PASSWORD_HASH: passwordHash,
      ADMIN_SESSION_SECRET: sessionSecret,
      ADMIN_SESSION_TTL_SECONDS: "3600",
      ADMIN_SESSION_IDLE_SECONDS: "1800",
      ANALYTICS_HASH_SECRET: sessionSecret,
      NODE_ENV: "development",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let serverLog = "";
child.stdout.on("data", (chunk) => (serverLog += String(chunk)));
child.stderr.on("data", (chunk) => (serverLog += String(chunk)));

const results = {};
const assert = (name, condition, detail = "") => {
  results[name] = condition ? "ok" : `FAIL ${detail}`;
  if (!condition) throw new Error(`${name} failed: ${detail}`);
};

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(`${base}/control/`);
      if (response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Server did not start.\n${serverLog}`);
}

try {
  await waitForServer();

  const unauthorized = await fetch(`${base}/control/dashboard/`, { redirect: "manual" });
  assert("unauthorized dashboard redirects", [302, 303, 307].includes(unauthorized.status), String(unauthorized.status));

  const loginRequest = (loginPassword) =>
    fetch(`${base}/api/admin/login/`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: base,
        "sec-fetch-site": "same-origin",
      },
      body: JSON.stringify({ username, password: loginPassword }),
      redirect: "manual",
    });

  const wrongLogin = await loginRequest(`${password}-wrong`);
  assert("wrong password rejected", wrongLogin.status === 401, String(wrongLogin.status));
  await wrongLogin.arrayBuffer();

  const login = await loginRequest(password);
  const loginText = await login.text();
  let loginBody = {};
  try {
    loginBody = JSON.parse(loginText);
  } catch {}
  assert(
    "login succeeds",
    login.status === 200 && loginBody.ok === true,
    `${login.status} location=${login.headers.get("location")} type=${login.headers.get("content-type")} body=${loginText.slice(0, 120)}`,
  );
  const setCookies = login.headers.getSetCookie();
  const cookies = setCookies.map((cookie) => cookie.split(";")[0]).join("; ");
  const csrf = cookies.match(/zakarya_csrf=([^;]+)/)?.[1];
  assert("session and csrf cookies set", Boolean(csrf), cookies);

  const adminPages = [
    ["dashboard", "/control/dashboard/"],
    ["analytics", "/control/analytics/"],
    ["lessons", "/control/lessons/"],
    ["lesson editor", "/control/lessons/test-lesson/"],
    ["exercises", "/control/exercises/"],
    ["tips", "/control/tips/"],
    ["cheatsheet", "/control/cheatsheet/"],
    ["resources", "/control/resources/"],
    ["history", "/control/history/"],
    ["activity", "/control/activity/"],
    ["settings", "/control/settings/"],
  ];
  for (const [name, adminPath] of adminPages) {
    const response = await fetch(`${base}${adminPath}`, { headers: { cookie: cookies } });
    const html = await response.text();
    assert(
      `page renders: ${name}`,
      response.status === 200 && !html.includes("Internal server error"),
      `${response.status} ${adminPath}`,
    );
    if (name === "dashboard") assert("dashboard shows overview", html.includes("Overview"), adminPath);
  }

  const badCsrf = await fetch(`${base}/api/admin/content/`, {
    method: "POST",
    headers: {
      cookie: cookies,
      "content-type": "application/json",
      origin: base,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({ entity: "lesson", action: "meta.update" }),
  });
  assert("content mutation rejects missing csrf", badCsrf.status === 403, String(badCsrf.status));

  const goodCsrf = await fetch(`${base}/api/admin/content/`, {
    method: "POST",
    headers: {
      cookie: cookies,
      "content-type": "application/json",
      "x-csrf-token": csrf,
      origin: base,
      "sec-fetch-site": "same-origin",
    },
    body: JSON.stringify({ entity: "lesson", action: "meta.update", lessonId: "missing" }),
  });
  assert("content mutation accepts valid csrf", goodCsrf.status === 400 || goodCsrf.status === 404, String(goodCsrf.status));

  const mutation = (body) =>
    fetch(`${base}/api/admin/content/`, {
      method: "POST",
      headers: {
        cookie: cookies,
        "content-type": "application/json",
        "x-csrf-token": csrf,
        origin: base,
        "sec-fetch-site": "same-origin",
      },
      body: JSON.stringify(body),
    });

  const translationUpdate = await mutation({
    entity: "lesson",
    action: "translation.update",
    lessonId,
    lang: "fr",
    title: "Updated test lesson",
    description: "Updated description",
    body: "## Updated\n\nNew body.",
    status: "draft",
  });
  assert("lesson translation update", translationUpdate.status === 200, String(translationUpdate.status));
  const storedTranslation = await db.execute({
    sql: "SELECT title, body, status, is_override FROM lesson_translations WHERE lesson_id = ? AND lang = 'fr'",
    args: [lessonId],
  });
  assert(
    "lesson translation persisted",
    storedTranslation.rows[0]?.title === "Updated test lesson" &&
      storedTranslation.rows[0]?.status === "draft" &&
      Number(storedTranslation.rows[0]?.is_override) === 1,
    JSON.stringify(storedTranslation.rows[0]),
  );

  const metaUpdate = await mutation({
    entity: "lesson",
    action: "meta.update",
    lessonId,
    year: 2,
    semester: "",
    orderIndex: 98,
    minutes: 15,
  });
  assert("lesson metadata update", metaUpdate.status === 200, String(metaUpdate.status));
  const storedLesson = await db.execute({
    sql: "SELECT year, semester, order_index, minutes FROM lessons WHERE id = ?",
    args: [lessonId],
  });
  assert(
    "lesson metadata persisted",
    Number(storedLesson.rows[0]?.year) === 2 &&
      storedLesson.rows[0]?.semester === null &&
      Number(storedLesson.rows[0]?.order_index) === 98 &&
      Number(storedLesson.rows[0]?.minutes) === 15,
    JSON.stringify(storedLesson.rows[0]),
  );

  const versions = await db.execute({
    sql: "SELECT COUNT(*) AS total FROM content_versions WHERE entity_id = ?",
    args: [lessonId],
  });
  assert("content versions created", Number(versions.rows[0]?.total) >= 2, JSON.stringify(versions.rows[0]));

  const exportResponse = await fetch(`${base}/api/admin/analytics-export/?range=7d`, {
    headers: { cookie: cookies },
  });
  assert(
    "analytics export",
    exportResponse.status === 200 && (exportResponse.headers.get("content-type") ?? "").includes("text/csv"),
    String(exportResponse.status),
  );

  const logout = await fetch(`${base}/api/admin/logout/`, {
    method: "POST",
    headers: {
      cookie: cookies,
      "content-type": "application/json",
      "x-csrf-token": csrf,
      origin: base,
      "sec-fetch-site": "same-origin",
    },
    body: "{}",
  });
  assert("logout succeeds", logout.status === 200, String(logout.status));

  const afterLogout = await fetch(`${base}/control/dashboard/`, {
    headers: { cookie: cookies },
    redirect: "manual",
  });
  assert("session is invalidated", [302, 303, 307].includes(afterLogout.status), String(afterLogout.status));

  for (let attempt = 0; attempt < 5; attempt++) {
    const failed = await loginRequest(`${password}-wrong-${attempt}`);
    await failed.arrayBuffer();
  }
  const limited = await loginRequest(`${password}-wrong-final`);
  assert("login rate limiting", limited.status === 429, String(limited.status));
  await limited.arrayBuffer();

} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 500));
  try {
    await db.close();
  } catch {}
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  console.log(JSON.stringify(results, null, 2));
}
