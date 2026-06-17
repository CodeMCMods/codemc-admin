/**
 * chzzkapi Admin UI i18n.
 * Bundled: /lang/{locale}.json
 * Override: server config/chzzkapi-admin-lang/{locale}.json
 */
(function (global) {
  const STORAGE_KEY = "chzzkapi.locale";
  const DEFAULT_LOCALE = "ko_kr";
  const SUPPORTED = ["ko_kr", "en_us"];

  function normalizeLocale(raw) {
    if (!raw) return null;
    const s = String(raw).trim().replace("-", "_").toLowerCase();
    if (SUPPORTED.includes(s)) return s;
    if (s.startsWith("ko")) return "ko_kr";
    if (s.startsWith("en")) return "en_us";
    return null;
  }

  function resolveLocale() {
    const params = new URLSearchParams(global.location?.search || "");
    return (
      normalizeLocale(params.get("lang")) ||
      normalizeLocale(global.localStorage?.getItem(STORAGE_KEY)) ||
      normalizeLocale(global.navigator?.language) ||
      DEFAULT_LOCALE
    );
  }

  function get(obj, path) {
    if (!obj || !path) return undefined;
    if (Object.prototype.hasOwnProperty.call(obj, path)) return obj[path];
    const parts = path.split(".");
    let cur = obj;
    for (const p of parts) {
      if (cur == null || typeof cur !== "object") return undefined;
      cur = cur[p];
    }
    return cur;
  }

  function format(str, args) {
    if (!args.length) return str;
    let out = str;
    args.forEach((arg, i) => {
      const v = String(arg ?? "");
      out = out.replaceAll(`{${i}}`, v).replaceAll(`%${i + 1}$s`, v);
    });
    for (const arg of args) {
      out = out.replace("%s", String(arg ?? ""));
    }
    return out;
  }

  const ChzzkI18n = {
    locale: DEFAULT_LOCALE,
    strings: {},
    supported: SUPPORTED.slice(),

    async init(forcedLocale) {
      this.locale = normalizeLocale(forcedLocale) || resolveLocale();
      try {
        global.localStorage?.setItem(STORAGE_KEY, this.locale);
      } catch {
        /* ignore */
      }
      const res = await fetch(`/lang/${this.locale}.json`, { credentials: "same-origin" });
      if (!res.ok) {
        if (this.locale !== DEFAULT_LOCALE) {
          return this.init(DEFAULT_LOCALE);
        }
        throw new Error(`Failed to load locale: ${this.locale}`);
      }
      this.strings = await res.json();
      this.applyDom();
      const htmlLang = this.locale.startsWith("ko") ? "ko" : "en";
      if (global.document?.documentElement) {
        global.document.documentElement.lang = htmlLang;
      }
      return this.locale;
    },

    t(key, ...args) {
      const val = get(this.strings, key);
      if (val == null) return key;
      if (typeof val !== "string") return String(val);
      return format(val, args);
    },

    applyDom(root) {
      const scope = root || global.document;
      if (!scope?.querySelectorAll) return;
      scope.querySelectorAll("[data-i18n]").forEach((el) => {
        el.textContent = this.t(el.dataset.i18n);
      });
      scope.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        el.placeholder = this.t(el.dataset.i18nPlaceholder);
      });
      scope.querySelectorAll("[data-i18n-aria]").forEach((el) => {
        el.setAttribute("aria-label", this.t(el.dataset.i18nAria));
      });
      const titleKey = scope.querySelector("title[data-i18n]")?.dataset?.i18n;
      if (titleKey && global.document) {
        global.document.title = this.t(titleKey);
      }
      const sel = scope.querySelector("#settings-locale");
      if (sel && sel.value !== this.locale) {
        sel.value = this.locale;
      }
    },

    async setLocale(locale) {
      const next = normalizeLocale(locale);
      if (!next) return;
      await this.init(next);
      global.dispatchEvent(new CustomEvent("chzzk-locale-change", { detail: { locale: next } }));
    },

    getLocale() {
      return this.locale;
    },

    localeCompareTag() {
      return this.locale.startsWith("ko") ? "ko" : "en";
    },

    dateTimeFormat() {
      return this.locale.startsWith("ko") ? "ko-KR" : "en-US";
    }
  };

  global.ChzzkI18n = ChzzkI18n;
})(typeof window !== "undefined" ? window : globalThis);
