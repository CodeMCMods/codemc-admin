import {
  $, $$, escapeAttr, escapeHtml, debounce, showToast, createTranslateApiError, createApi,
  createDirtyTracker, createModalController, createCommandLint, statusClass, statusChipClass,
  formatCount, formatKrw
} from "/components.js";
import {
  components, wireBindings, setAdminInitOrder, initAdminPlugins,
  getDashboardPlugin, getDashboardPluginState,
  registerDashboardPanel, registerSettingsPanel, exportComponent
} from "/plugin-api.js";

const OAUTH_POLL_INTERVAL_MS = 2000;
const OAUTH_POLL_TIMEOUT_MS = 10 * 60 * 1000;

const DEFAULT_PLUGIN_PANELS = {
  donations: [{ id: "donation-rules", mount: "dashboard", order: 10, script: "panel.js", titleKey: "donations.ui.title", depends: ["actions:ActionPicker"] }],
  subscriptions: [{ id: "subscription-rules", mount: "dashboard", order: 20, script: "panel.js", titleKey: "subscriptions.ui.title", depends: [] }],
  actions: [{ id: "groups", mount: "dashboard", order: 30, script: "panel.js", titleKey: "actions.ui.groups.title", depends: [] }]
};

const DEFAULT_PLUGIN_SETTINGS = {
  actions: [{ id: "game", order: 10, script: "settings.js", titleKey: "actions.settings.game.title" }]
};

await window.ChzzkI18n.init();
const i18n = window.ChzzkI18n;
const t = (...args) => i18n.t(...args);
const translateApiError = createTranslateApiError(t);
const api = createApi(translateApiError);
const toast = showToast;
const dirtyTracker = createDirtyTracker({});
const commandLint = createCommandLint(api, t);

const shellState = {
  reloadRequired: false,
  streamerMode: false,
  eventSource: null,
  featureIds: null,
  suiteIds: null,
  activeSuite: null,
  manifest: null,
  sseReconnectTimer: null,
  warnedActionsMissing: false,
  executedDonationTotalKrw: 0
};

const listeners = new Map();
let tourApi = null;

function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
}

function emit(event, ...args) {
  for (const handler of listeners.get(event) || []) handler(...args);
}

function registerDirtyKey(key) {
  dirtyTracker.registerKey(key);
}

async function use(pluginId, name) {
  const key = `${pluginId}:${name}`;
  if (!components.has(key)) throw new Error(`Component not found: ${key}`);
  const factory = components.get(key);
  return typeof factory === "function" ? factory() : factory;
}

function getPluginState(featureId) {
  return getDashboardPluginState(featureId);
}

const modal = createModalController({
  t,
  showToast: toast,
  onCancelRule(d) {
    getDashboardPlugin(d.listName)?.onCancelRule?.(d);
  },
  onCancelGroup(d) {
    getDashboardPlugin("actions")?.onCancelGroup?.(d);
  }
});

function setDirty(key, val) {
  dirtyTracker.setDirty(key, val);
}

function markAllClean() {
  dirtyTracker.markAllClean();
}

async function mergePluginI18n(pluginId, locale) {
  try {
    const res = await fetch(`/plugins/${pluginId}/lang/${locale}.json`, { credentials: "same-origin" });
    if (!res.ok) return;
    const extra = await res.json();
    Object.assign(i18n.strings, extra);
  } catch {
    /* optional */
  }
}

function topoSortPanels(entries) {
  const sorted = [];
  const seen = new Set();
  const visiting = new Set();

  function visit(entry) {
    const key = `${entry.pluginId}:${entry.panel.id}`;
    if (seen.has(key)) return;
    if (visiting.has(key)) return;
    visiting.add(key);
    for (const dep of entry.panel.depends || []) {
      const found = entries.find((e) => `${e.pluginId}:${e.exportName || e.panel.id}` === dep || `${e.pluginId}:ActionPicker` === dep);
      if (found) visit(found);
    }
    visiting.delete(key);
    seen.add(key);
    sorted.push(entry);
  }

  for (const entry of entries) visit(entry);
  return sorted;
}

