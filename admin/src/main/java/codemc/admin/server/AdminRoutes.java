package codemc.admin.server;

import codemc.admin.api.AdminPanelDescriptor;
import codemc.admin.api.AdminPlugin;
import codemc.admin.api.AdminRegistry;
import codemc.admin.api.AdminRouteHandler;
import codemc.admin.api.AdminSettingsSection;
import codemc.http.HttpExchangeView;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

public final class AdminRoutes implements AdminRegistry {
    public static final AdminRoutes INSTANCE = new AdminRoutes();

    private final Map<String, AdminRouteHandler> routes = new ConcurrentHashMap<>();
    private final Map<String, AdminPanelDescriptor> panels = new ConcurrentHashMap<>();
    private final Map<String, AdminSettingsSection> settings = new ConcurrentHashMap<>();
    private final Map<String, Class<?>> assetAnchors = new ConcurrentHashMap<>();
    private final Map<String, List<I18nEntry>> i18n = new ConcurrentHashMap<>();
    private final Map<String, AdminPlugin> plugins = new LinkedHashMap<>();

    private AdminRoutes() {
    }

    @Override
    public void trackPlugin(AdminPlugin plugin) {
        Objects.requireNonNull(plugin, "plugin");
        plugins.putIfAbsent(plugin.id(), plugin);
    }

    @Override
    public void register(String path, AdminRouteHandler handler) {
        Objects.requireNonNull(path, "path");
        Objects.requireNonNull(handler, "handler");
        if (!path.startsWith("/api/")) {
            throw new IllegalArgumentException("Admin route must start with /api/: " + path);
        }
        AdminRouteHandler previous = routes.putIfAbsent(path, handler);
        if (previous != null) {
            throw new IllegalStateException("Admin route already registered: " + path);
        }
    }

    @Override
    public void panel(AdminPanelDescriptor panel) {
        Objects.requireNonNull(panel, "panel");
        String key = panel.featureId() + ":" + panel.id();
        if (panels.putIfAbsent(key, panel) != null) {
            throw new IllegalStateException("Admin panel already registered: " + key);
        }
    }

    @Override
    public void settingsSection(AdminSettingsSection section) {
        Objects.requireNonNull(section, "section");
        String key = section.featureId() + ":" + section.id();
        if (settings.putIfAbsent(key, section) != null) {
            throw new IllegalStateException("Admin settings section already registered: " + key);
        }
    }

    @Override
    public void asset(String urlPrefix, Class<?> anchor) {
        Objects.requireNonNull(urlPrefix, "urlPrefix");
        Objects.requireNonNull(anchor, "anchor");
        if (!urlPrefix.startsWith("/plugins/")) {
            throw new IllegalArgumentException("Asset prefix must start with /plugins/: " + urlPrefix);
        }
        if (assetAnchors.putIfAbsent(normalizePrefix(urlPrefix), anchor) != null) {
            throw new IllegalStateException("Admin asset prefix already registered: " + urlPrefix);
        }
    }

    @Override
    public void i18n(String locale, String resourcePath) {
        Objects.requireNonNull(locale, "locale");
        Objects.requireNonNull(resourcePath, "resourcePath");
        if (!locale.matches("[a-zA-Z0-9_]+")) {
            throw new IllegalArgumentException("Invalid locale: " + locale);
        }
        String path = resourcePath.startsWith("/") ? resourcePath : "/" + resourcePath;
        i18n.computeIfAbsent(locale, k -> new ArrayList<>()).add(new I18nEntry(path));
    }

    public boolean dispatch(String path, HttpExchangeView exchange, String method) throws IOException {
        AdminRouteHandler handler = routes.get(path);
        if (handler == null) {
            return false;
        }
        handler.handle(exchange, method);
        return true;
    }

    public boolean servePluginAsset(String requestPath, HttpExchangeView exchange) throws IOException {
        for (Map.Entry<String, Class<?>> entry : assetAnchors.entrySet()) {
            String prefix = entry.getKey();
            if (!requestPath.equals(prefix) && !requestPath.startsWith(prefix + "/")) {
                continue;
            }
            String relative = requestPath.length() == prefix.length()
                    ? ""
                    : requestPath.substring(prefix.length() + 1);
            if (relative.contains("..") || relative.contains("\\")) {
                AdminSupport.sendText(exchange, 400, "Invalid path");
                return true;
            }
            String resourcePath = "/assets/chzzkapi/admin/plugins/" + relative;
            Class<?> anchor = entry.getValue();
            try (InputStream in = anchor.getResourceAsStream(resourcePath)) {
                if (in == null) {
                    AdminSupport.sendText(exchange, 404, "Not found");
                    return true;
                }
                byte[] bytes = in.readAllBytes();
                exchange.getResponseHeaders().set("Content-Type", contentTypeFor(relative));
                exchange.sendResponseHeaders(200, bytes.length);
                try (OutputStream out = exchange.getResponseBody()) {
                    out.write(bytes);
                }
                return true;
            }
        }
        return false;
    }

