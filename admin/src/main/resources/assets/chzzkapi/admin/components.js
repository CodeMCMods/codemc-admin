/** Shared Admin UI utilities (ES module). */

export const $ = (sel) => document.querySelector(sel);
export const $$ = (sel) => document.querySelectorAll(sel);

export function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;");
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;");
}

export function truncate(s, n) {
  const t = String(s || "");
  return t.length > n ? t.slice(0, n) + "…" : t;
}

export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function newInternalId(prefix) {
  return `${prefix}-${Date.now()}`;
}

export function showToast(message, type) {
  const el = document.createElement("div");
  el.className = "toast " + (type || "success");
  el.textContent = message;
  $("#toast-container")?.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

export function createTranslateApiError(t) {
  return function translateApiError(message) {
    if (!message) return t("error.unknown");
    const m = String(message).trim();
    const map = {
      "CHZZK 시크릿이 설정되지 않았습니다": t("error.secretsNotConfigured"),
      "서버 준비 안 됨": t("error.serverNotReady"),
      "Not found": t("error.notFound")
    };
    if (map[m]) return map[m];
    if (m.startsWith("Realtime connect failed: ")) {
      return t("error.realtimeConnectFailed", m.slice("Realtime connect failed: ".length));
    }
    if (m.startsWith("적용된 규칙에 없습니다")) {
      return t("error.ruleNotActive");
    }
    return m
      .replaceAll("CHZZK", t("kpi.chzzk"))
      .replace(/^Rule /, t("error.rulePrefix"))
      .replace(/ references missing mob group: /, t("error.missingMobGroup"))
      .replace(/ references missing debuff group: /, t("error.missingDebuffGroup"))
      .replace(/ references missing buff group: /, t("error.missingBuffGroup"));
  };
}

export function createApi(translateApiError) {
  return async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    const timeoutMs = options.timeoutMs ?? 12000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(path, {
        credentials: "same-origin",
        headers,
        signal: controller.signal,
        ...options
      });
    } catch (e) {
      if (e?.name === "AbortError") {
        throw new Error(translateApiError("error.serverNotReady"));
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    if (!res.ok) {
      let message = res.statusText;
      if (text) {
        try {
          message = JSON.parse(text).error || message;
        } catch {
          message = text;
        }
      }
      throw new Error(translateApiError(message));
    }
    return text ? JSON.parse(text) : {};
  };
}

export function createDirtyTracker(initialKeys = {}) {
  const dirty = { ...initialKeys };

  function setDirty(key, val) {
    dirty[key] = val;
    document.querySelectorAll(`[data-dirty="${key}"]`).forEach((bar) => {
      bar.querySelector(".dirty-badge")?.classList.toggle("hidden", !val);
    });
    const anyDirty = Object.values(dirty).some(Boolean);
    $("#topbar-dirty")?.classList.toggle("hidden", !anyDirty);
  }

  function markAllClean() {
    Object.keys(dirty).forEach((k) => setDirty(k, false));
  }

  function registerKey(key) {
    if (!(key in dirty)) dirty[key] = false;
  }

  return { dirty, setDirty, markAllClean, registerKey };
}

export function createModalController({ t, showToast, onCancelRule, onCancelGroup }) {
  const state = { modal: null };

  function setModalLayout(options = {}) {
    const el = $("#edit-modal");
    if (!el) return;
    if ("wide" in options) el.classList.toggle("edit-modal-wide", !!options.wide);
    if ("rule" in options) el.classList.toggle("edit-modal-rule", !!options.rule);
  }

  function openModal() {
    $("#modal-backdrop")?.classList.remove("hidden");
    $("#edit-modal")?.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    $("#modal-backdrop")?.classList.add("hidden");
    $("#edit-modal")?.classList.add("hidden");
    setModalLayout({ wide: false, rule: false });
    document.body.style.overflow = "";
    state.modal = null;
  }

  function cancelModal() {
    const d = state.modal;
    if (!d) {
      closeModal();
      return;
    }
    if (d.mode === "rule") {
      onCancelRule?.(d);
    } else if (d.mode === "group" && !d.isNew && d.snapshot) {
      onCancelGroup?.(d);
    }
    closeModal();
  }

  function bindModalChrome() {
    $("#modal-close")?.addEventListener("click", cancelModal);
    $("#modal-cancel")?.addEventListener("click", cancelModal);
    $("#modal-backdrop")?.addEventListener("click", cancelModal);
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (state.modal) cancelModal();
      else if (!$("#settings-modal")?.classList.contains("hidden")) {
        $("#settings-close")?.click();
      }
    });
  }

  return {
    state,
    setModalLayout,
    openModal,
    closeModal,
    cancelModal,
    bindModalChrome
  };
}

