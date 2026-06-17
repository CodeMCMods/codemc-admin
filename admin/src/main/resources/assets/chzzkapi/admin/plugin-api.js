/**
 * Admin UI extension registration — mirrors Java {@code ChzzkAdminPlugin.registerAdmin()}.
 *
 * Dashboard panel (Java {@code AdminPanelDescriptor}):
 *   registerDashboardPanel(featureId, panelId, hooks)
 *   DOM id: tour-{panelId}, data-chzzk-feature={featureId}, data-chzzk-tab={panelId}
 *
 * Settings section (Java {@code AdminSettingsSection}):
 *   registerSettingsPanel(featureId, sectionId, hooks)
 *   DOM id: settings-panel-{featureId}-{sectionId}
 */
export const adminPlugins = new Map();
export const components = new Map();

/** Populated by shell.js before plugin scripts are imported. */
export let bindings = null;

let initOrder = [];

export function wireBindings(next) {
  bindings = next;
}

export function adminPluginKey(featureId, id, kind = "dashboard") {
  return kind === "settings" ? `${featureId}:settings:${id}` : `${featureId}:${id}`;
}

export function tourId(panelId) {
  return `tour-${panelId}`;
}

export function settingsSectionId(featureId, sectionId) {
  return `settings-panel-${featureId}-${sectionId}`;
}

/** Init order from GET /api/admin/manifest (panel order, then settings). */
export function setAdminInitOrder(keys) {
  initOrder = Array.isArray(keys) ? keys : [];
}

export function registerDashboardPanel(featureId, panelId, hooks) {
  const key = adminPluginKey(featureId, panelId);
  adminPlugins.set(key, { kind: "dashboard", featureId, panelId, ...hooks });
  for (const dirtyKey of hooks.dirtyKeys || []) {
    bindings?.registerDirtyKey?.(dirtyKey);
  }
}

export function registerSettingsPanel(featureId, sectionId, hooks) {
  const key = adminPluginKey(featureId, sectionId, "settings");
  adminPlugins.set(key, { kind: "settings", featureId, sectionId, ...hooks });
}

/** @deprecated Use registerDashboardPanel / registerSettingsPanel */
export function registerPlugin(id, hooks) {
  console.warn(`[chzzkapi] registerPlugin("${id}") is deprecated — use registerDashboardPanel / registerSettingsPanel`);
  adminPlugins.set(id, { kind: "legacy", featureId: id, ...hooks });
  for (const key of hooks.dirtyKeys || []) {
    bindings?.registerDirtyKey?.(key);
  }
}

export function getDashboardPlugin(featureId) {
  for (const plugin of adminPlugins.values()) {
    if (plugin.kind === "dashboard" && plugin.featureId === featureId) return plugin;
  }
  return null;
}

export function getDashboardPluginState(featureId) {
  return getDashboardPlugin(featureId)?.getState?.() || null;
}

/**
 * Mount one full-width dashboard row. {@code panelId} must match Java {@code AdminPanelDescriptor.id}.
 */
export function mountDashboardPanel(featureId, panelId, html, afterMount) {
  const elId = tourId(panelId);
  const root = document.getElementById("plugin-dashboard");
  if (!root || document.getElementById(elId)) return null;
  root.insertAdjacentHTML("beforeend", html);
  const section = document.getElementById(elId);
  if (!section) return null;
  bindings?.i18n?.applyDom(section);
  afterMount?.(section);
  return section;
}

/** Mount a settings modal section. {@code sectionId} must match Java {@code AdminSettingsSection.id}. */
export function mountSettingsPanel(featureId, sectionId, html, afterMount) {
  const elId = settingsSectionId(featureId, sectionId);
  const root = document.getElementById("settings-plugin-sections");
  if (!root || document.getElementById(elId)) return null;
  root.insertAdjacentHTML("beforeend", html);
  const section = document.getElementById(elId);
  if (!section) return null;
  bindings?.i18n?.applyDom(section);
  afterMount?.(section);
  return section;
}

export async function initAdminPlugins() {
  const errors = [];
  const started = new Set();

  async function run(key, plugin) {
    try {
      await plugin.init?.();
    } catch (e) {
      console.error(`Admin plugin init failed (${key}):`, e);
      errors.push(`${key}: ${e?.message || e}`);
    }
  }

  for (const key of initOrder) {
    const plugin = adminPlugins.get(key);
    if (plugin && !started.has(key)) {
      started.add(key);
      await run(key, plugin);
    }
  }
  for (const [key, plugin] of adminPlugins) {
    if (!started.has(key)) {
      started.add(key);
      await run(key, plugin);
    }
  }
  return errors;
}

export function exportComponent(pluginId, name, factory) {
  components.set(`${pluginId}:${name}`, factory);
}