    public JsonObject manifestJson(String hostVersion) {
        JsonObject root = new JsonObject();
        JsonObject host = new JsonObject();
        host.addProperty("id", "codemc-admin");
        host.addProperty("version", hostVersion == null ? "" : hostVersion);
        host.addProperty("label", "CodeMC Admin");
        root.add("host", host);

        JsonArray pluginArr = new JsonArray();
        for (AdminPlugin plugin : plugins.values()) {
            JsonObject item = new JsonObject();
            item.addProperty("id", plugin.id());
            item.addProperty("label", plugin.displayName());
            item.addProperty("suite", plugin.suiteId());
            item.add("panels", panelsFor(plugin.id()));
            item.add("settings", settingsFor(plugin.id()));
            pluginArr.add(item);
        }
        root.add("plugins", pluginArr);

        JsonArray suites = new JsonArray();
        Map<String, AdminPlugin> suiteRepresentatives = new LinkedHashMap<>();
        for (AdminPlugin plugin : plugins.values()) {
            suiteRepresentatives.putIfAbsent(plugin.suiteId(), plugin);
        }
        if (suiteRepresentatives.isEmpty()) {
            JsonObject fallback = new JsonObject();
            fallback.addProperty("id", "chzzk");
            fallback.addProperty("label", "치지직");
            fallback.addProperty("order", 10);
            suites.add(fallback);
        } else {
            suiteRepresentatives.values().stream()
                    .sorted(Comparator.comparingInt(AdminPlugin::suiteOrder)
                            .thenComparing(AdminPlugin::suiteId))
                    .forEach(plugin -> {
                        JsonObject suite = new JsonObject();
                        suite.addProperty("id", plugin.suiteId());
                        suite.addProperty("label", plugin.suiteLabel());
                        suite.addProperty("order", plugin.suiteOrder());
                        suites.add(suite);
                    });
        }
        root.add("suites", suites);

        JsonObject core = new JsonObject();
        core.addProperty("version", hostVersion == null ? "" : hostVersion);
        root.add("core", core);

        JsonArray features = new JsonArray();
        for (AdminPlugin plugin : plugins.values()) {
            JsonObject item = new JsonObject();
            item.addProperty("id", plugin.id());
            item.addProperty("label", plugin.displayName());
            JsonArray tabs = new JsonArray();
            for (String tab : plugin.tabs()) {
                tabs.add(tab);
            }
            item.add("tabs", tabs);
            features.add(item);
        }
        root.add("features", features);
        return root;
    }

    public List<I18nEntry> i18nEntries(String locale) {
        return i18n.getOrDefault(locale, List.of());
    }

    private JsonArray panelsFor(String featureId) {
        JsonArray arr = new JsonArray();
        panels.values().stream()
                .filter(p -> p.featureId().equals(featureId))
                .sorted(Comparator.comparingInt(AdminPanelDescriptor::order))
                .forEach(p -> arr.add(panelJson(p)));
        return arr;
    }

    private JsonArray settingsFor(String featureId) {
        JsonArray arr = new JsonArray();
        settings.values().stream()
                .filter(s -> s.featureId().equals(featureId))
                .sorted(Comparator.comparingInt(AdminSettingsSection::order))
                .forEach(s -> {
                    JsonObject obj = new JsonObject();
                    obj.addProperty("id", s.id());
                    obj.addProperty("mount", AdminPanelDescriptor.MOUNT_SETTINGS);
                    obj.addProperty("order", s.order());
                    obj.addProperty("script", s.script());
                    obj.addProperty("titleKey", s.titleKey());
                    arr.add(obj);
                });
        return arr;
    }

    private static JsonObject panelJson(AdminPanelDescriptor p) {
        JsonObject obj = new JsonObject();
        obj.addProperty("id", p.id());
        obj.addProperty("mount", p.mount());
        obj.addProperty("order", p.order());
        obj.addProperty("script", p.script());
        obj.addProperty("titleKey", p.titleKey());
        JsonArray depends = new JsonArray();
        for (String dep : p.depends()) {
            depends.add(dep);
        }
        obj.add("depends", depends);
        return obj;
    }

    private static String normalizePrefix(String urlPrefix) {
        if (urlPrefix.endsWith("/")) {
            return urlPrefix.substring(0, urlPrefix.length() - 1);
        }
        return urlPrefix;
    }

    private static String contentTypeFor(String relative) {
        String lower = relative.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".js")) {
            return "application/javascript; charset=utf-8";
        }
        if (lower.endsWith(".css")) {
            return "text/css; charset=utf-8";
        }
        if (lower.endsWith(".json")) {
            return "application/json; charset=utf-8";
        }
        if (lower.endsWith(".html")) {
            return "text/html; charset=utf-8";
        }
        return "application/octet-stream";
    }

    public void resetForTests() {
        routes.clear();
        panels.clear();
        settings.clear();
        assetAnchors.clear();
        i18n.clear();
        plugins.clear();
    }

    public record I18nEntry(String resourcePath) {
    }
}
