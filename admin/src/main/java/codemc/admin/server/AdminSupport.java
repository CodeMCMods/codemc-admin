package codemc.admin.server;

import codemc.admin.api.AdminApiException;
import codemc.http.HttpExchangeView;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public final class AdminSupport {
    private AdminSupport() {
    }

    public static void sendJson(HttpExchangeView exchange, int status, JsonElement body) throws IOException {
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    public static void sendText(HttpExchangeView exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    public static JsonObject error(String message) {
        JsonObject json = new JsonObject();
        json.addProperty("error", message == null ? "" : message);
        return json;
    }

    public static JsonObject readJsonBody(HttpExchangeView exchange) throws IOException {
        try (InputStream in = exchange.getRequestBody()) {
            String raw = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            if (raw.isBlank()) {
                return new JsonObject();
            }
            try {
                return JsonParser.parseString(raw).getAsJsonObject();
            } catch (Exception e) {
                throw new AdminApiException(400, "Invalid JSON body: " + e.getMessage());
            }
        }
    }

    public static Map<String, String> parseQuery(String rawQuery) {
        Map<String, String> map = new HashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) {
            return map;
        }
        for (String pair : rawQuery.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                map.put(decode(pair.substring(0, eq)), decode(pair.substring(eq + 1)));
            } else if (!pair.isBlank()) {
                map.put(decode(pair), "");
            }
        }
        return map;
    }

    public static String normalizeApiPath(String path) {
        if (path != null && path.endsWith("/") && path.length() > 1) {
            return path.substring(0, path.length() - 1);
        }
        return path;
    }

    public static String getString(JsonObject body, String key, String defaultValue) throws AdminApiException {
        if (!body.has(key)) {
            return defaultValue;
        }
        try {
            return body.get(key).getAsString().trim();
        } catch (ClassCastException | UnsupportedOperationException e) {
            throw new AdminApiException(400, key + " must be a string");
        }
    }

    public static boolean getBoolean(JsonObject body, String key, boolean defaultValue) throws AdminApiException {
        if (!body.has(key)) {
            return defaultValue;
        }
        try {
            return body.get(key).getAsBoolean();
        } catch (ClassCastException | UnsupportedOperationException e) {
            throw new AdminApiException(400, key + " must be a boolean");
        }
    }

    public static int getInt(JsonObject body, String key, int defaultValue, int min, int max) throws AdminApiException {
        if (!body.has(key)) {
            return defaultValue;
        }
        try {
            int value = body.get(key).getAsInt();
            if (value < min || value > max) {
                throw new AdminApiException(400, key + " must be between " + min + " and " + max);
            }
            return value;
        } catch (NumberFormatException | ClassCastException | UnsupportedOperationException e) {
            throw new AdminApiException(400, key + " must be an integer");
        }
    }

    private static String decode(String value) {
        return URLDecoder.decode(value, StandardCharsets.UTF_8);
    }
}