function resolveSuites(manifest) {
  const fromManifest = (manifest.suites || []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  if (fromManifest.length) return fromManifest;
  const ids = new Set((manifest.plugins || []).map((p) => p.suite || "chzzk"));
  return [...ids].map((id, i) => ({ id, label: id === "chzzk" ? "치지직" : id, order: (i + 1) * 10 }));
}

function readSuiteFromHash() {
  const m = location.hash.match(/suite=([a-z0-9_-]+)/i);
  return m ? m[1] : null;
}

function setActiveSuite(suiteId, { updateHash = true } = {}) {
  if (!suiteId) return;
  shellState.activeSuite = suiteId;
  if (updateHash) {
    const base = location.hash.replace(/&?suite=[^&]*/g, "").replace(/^#$/, "");
    location.hash = base ? `${base}&suite=${suiteId}` : `suite=${suiteId}`;
  }
  for (const btn of $$("#suite-tabs .suite-tab")) {
    btn.classList.toggle("active", btn.dataset.suite === suiteId);
  }
  applySuiteVisibility();
}

function renderSuiteTabs(manifest) {
  const nav = $("#suite-tabs");
  if (!nav) return;
  const suites = resolveSuites(manifest);
  shellState.suiteIds = new Set(suites.map((s) => s.id));
  nav.innerHTML = suites.map((s) =>
    `<button type="button" class="suite-tab" data-suite="${escapeAttr(s.id)}" role="tab">${escapeHtml(s.label || s.id)}</button>`
  ).join("");
  for (const btn of $$("#suite-tabs .suite-tab")) {
    btn.addEventListener("click", () => setActiveSuite(btn.dataset.suite));
  }
  const preferred = readSuiteFromHash();
  const initial = preferred && shellState.suiteIds.has(preferred) ? preferred : suites[0]?.id;
  if (initial) setActiveSuite(initial, { updateHash: !preferred });
}

function pluginSuite(plugin) {
  return plugin.suite || "chzzk";
}

function pluginsForActiveSuite(manifest) {
  const suite = shellState.activeSuite || "chzzk";
  return (manifest.plugins || []).filter((p) => pluginSuite(p) === suite);
}

function applySuiteVisibility() {
  const suite = shellState.activeSuite || "chzzk";
  for (const el of $$("[data-suite]")) {
    el.classList.toggle("hidden", el.getAttribute("data-suite") !== suite);
  }
  for (const el of $$("[data-chzzk-feature], [data-admin-plugin]")) {
    const featureId = el.getAttribute("data-chzzk-feature") || el.getAttribute("data-admin-plugin");
    const plugin = (shellState.manifest?.plugins || []).find((p) => p.id === featureId);
    const pluginSuiteId = plugin ? pluginSuite(plugin) : "chzzk";
    if (pluginSuiteId !== suite) el.classList.add("hidden");
  }
  applyFeatureVisibility();
}

function buildAdminInitOrder(manifest) {
  const order = [];
  const entries = [];
  const plugins = pluginsForActiveSuite(manifest);

  for (const plugin of plugins) {
    let panels = plugin.panels || DEFAULT_PLUGIN_PANELS[plugin.id] || [];
    let settings = plugin.settings || DEFAULT_PLUGIN_SETTINGS[plugin.id] || [];
    if (!panels.length) panels = DEFAULT_PLUGIN_PANELS[plugin.id] || [];
    if (!settings.length) settings = DEFAULT_PLUGIN_SETTINGS[plugin.id] || [];
    for (const panel of panels) entries.push({ pluginId: plugin.id, panel, kind: "dashboard" });
    for (const section of settings) entries.push({ pluginId: plugin.id, section, kind: "settings" });
  }

  if (!entries.length) {
    for (const [pluginId, panels] of Object.entries(DEFAULT_PLUGIN_PANELS)) {
      if (shellState.featureIds && !shellState.featureIds.has(pluginId)) continue;
      for (const panel of panels) entries.push({ pluginId, panel, kind: "dashboard" });
      for (const section of DEFAULT_PLUGIN_SETTINGS[pluginId] || []) {
        entries.push({ pluginId, section, kind: "settings" });
      }
    }
  }

  const dashboard = entries
    .filter((e) => e.kind === "dashboard" && e.panel.mount === "dashboard")
    .sort((a, b) => (a.panel.order ?? 0) - (b.panel.order ?? 0));
  const settings = entries
    .filter((e) => e.kind === "settings")
    .sort((a, b) => (a.section.order ?? 0) - (b.section.order ?? 0));

  for (const e of dashboard) order.push(`${e.pluginId}:${e.panel.id}`);
  for (const e of settings) order.push(`${e.pluginId}:settings:${e.section.id}`);
  return order;
}

async function loadManifest() {
  let manifest;
  try {
    manifest = await api("/api/admin/manifest");
  } catch {
    manifest = { plugins: [], features: [], suites: [{ id: "chzzk", label: "치지직", order: 10 }] };
  }
  shellState.manifest = manifest;
  renderSuiteTabs(manifest);

  const featureIds = new Set((manifest.features || []).map((f) => f.id));
  if (!featureIds.size && manifest.plugins?.length) {
    for (const p of manifest.plugins) featureIds.add(p.id);
  }
  shellState.featureIds = featureIds.size ? featureIds : null;

  const scriptLoads = [];
  const panelEntries = [];
  const suitePlugins = pluginsForActiveSuite(manifest);

  for (const plugin of suitePlugins) {
    await mergePluginI18n(plugin.id, i18n.getLocale());
    let panels = plugin.panels || DEFAULT_PLUGIN_PANELS[plugin.id] || [];
    let settings = plugin.settings || DEFAULT_PLUGIN_SETTINGS[plugin.id] || [];
    if (!panels.length) panels = DEFAULT_PLUGIN_PANELS[plugin.id] || [];
    if (!settings.length) settings = DEFAULT_PLUGIN_SETTINGS[plugin.id] || [];

    for (const panel of panels) {
      if (panel.mount !== "dashboard") continue;
      panelEntries.push({ pluginId: plugin.id, panel });
      scriptLoads.push({ pluginId: plugin.id, script: panel.script, kind: "panel" });
    }
    for (const section of settings) {
      scriptLoads.push({ pluginId: plugin.id, script: section.script, kind: "settings" });
    }
  }

  if (!panelEntries.length) {
    for (const [pluginId, panels] of Object.entries(DEFAULT_PLUGIN_PANELS)) {
      if (shellState.featureIds && !shellState.featureIds.has(pluginId)) continue;
      await mergePluginI18n(pluginId, i18n.getLocale());
      for (const panel of panels) {
        panelEntries.push({ pluginId, panel });
        scriptLoads.push({ pluginId, script: panel.script, kind: "panel" });
      }
      for (const section of DEFAULT_PLUGIN_SETTINGS[pluginId] || []) {
        scriptLoads.push({ pluginId, script: section.script, kind: "settings" });
      }
    }
  }

  const uniqueScripts = [...new Map(scriptLoads.map((s) => [`${s.pluginId}/${s.script}`, s])).values()];
  const panelScripts = topoSortPanels(panelEntries.filter((e) => e.panel.script === "panel.js"));
  const loadOrder = [...new Set([...panelScripts.map((e) => `${e.pluginId}/panel.js`), ...uniqueScripts.map((s) => `${s.pluginId}/${s.script}`)])];

  // Plugin lang may supply shared ui.* keys missing from core — apply before script import.
  i18n.applyDom();

  const importErrors = [];
  for (const path of loadOrder) {
    try {
      await import(`/plugins/${path}`);
    } catch (e) {
      console.error(`Failed to load plugin script /plugins/${path}:`, e);
      importErrors.push(`${path}: ${e?.message || e}`);
    }
  }

  i18n.applyDom();
  setAdminInitOrder(buildAdminInitOrder(manifest));
  applySuiteVisibility();
  return importErrors;
}

async function reloadActiveSuitePlugins() {
  const errors = await loadManifest();
  const initErrors = await initPlugins();
  return [...errors, ...initErrors];
}

async function initPlugins() {
  return initAdminPlugins();
}

function hasFeature(id) {
  if (!shellState.featureIds) return true;
  return shellState.featureIds.has(id);
}

function applyFeatureVisibility() {
  const suite = shellState.activeSuite || "chzzk";
  for (const el of $$("[data-chzzk-feature], [data-admin-plugin]")) {
    const featureId = el.getAttribute("data-chzzk-feature") || el.getAttribute("data-admin-plugin");
    const plugin = (shellState.manifest?.plugins || []).find((p) => p.id === featureId);
    const wrongSuite = plugin && pluginSuite(plugin) !== suite;
    el.classList.toggle("hidden", wrongSuite || !hasFeature(featureId));
  }
  const histType = $("#history-type");
  if (histType) {
    for (const opt of histType.options) {
      if (opt.value === "donation") opt.hidden = !hasFeature("donations");
      if (opt.value === "subscription") opt.hidden = !hasFeature("subscriptions");
    }
    if (histType.value === "donation" && !hasFeature("donations")) histType.value = "all";
    if (histType.value === "subscription" && !hasFeature("subscriptions")) histType.value = "all";
  }
}

function updateReloadUI(s) {
  shellState.reloadRequired = !!s.reloadRequired;
  const applyBtn = $("#apply-reload-btn");
  applyBtn?.classList.toggle("hidden", !shellState.reloadRequired);
  if (applyBtn) applyBtn.title = shellState.reloadRequired ? t("ui.topbar.applyNowHint") : "";
}

async function applyReload() {
  try {
    const res = await api("/api/reload", { method: "POST" });
    toast(res.message || t("toast.applyComplete"), "success");
    await refreshStatus();
  } catch (e) {
    toast(e.message, "error");
  }
}

let oauthPollTimer = null;
let oauthPollStartedAt = 0;

function stopOAuthPoll() {
  if (oauthPollTimer != null) {
    clearInterval(oauthPollTimer);
    oauthPollTimer = null;
  }
  oauthPollStartedAt = 0;
}

function isSettingsModalOpen() {
  return !$("#settings-modal").classList.contains("hidden");
}

async function pollOAuthStatus() {
  try {
    const s = await api("/api/status");
    await refreshStatus(s);
    if (isSettingsModalOpen()) await loadCoreSettings();
    if (s.oauth === "로그인됨" || s.oauth === "인증됨") {
      stopOAuthPoll();
      const el = $("#oauth-url");
      el.classList.remove("hidden");
      el.textContent = t("oauth.connected");
      toast(t("toast.oauthComplete"), "success");
      return;
    }
    if (oauthPollStartedAt && Date.now() - oauthPollStartedAt > OAUTH_POLL_TIMEOUT_MS) {
      stopOAuthPoll();
      toast(t("toast.oauthTimeout"), "error");
    }
  } catch { /* ignore */ }
}

function startOAuthPoll() {
  stopOAuthPoll();
  oauthPollStartedAt = Date.now();
  const el = $("#oauth-url");
  el.classList.remove("hidden");
  el.textContent = t("oauth.waiting");
  pollOAuthStatus();
  oauthPollTimer = setInterval(pollOAuthStatus, OAUTH_POLL_INTERVAL_MS);
}

function applyStreamerModeLayout() {
  document.body.classList.toggle("streamer-mode", shellState.streamerMode);
  $("#tour-history")?.classList.toggle("hidden", shellState.streamerMode);
  if (shellState.streamerMode) {
    if (shellState.eventSource) {
      shellState.eventSource.close();
      shellState.eventSource = null;
    }
  } else if (!shellState.eventSource) {
    connectSse();
  }
}

async function refreshStatus(preloaded) {
  const s = preloaded || await api("/api/status");
  shellState.streamerMode = !!s.streamerMode;
  applyStreamerModeLayout();
  updateReloadUI(s);

  if (s.featureActionsLoaded === false && !shellState.warnedActionsMissing) {
    shellState.warnedActionsMissing = true;
    toast(t("error.actionsModRequired"), "error");
  }

  shellState.executedDonationTotalKrw = s.executedDonationTotalKrw || 0;
  const donationsCount = s.activeDonationRules || 0;
  const subscriptionsCount = s.activeSubscriptionRules || 0;
  const rulesTotal = donationsCount + subscriptionsCount;
  const executedDonationKpi = [t("kpi.executedDonations"), null, formatKrw(shellState.executedDonationTotalKrw, t), "kpi-executed-donations"];
  let kpiItems = s.hasSecrets === false
    ? [[t("kpi.chzzk"), "oauth", s.oauth], [t("kpi.activeRules"), null, formatCount(rulesTotal, t)], executedDonationKpi]
    : [[t("kpi.chzzkLogin"), "oauth", s.oauth], [t("kpi.alerts"), "realtime", s.realtime], [t("kpi.live"), "live", s.live], [t("kpi.activeRules"), null, formatCount(rulesTotal, t)], executedDonationKpi];
  if (shellState.streamerMode) kpiItems = kpiItems.filter((item) => item[3] !== "kpi-executed-donations");

  $("#status-kpi").style.setProperty("--kpi-cols", String(kpiItems.length));
  $("#status-kpi").innerHTML = kpiItems.map(([label, key, value, elId]) => `
    <button type="button" class="kpi-card kpi-btn" data-open-settings>
      <div class="label">${label}</div>
      <div class="value ${key ? statusClass(key, value) : "ok"}"${elId ? ` id="${elId}"` : ""}>${escapeHtml(String(value))}</div>
    </button>`).join("");
  $$("#status-kpi [data-open-settings]").forEach((btn) => btn.addEventListener("click", openSettingsModal));

  const topbar = $("#topbar-status");
  if (topbar) {
    topbar.innerHTML = s.hasSecrets === false
      ? [`<span class="topbar-chip warn">${escapeHtml(s.oauth)}</span>`, `<span class="topbar-chip">${escapeHtml(formatCount(rulesTotal, t))}</span>`].join("")
      : [`<span class="topbar-chip ${statusClass("oauth", s.oauth)}">${escapeHtml(s.oauth)}</span>`, `<span class="topbar-chip ${statusClass("realtime", s.realtime)}">${escapeHtml(s.realtime)}</span>`, shellState.streamerMode ? "" : `<span class="topbar-chip">${escapeHtml(s.channelId || t("status.noChannel"))}</span>`].filter(Boolean).join("");
  }

  const stripEl = $("#settings-status-strip");
  if (stripEl) {
    const stripItems = s.hasSecrets === false
      ? [[t("kpi.chzzk"), "oauth", s.oauth], [t("kpi.activeRules"), null, formatCount(rulesTotal, t)]]
      : [[t("kpi.chzzkLogin"), "oauth", s.oauth], [t("kpi.alerts"), "realtime", s.realtime], [t("kpi.live"), "live", s.live], [t("kpi.channel"), null, s.channelId || t("status.dash")]];
    stripEl.innerHTML = stripItems.map(([label, key, value]) => `
      <div class="settings-status-chip ${statusChipClass(key, value)}">
        <div class="chip-label">${label}</div>
        <div class="chip-value ${key ? statusClass(key, value) : ""}">${escapeHtml(String(value))}</div>
      </div>`).join("");
  }

  const details = [[t("status.mod"), null, s.modState], [t("status.donationRules"), null, formatCount(donationsCount, t)], [t("status.subscriptionRules"), null, formatCount(subscriptionsCount, t)]];
  if (s.hasSecrets === false) details.splice(1, 0, [t("status.chzzkConfig"), "warn", "config/chzzkapi-secrets.properties"]);
  if (s.lastError && s.lastError !== "없음") details.push([t("status.lastError"), "err", s.lastError]);
  const detailEl = $("#status-detail");
  if (detailEl) {
    detailEl.innerHTML = details.map(([label, key, value]) => `
      <div class="stat${key === "err" ? " stat-error" : ""}">
        <div class="label">${label}</div>
        <div class="value ${key === "warn" ? "warn" : key && key !== "err" ? statusClass(key, value) : key === "err" ? "err" : ""}">${escapeHtml(String(value))}</div>
      </div>`).join("");
  }
}

function openSettingsModal() {
  $("#settings-backdrop").classList.remove("hidden");
  $("#settings-modal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  loadCoreSettings();
  refreshStatus();
}

function closeSettingsModal() {
  $("#settings-backdrop").classList.add("hidden");
  $("#settings-modal").classList.add("hidden");
  if (!modal.state.modal) document.body.style.overflow = "";
}

async function loadCoreSettings() {
  const s = await api("/api/settings");
  $("#settings-channel-id").value = s.channelId || "";
  $("#settings-auto-connect").checked = s.autoConnect !== false;
  $("#settings-history-max").value = s.historyMaxEntries ?? 500;
  $("#settings-streamer-mode").checked = s.streamerMode === true;
  emit("settings:load", s);
}

function historyTypeLabel(type) {
  const key = "history.type." + type;
  const val = t(key);
  return val !== key ? val : type || "";
}

function historyResultLabel(result) {
  const key = "history.result." + result;
  const val = t(key);
  return val !== key ? val : result || "";
}

function formatHistoryTime(row) {
  const raw = row.ts || row.at || "";
  if (!raw) return "";
  try {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString(i18n.dateTimeFormat(), { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return raw;
  }
}

function renderHistoryRow(row) {
  const tr = document.createElement("tr");
  const resultText = historyResultLabel(row.result);
  const badgeCls = row.result === "ok" ? "badge-ok" : "badge-err";
  tr.innerHTML = `
    <td class="cell-num cell-time">${escapeHtml(formatHistoryTime(row))}</td>
    <td class="cell-type"><span class="badge-pill badge-type">${escapeHtml(historyTypeLabel(row.type))}</span></td>
    <td class="cell-ellipsis" title="${escapeAttr(row.user || "")}">${escapeHtml(row.user || "")}</td>
    <td class="cell-ellipsis" title="${escapeAttr(row.detail || "")}">${escapeHtml(row.detail || "")}</td>
    <td class="cell-ellipsis" title="${escapeAttr(row.ruleLabel || row.ruleId || "")}">${escapeHtml(row.ruleLabel || row.ruleId || "")}</td>
    <td class="cell-ellipsis" title="${escapeAttr(resultText + (row.error ? " " + row.error : ""))}"><span class="badge-pill ${badgeCls}">${escapeHtml(resultText)}</span>${row.error ? " " + escapeHtml(row.error) : ""}</td>`;
  return tr;
}

function bumpExecutedDonationFromRow(row) {
  if (shellState.streamerMode) return;
  if (row.type !== "donation" || row.result !== "ok" || !row.ruleId) return;
  const amount = parseInt(row.detail, 10);
  if (!Number.isFinite(amount) || amount <= 0) return;
  shellState.executedDonationTotalKrw = (shellState.executedDonationTotalKrw || 0) + amount;
  const el = $("#kpi-executed-donations");
  if (el) el.textContent = formatKrw(shellState.executedDonationTotalKrw, t);
}

async function loadHistory() {
  if (shellState.streamerMode) return;
  const type = $("#history-type").value;
  const search = $("#history-search").value.trim();
  const data = await api("/api/history?" + new URLSearchParams({ limit: "100", type, search }));
  const tbody = $("#history-table tbody");
  const empty = $("#history-empty");
  const items = data.items || [];
  tbody.innerHTML = "";
  if (!items.length) {
    empty.classList.remove("hidden");
    $("#history-table").closest(".table-wrap").classList.add("hidden");
    return;
  }
  empty.classList.add("hidden");
  $("#history-table").closest(".table-wrap").classList.remove("hidden");
  items.forEach((row) => tbody.appendChild(renderHistoryRow(row)));
}

function prependHistory(row) {
  if (shellState.streamerMode) return;
  const type = $("#history-type").value;
  const search = $("#history-search").value.trim().toLowerCase();
  if (type !== "all" && row.type !== type) return;
  if (search && !(row.user || "").toLowerCase().includes(search)) return;
  $("#history-empty").classList.add("hidden");
  $("#history-table").closest(".table-wrap").classList.remove("hidden");
  const tbody = $("#history-table tbody");
  tbody.prepend(renderHistoryRow(row));
  while (tbody.children.length > 200) tbody.removeChild(tbody.lastChild);
  bumpExecutedDonationFromRow(row);
}

function connectSse() {
  if (shellState.streamerMode) {
    shellState.eventSource?.close();
    shellState.eventSource = null;
    if (shellState.sseReconnectTimer) clearTimeout(shellState.sseReconnectTimer);
    return;
  }
  shellState.eventSource?.close();
  if (shellState.sseReconnectTimer) clearTimeout(shellState.sseReconnectTimer);
  const es = new EventSource("/api/events/stream", { withCredentials: true });
  shellState.eventSource = es;
  es.onmessage = (ev) => { try { prependHistory(JSON.parse(ev.data)); } catch { /* ignore */ } };
  es.onerror = () => {
    es.close();
    if (shellState.eventSource === es) shellState.eventSource = null;
    shellState.sseReconnectTimer = window.setTimeout(connectSse, 5000);
  };
}

function applyDomExtras() {
  const helpStep4 = document.querySelector('[data-i18n="help.quickStart.step4"]');
  if (helpStep4) helpStep4.textContent = t("help.quickStart.step4", t("cmd.reload"));
}

async function refreshAll() {
  try {
    await refreshStatus();
    await loadHistory();
    await loadCoreSettings();
    markAllClean();
    emit("help:presets");
  } catch (e) {
    console.error("refreshAll failed:", e.message);
    toast(e.message || t("error.unknown"), "error");
  }
}

export const shell = {
  api, toast, modal, i18n, t, $, $$, escapeAttr, escapeHtml,
  bindCommandLint: commandLint.bindCommandLint,
  requireValidCommand: commandLint.requireValidCommand,
  requireValidCommands: commandLint.requireValidCommands,
  registerDashboardPanel, registerSettingsPanel, exportComponent, use, on, emit, setDirty, getPluginState, registerDirtyKey,
  refreshStatus, refreshAll, hasFeature,
  get reloadRequired() { return shellState.reloadRequired; },
  get streamerMode() { return shellState.streamerMode; },
  get featureIds() { return shellState.featureIds; },
  get dirtyTracker() { return dirtyTracker; },
  openSettingsModal, closeSettingsModal, tourApi: () => tourApi
};

wireBindings(shell);

// Modal apply/delete delegation
$("#modal-apply")?.addEventListener("click", async () => {
  for (const handler of listeners.get("modal:apply") || []) {
    if (await handler()) return;
  }
});

$("#modal-delete")?.addEventListener("click", async () => {
  for (const handler of listeners.get("modal:delete") || []) {
    if (await handler()) return;
  }
});

modal.bindModalChrome();
$("#apply-reload-btn")?.addEventListener("click", applyReload);
$("#open-settings")?.addEventListener("click", openSettingsModal);
$("#settings-close")?.addEventListener("click", closeSettingsModal);
$("#settings-cancel")?.addEventListener("click", closeSettingsModal);
$("#settings-backdrop")?.addEventListener("click", closeSettingsModal);
$("#history-refresh")?.addEventListener("click", loadHistory);
$("#history-type")?.addEventListener("change", loadHistory);
$("#history-search")?.addEventListener("input", debounce(loadHistory, 300));

$("#settings-save")?.addEventListener("click", async () => {
  try {
    const body = {
      channelId: $("#settings-channel-id").value.trim(),
      autoConnect: $("#settings-auto-connect").checked,
      historyMaxEntries: parseInt($("#settings-history-max").value, 10) || 500,
      streamerMode: $("#settings-streamer-mode").checked
    };
    emit("settings:collect", body);
    await api("/api/settings", { method: "PUT", body: JSON.stringify(body) });
    toast(t("toast.settingsSaved"), "success");
    await refreshStatus();
    if (!$("#settings-streamer-mode").checked) await loadHistory();
  } catch (e) {
    toast(e.message, "error");
  }
});

$("#oauth-begin")?.addEventListener("click", async () => {
  try {
    const res = await api("/api/oauth/begin", { method: "POST" });
    const el = $("#oauth-url");
    if (res.ok && res.simulated) {
      stopOAuthPoll();
      el.classList.remove("hidden");
      el.textContent = t("oauth.connected");
      await Promise.all([refreshStatus(), loadCoreSettings()]);
      toast(t("toast.oauthComplete"), "success");
      return;
    }
    if (res.ok && res.loginUrl) {
      startOAuthPoll();
      const opened = window.open(res.loginUrl, "_blank", "noopener,noreferrer");
      if (opened) toast(t("toast.oauthPageOpened"), "success");
      else el.innerHTML = `${escapeHtml(t("oauth.popupBlocked"))} <a href="${escapeAttr(res.loginUrl)}" target="_blank" rel="noopener">${escapeHtml(t("oauth.openLoginPage"))}</a>`;
    } else {
      stopOAuthPoll();
      el.classList.remove("hidden");
      el.textContent = res.error || t("oauth.startFailed");
    }
  } catch (e) {
    stopOAuthPoll();
    toast(e.message, "error");
  }
});

$("#oauth-logout")?.addEventListener("click", async () => {
  stopOAuthPoll();
  await api("/api/oauth/logout", { method: "POST" });
  const el = $("#oauth-url");
  el.classList.remove("hidden");
  el.textContent = t("oauth.loggedOut");
  await Promise.all([refreshStatus(), loadCoreSettings()]);
  toast(t("toast.loggedOut"), "success");
});

$("#settings-locale")?.addEventListener("change", (e) => i18n.setLocale(e.target.value));

const bootstrapErrors = [];
try {
  try {
    await refreshStatus();
  } catch (e) {
    console.error("Early status refresh failed:", e);
    bootstrapErrors.push(e?.message || String(e));
  }
  bootstrapErrors.push(...(await loadManifest()));
  bootstrapErrors.push(...(await initPlugins()));
  applyFeatureVisibility();
  i18n.applyDom();
} catch (e) {
  console.error("Plugin bootstrap failed:", e);
  bootstrapErrors.push(e?.message || String(e));
}
if (bootstrapErrors.length) {
  toast(bootstrapErrors.join(" · "), "error");
}

const { initTour } = await import("/tour.js");
tourApi = initTour(shell);
$("#start-tour")?.addEventListener("click", () => tourApi.startTour(0));
$("#start-tour-top")?.addEventListener("click", () => tourApi.startTour(0));

await refreshAll();
connectSse();
applyDomExtras();

window.addEventListener("chzzk-locale-change", async () => {
  for (const id of ["actions", "donations", "subscriptions"]) {
    await mergePluginI18n(id, i18n.getLocale());
  }
  i18n.applyDom();
  applyDomExtras();
  tourApi?.rebuildSteps?.();
  emit("locale:change");
  await refreshAll();
  if (tourApi?.isActive?.()) tourApi.showTourStep();
});
