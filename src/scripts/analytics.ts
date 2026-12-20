type TrackPayload = {
  type: string;
  path?: string;
  lang?: string;
  lessonSlug?: string | null;
  query?: string;
  resultCount?: number;
  seconds?: number;
  done?: boolean;
  exerciseNumber?: number;
  level?: string;
  exerciseType?: string;
};

const endpoint = "/api/analytics/";

function makeEventId(): string {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replaceAll("-", "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function lessonSlug(): string | null {
  return (
    document.querySelector<HTMLElement>("[data-lesson-slug]")?.dataset.lessonSlug ??
    document.body.dataset.lessonSlug ??
    null
  );
}

function send(payload: TrackPayload) {
  const data = JSON.stringify({
    eventId: makeEventId(),
    path: window.location.pathname,
    lang: document.documentElement.lang,
    lessonSlug: lessonSlug(),
    ...payload,
  });
  try {
    const blob = new Blob([data], { type: "application/json" });
    if (navigator.sendBeacon?.(endpoint, blob)) return;
  } catch {}
  void fetch(endpoint, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: data,
    keepalive: true,
  }).catch(() => {});
}

send({ type: "pageview" });

let activeSince = document.visibilityState === "visible" ? Date.now() : null;
let activeMs = 0;

function pauseTimer() {
  if (activeSince !== null) {
    activeMs += Date.now() - activeSince;
    activeSince = null;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    activeSince = Date.now();
  } else {
    pauseTimer();
  }
});

window.addEventListener("pagehide", () => {
  pauseTimer();
  const seconds = Math.round(activeMs / 1000);
  if (seconds > 0) send({ type: "engagement", seconds });
});

document.querySelectorAll<HTMLElement>("[data-exercise]").forEach((exercise) => {
  const number = Number(exercise.dataset.ex?.replace(/^e/, ""));
  const level = exercise.dataset.level;
  const exerciseType = exercise.dataset.type;
  exercise.querySelectorAll<HTMLDetailsElement>("details.exercise-details").forEach((details) => {
    let tracked = false;
    details.addEventListener("toggle", () => {
      if (!details.open || tracked) return;
      tracked = true;
      send({
        type: details.classList.contains("exercise-solution") ? "exercise_solution" : "exercise_hint",
        exerciseNumber: number,
        level,
        exerciseType,
      });
    });
  });
  exercise.querySelector<HTMLInputElement>("[data-done]")?.addEventListener("change", (event) => {
    send({
      type: "exercise_done",
      exerciseNumber: number,
      level,
      exerciseType,
      done: (event.target as HTMLInputElement).checked,
    });
  });
});

document.addEventListener("za:analytics", (event) => {
  const detail = (event as CustomEvent<TrackPayload>).detail;
  if (detail?.type === "search") {
    send({
      type: "search",
      query: detail.query,
      resultCount: detail.resultCount,
    });
  }
});
