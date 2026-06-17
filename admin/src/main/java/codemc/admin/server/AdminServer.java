package codemc.admin.server;

import codemc.admin.api.AdminApiException;
import codemc.admin.api.AdminHost;
import codemc.admin.config.AdminConfig;
import codemc.http.EmbeddedHttpServer;
import codemc.http.HttpExchangeView;
import com.mojang.logging.LogUtils;
import org.slf4j.Logger;

import java.awt.Desktop;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicInteger;

public final class AdminServer implements AdminHost {
    private static final Logger LOGGER = LogUtils.getLogger();
    private static final int ADMIN_POOL_CORE = 2;
    private static final int ADMIN_POOL_MAX = 8;
    private static final int ADMIN_POOL_QUEUE = 64;

    public static final AdminServer INSTANCE = new AdminServer();

    private volatile EmbeddedHttpServer server;
    private volatile ExecutorService httpExecutor;
    private volatile int boundPort = DEFAULT_PORT;
    private volatile boolean running;
    private volatile AdminConfig config = AdminConfig.defaults();

    private AdminServer() {
    }

    public void start(AdminConfig adminConfig) throws IOException {
        if (server != null) {
            return;
        }
        this.config = adminConfig;
        boundPort = adminConfig.port() > 0 ? adminConfig.port() : DEFAULT_PORT;
        EmbeddedHttpServer http = EmbeddedHttpServer.create("127.0.0.1", boundPort);
        http.createContext("/api", (req, res) -> dispatch(this::handleApi, req, res));
        http.createContext("/", (req, res) -> dispatch(this::handleRoot, req, res));
        ExecutorService executor = boundedThreadPool("codemc-admin", ADMIN_POOL_CORE, ADMIN_POOL_MAX, ADMIN_POOL_QUEUE);
        http.setExecutor(executor);
        http.start();
        server = http;
        httpExecutor = executor;
        running = true;
        LOGGER.info("[codemc_admin] Admin UI ready on 127.0.0.1:{}", boundPort);
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    public AdminConfig config() {
        return config;
    }

    @FunctionalInterface
    private interface ExchangeHandler {
        void handle(HttpExchangeView exchange) throws IOException;
    }

    private static void dispatch(ExchangeHandler handler, EmbeddedHttpServer.HttpRequest request,
                                 EmbeddedHttpServer.HttpResponse response) throws IOException {
        HttpExchangeView exchange = HttpExchangeView.of(request, response);
        try {
            handler.handle(exchange);
        } finally {
            exchange.close();
        }
    }

    public static String urlForPort(int port) {
        return "http://127.0.0.1:" + (port > 0 ? port : DEFAULT_PORT);
    }

    @Override
    public String publicUrl() {
        return urlForPort(boundPort);
    }

    @Override
    public boolean openInBrowser() {
        String target = publicUrl();
        try {
            if (Desktop.isDesktopSupported()) {
                Desktop.getDesktop().browse(URI.create(target));
                return true;
            }
        } catch (Exception e) {
            LOGGER.warn("[codemc_admin] Could not open browser: {}", e.getMessage());
        }
        return false;
    }

    @Override
    public Path langOverrideDir() {
        return AdminConfig.langOverrideDir();
    }

    public void stop() {
        if (server != null) {
            server.stop(1);
            server = null;
        }
        if (httpExecutor != null) {
            httpExecutor.shutdownNow();
            httpExecutor = null;
        }
        running = false;
    }

    private void handleRoot(HttpExchangeView exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if ("/".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/index.html", "text/html; charset=utf-8");
        } else if ("/styles.css".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/styles.css", "text/css; charset=utf-8");
        } else if ("/i18n.js".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/i18n.js", "application/javascript; charset=utf-8");
        } else if ("/shell.js".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/shell.js", "application/javascript; charset=utf-8");
        } else if ("/plugin-api.js".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/plugin-api.js", "application/javascript; charset=utf-8");
        } else if ("/components.js".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/components.js", "application/javascript; charset=utf-8");
        } else if ("/tour.js".equals(path)) {
            serveResource(exchange, "/assets/chzzkapi/admin/tour.js", "application/javascript; charset=utf-8");
        } else if (path.startsWith("/plugins/")) {
            if (!AdminRoutes.INSTANCE.servePluginAsset(path, exchange)) {
                AdminSupport.sendText(exchange, 404, "Not found");
            }
        } else if (path.startsWith("/lang/") && path.endsWith(".json")) {
            String locale = path.substring("/lang/".length(), path.length() - ".json".length());
            serveLangFile(exchange, locale);
        } else {
            AdminSupport.sendText(exchange, 404, "Not found");
        }
    }

    private void serveLangFile(HttpExchangeView exchange, String locale) throws IOException {
        if (locale == null || !locale.matches("[a-zA-Z0-9_]+")) {
            AdminSupport.sendText(exchange, 400, "Invalid locale");
            return;
        }
        Path override = langOverrideDir().resolve(locale + ".json");
        if (Files.isRegularFile(override)) {
            byte[] bytes = Files.readAllBytes(override);
            exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
            return;
        }
        serveResource(exchange, "/assets/chzzkapi/admin/lang/" + locale + ".json", "application/json; charset=utf-8");
    }

    private void handleApi(HttpExchangeView exchange) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        String path = AdminSupport.normalizeApiPath(exchange.getRequestURI().getPath());

        if ("OPTIONS".equals(method)) {
            exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
            exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
            AdminSupport.sendText(exchange, 204, "");
            return;
        }

        try {
            if (AdminRoutes.INSTANCE.dispatch(path, exchange, method)) {
                return;
            }
            AdminSupport.sendJson(exchange, 404, AdminSupport.error("Not found"));
        } catch (AdminApiException e) {
            LOGGER.warn("[codemc_admin] Admin API client error {}: {}", path, e.getMessage());
            AdminSupport.sendJson(exchange, e.statusCode(), AdminSupport.error(e.getMessage()));
        } catch (Exception e) {
            LOGGER.warn("[codemc_admin] Admin API error {}: {}", path, e.getMessage());
            AdminSupport.sendJson(exchange, 500, AdminSupport.error(e.getMessage()));
        }
    }

    private void serveResource(HttpExchangeView exchange, String resourcePath, String contentType) throws IOException {
        try (InputStream in = AdminServer.class.getResourceAsStream(resourcePath)) {
            if (in == null) {
                AdminSupport.sendText(exchange, 404, "Not found");
                return;
            }
            byte[] bytes = in.readAllBytes();
            exchange.getResponseHeaders().set("Content-Type", contentType);
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
        }
    }

    private static ExecutorService boundedThreadPool(String name, int core, int max, int queue) {
        AtomicInteger seq = new AtomicInteger();
        ThreadFactory factory = r -> {
            Thread t = new Thread(r, name + "-" + seq.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
        return Executors.newFixedThreadPool(max, factory);
    }
}