export function createCommandLint(api, t) {
  async function validateCommandSyntax(command) {
    return api("/api/commands/validate", {
      method: "POST",
      body: JSON.stringify({ command })
    });
  }

  function clearCommandLint(lintEl, inputEl) {
    if (!lintEl) return;
    lintEl.textContent = "";
    lintEl.classList.add("hidden");
    lintEl.classList.remove("command-lint-error", "command-lint-checking");
    inputEl?.classList.remove("command-input-invalid");
  }

  function showCommandLint(lintEl, inputEl, result) {
    if (!lintEl) return;
    if (result.valid) {
      clearCommandLint(lintEl, inputEl);
      return;
    }
    lintEl.textContent = result.error || t("error.invalidCommand");
    lintEl.classList.remove("hidden", "command-lint-checking");
    lintEl.classList.add("command-lint-error");
    inputEl?.classList.add("command-input-invalid");
  }

  function bindCommandLint(inputEl, lintEl) {
    if (!inputEl || !lintEl) return;
    let seq = 0;
    const runLint = debounce(async () => {
      const value = inputEl.value;
      if (!value.trim()) {
        clearCommandLint(lintEl, inputEl);
        return;
      }
      const mySeq = ++seq;
      lintEl.textContent = t("command.lint.checking");
      lintEl.classList.remove("hidden", "command-lint-error");
      lintEl.classList.add("command-lint-checking");
      inputEl.classList.remove("command-input-invalid");
      try {
        const result = await validateCommandSyntax(value);
        if (mySeq !== seq) return;
        showCommandLint(lintEl, inputEl, result);
      } catch (e) {
        if (mySeq !== seq) return;
        lintEl.textContent = e?.message || t("error.serverNotReady");
        lintEl.classList.remove("hidden", "command-lint-checking");
        lintEl.classList.add("command-lint-error");
        inputEl?.classList.add("command-input-invalid");
      }
    }, 400);
    inputEl.addEventListener("input", runLint);
    if (inputEl.value.trim()) runLint();
  }

  async function requireValidCommand(command) {
    if (!command?.trim()) return;
    const result = await validateCommandSyntax(command);
    if (!result.valid) {
      throw new Error(result.error || t("error.invalidCommand"));
    }
  }

  async function requireValidCommands(commands) {
    for (const cmd of commands) {
      await requireValidCommand(cmd);
    }
  }

  return {
    validateCommandSyntax,
    bindCommandLint,
    requireValidCommand,
    requireValidCommands,
    clearCommandLint,
    showCommandLint
  };
}

export function statusClass(key, value) {
  const v = String(value);
  if (key === "oauth" && (v === "로그인됨" || v === "인증됨")) return "ok";
  if (key === "realtime" && (v === "받는 중" || v === "연결됨")) return "ok";
  if (key === "live" && v === "방송 중") return "ok";
  if (v === "설정 필요" || v === "미연동" || v === "로그인 필요" || v === "미인증") return "warn";
  if (v === "오류" || v.includes("실패")) return "err";
  if (v === "로그인 중" || v === "로그인 대기" || v === "연결 중" || v.startsWith("다시 연결") || v.startsWith("재연결")) return "warn";
  return "";
}

export function statusChipClass(key, value) {
  const sc = key ? statusClass(key, value) : "";
  if (sc === "warn" || sc === "err") return sc;
  if (sc === "ok") return "ok";
  return "info";
}

export function formatCount(n, t) {
  const num = Number(n);
  return Number.isFinite(num) ? t("ui.count.items", num) : String(n ?? "");
}

export function formatKrw(amount, t) {
  const n = Number(amount);
  const safe = Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  return safe.toLocaleString() + t("rule.amountUnit");
}

const ENTRY_BADGE_GAP = 4;
const ENTRY_BADGE_MORE_WIDTH = 40;

export function wrapEntryBadges(innerHtml) {
  return `<span class="group-entry-badges">${innerHtml}</span>`;
}

export function layoutGroupEntryBadges(root) {
  const containers = (root || document).querySelectorAll(".group-entry-badges");
  for (const container of containers) {
    const badges = [...container.querySelectorAll(".entry-badge:not(.entry-badge-more)")];
    const more = container.querySelector(".entry-badge-more");
    if (!badges.length) continue;

    badges.forEach((badge) => badge.classList.remove("entry-badge-hidden"));
    if (more) {
      more.classList.add("hidden");
      more.setAttribute("aria-hidden", "true");
      more.textContent = "";
    }

    const available = container.clientWidth;
    if (available <= 0) continue;

    const widths = badges.map((badge) => badge.offsetWidth);
    let used = 0;
    let visible = 0;
    for (let i = 0; i < badges.length; i++) {
      const gap = visible > 0 ? ENTRY_BADGE_GAP : 0;
      const reserve = i < badges.length - 1 ? ENTRY_BADGE_MORE_WIDTH + ENTRY_BADGE_GAP : 0;
      if (used + gap + widths[i] + reserve <= available) {
        used += gap + widths[i];
        visible++;
      } else {
        break;
      }
    }

    if (visible >= badges.length) continue;

    visible = Math.max(1, visible);
    badges.forEach((badge, index) => {
      badge.classList.toggle("entry-badge-hidden", index >= visible);
    });
    const extra = badges.length - visible;
    if (more && extra > 0) {
      more.textContent = `+${extra}`;
      more.classList.remove("hidden");
      more.removeAttribute("aria-hidden");
    }
  }
}

export function createGroupBadgeLayout(debounceFn) {
  const scheduleGroupEntryBadgeLayout = debounceFn(() => {
    requestAnimationFrame(() => layoutGroupEntryBadges());
  }, 50);

  if (!window.__chzzkGroupBadgeLayoutBound) {
    window.__chzzkGroupBadgeLayoutBound = true;
    window.addEventListener("resize", scheduleGroupEntryBadgeLayout);
    if (typeof ResizeObserver !== "undefined") {
      const badgeLayoutObserver = new ResizeObserver(scheduleGroupEntryBadgeLayout);
      const observeBadgeTargets = () => {
        badgeLayoutObserver.disconnect();
        document.querySelectorAll(".groups-panel.active .table-wrap").forEach((el) => badgeLayoutObserver.observe(el));
      };
      observeBadgeTargets();
      window.__chzzkObserveGroupBadgeTargets = observeBadgeTargets;
    }
  }

  return { scheduleGroupEntryBadgeLayout };
}
