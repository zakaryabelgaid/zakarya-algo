type ApiResult = {
  ok?: boolean;
  error?: string;
  redirect?: string;
  message?: string;
  [key: string]: unknown;
};

const csrfMeta = () =>
  document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "";

async function apiRequest(url: string, body: unknown): Promise<ApiResult> {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      "x-csrf-token": csrfMeta(),
    },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as ApiResult;
  if (!response.ok) {
    throw new Error(data.error || `request_failed_${response.status}`);
  }
  return data;
}

function showToast(message: string, type: "success" | "error" = "success") {
  let region = document.querySelector<HTMLElement>("[data-toast-region]");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.dataset.toastRegion = "";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

/* ---------------- theme ---------------- */
document.querySelectorAll<HTMLElement>("[data-theme-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("za-admin-theme", next);
    } catch {}
  });
});

/* ---------------- password visibility ---------------- */
document.querySelectorAll<HTMLButtonElement>("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = button.closest(".password-wrap")?.querySelector<HTMLInputElement>("input");
    if (!input) return;
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    button.textContent = showing ? "Show" : "Hide";
    button.setAttribute("aria-pressed", String(!showing));
    button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    input.focus();
  });
});

/* ---------------- login ---------------- */
document.querySelectorAll<HTMLFormElement>("[data-login-form]").forEach((form) => {
  const errorBox = form.querySelector<HTMLElement>("[data-login-error]");
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const spinner = form.querySelector<HTMLElement>("[data-spinner]");
  const label = form.querySelector<HTMLElement>(".btn-label");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!errorBox || !submit) return;
    errorBox.hidden = true;
    submit.disabled = true;
    if (spinner) spinner.hidden = false;
    if (label) label.textContent = "Checking…";

    const data = new FormData(form);
    try {
      const result = await apiRequest("/api/admin/login/", {
        username: String(data.get("username") ?? ""),
        password: String(data.get("password") ?? ""),
      });
      window.location.href = result.redirect || "/control/dashboard/";
    } catch (error) {
      const code = error instanceof Error ? error.message : "request_failed";
      errorBox.textContent =
        code === "invalid_credentials"
          ? "Invalid username or password."
          : code === "too_many_attempts"
            ? "Too many attempts. Please wait and try again."
            : code === "admin_not_configured"
              ? "The control center is not configured yet."
              : code === "database_not_configured"
                ? "The database is not configured yet."
                : code === "internal_error"
                  ? "Server error. Check the deployment logs."
                  : "Unable to sign in right now. Please try again.";
      errorBox.hidden = false;
      submit.disabled = false;
      if (spinner) spinner.hidden = true;
      if (label) label.textContent = "Enter control center";
      form.querySelector<HTMLInputElement>('input[name="password"]')?.focus();
    }
  });
});

/* ---------------- logout ---------------- */
document.querySelectorAll<HTMLElement>("[data-logout]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      const result = await apiRequest("/api/admin/logout/", {});
      window.location.href = result.redirect || "/control/";
    } catch {
      showToast("Could not sign out. Try again.", "error");
    }
  });
});

/* ---------------- generic API forms ---------------- */
document.querySelectorAll<HTMLFormElement>("[data-api-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return;
    const endpoint = form.dataset.apiEndpoint;
    if (!endpoint) return;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const spinner = form.querySelector<HTMLElement>("[data-spinner]");
    submit?.setAttribute("disabled", "");
    if (spinner) spinner.hidden = false;

    const formData = new FormData(form);
    const payload: Record<string, unknown> = {};
    for (const key of new Set(formData.keys())) {
      const values = formData.getAll(key);
      const field = form.elements.namedItem(key);
      if (field instanceof HTMLInputElement && field.type === "checkbox") {
        payload[key] = field.checked;
      } else if (field instanceof HTMLSelectElement && field.multiple) {
        payload[key] = values;
      } else if (values.length > 1) {
        payload[key] = values;
      } else {
        payload[key] = values[0];
      }
    }
    // Unchecked checkboxes are absent from FormData; send them explicitly.
    for (const element of form.elements) {
      if (
        element instanceof HTMLInputElement &&
        element.type === "checkbox" &&
        element.name &&
        !formData.has(element.name)
      ) {
        payload[element.name] = false;
      }
    }

    try {
      const result = await apiRequest(endpoint, payload);
      if (result.redirect) {
        window.location.href = result.redirect;
        return;
      }
      showToast(result.message || "Saved.");
      if (form.hasAttribute("data-reload")) {
        window.setTimeout(() => window.location.reload(), 450);
      } else {
        submit?.removeAttribute("disabled");
        if (spinner) spinner.hidden = true;
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "request_failed";
      showToast(code.replaceAll("_", " "), "error");
      submit?.removeAttribute("disabled");
      if (spinner) spinner.hidden = true;
    }
  });
});

/* ---------------- language tabs ---------------- */
document.querySelectorAll<HTMLElement>("[data-lang-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const lang = tab.dataset.langTab;
    if (!lang) return;
    document.querySelectorAll<HTMLElement>("[data-lang-tab]").forEach((item) => {
      const active = item.dataset.langTab === lang;
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
    });
    document.querySelectorAll<HTMLElement>("[data-lang-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.langPanel !== lang;
    });
  });
});

/* ---------------- sidebar drawer ---------------- */
const adminShell = document.querySelector<HTMLElement>(".admin-shell");
document.querySelectorAll<HTMLElement>("[data-sidebar-open]").forEach((button) => {
  button.addEventListener("click", () => {
    if (adminShell) adminShell.dataset.sidebarOpen = "true";
  });
});
document.querySelectorAll<HTMLElement>("[data-sidebar-close]").forEach((button) => {
  button.addEventListener("click", () => {
    if (adminShell) delete adminShell.dataset.sidebarOpen;
  });
});

/* ---------------- command palette ---------------- */
const commandDialog = document.querySelector<HTMLDialogElement>("[data-command-dialog]");
const commandInput = commandDialog?.querySelector<HTMLInputElement>("[data-command-input]");
const commandItems = [...(commandDialog?.querySelectorAll<HTMLElement>("[data-command-item]") ?? [])];

function openCommand() {
  if (!commandDialog) return;
  if (typeof commandDialog.showModal === "function") commandDialog.showModal();
  else commandDialog.setAttribute("open", "");
  commandInput?.focus();
  commandInput?.select();
}

document.querySelectorAll<HTMLElement>("[data-command-open]").forEach((button) => {
  button.addEventListener("click", openCommand);
});

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openCommand();
  }
});

commandInput?.addEventListener("input", () => {
  const query = commandInput.value.trim().toLowerCase();
  commandItems.forEach((item) => {
    item.hidden = Boolean(query) && !item.textContent?.toLowerCase().includes(query);
  });
});

/* ---------------- flash messages ---------------- */
document.querySelectorAll<HTMLElement>("[data-flash]").forEach((element) => {
  const message = element.dataset.message;
  if (message) showToast(message, element.dataset.flash === "error" ? "error" : "success");
});
