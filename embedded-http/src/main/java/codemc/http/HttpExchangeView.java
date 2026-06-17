package codemc.http;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Minimal HttpExchange-compatible view over Jetty request/response. */
public final class HttpExchangeView {
    private final EmbeddedHttpServer.HttpRequest request;
    private final EmbeddedHttpServer.HttpResponse response;
    private final HeaderMap requestHeaders = new HeaderMap();
    private final HeaderMap responseHeaders = new HeaderMap();
    private OutputStream responseBody;
    private boolean responseStarted;

    private HttpExchangeView(EmbeddedHttpServer.HttpRequest request, EmbeddedHttpServer.HttpResponse response) {
        this.request = request;
        this.response = response;
    }

    public static HttpExchangeView of(EmbeddedHttpServer.HttpRequest request, EmbeddedHttpServer.HttpResponse response) {
        return new HttpExchangeView(request, response);
    }

    public String getRequestMethod() {
        return request.method();
    }

    public URI getRequestURI() {
        String query = request.rawQuery();
        String rawPath = request.path();
        if (query == null || query.isBlank()) {
            return URI.create(rawPath);
        }
        return URI.create(rawPath + "?" + query);
    }

    public HeaderMap getRequestHeaders() {
        String adminToken = request.header("X-Chzzkapi-Admin-Token");
        if (adminToken != null && requestHeaders.getFirst("X-Chzzkapi-Admin-Token") == null) {
            requestHeaders.set("X-Chzzkapi-Admin-Token", adminToken);
        }
        return requestHeaders;
    }

    public HeaderMap getResponseHeaders() {
        return responseHeaders;
    }

    public InputStream getRequestBody() {
        return request.body();
    }

    public void sendResponseHeaders(int statusCode, long responseLength) throws IOException {
        if (responseStarted) {
            return;
        }
        responseStarted = true;
        applyResponseHeaders();
        String contentType = headerValue("Content-Type");
        if (contentType == null) {
            contentType = "text/plain; charset=utf-8";
        }
        if (responseLength == 0) {
            responseBody = response.openStream(statusCode, contentType);
            return;
        }
        responseBody = response.openStream(statusCode, contentType);
    }

    public OutputStream getResponseBody() {
        return responseBody == null ? OutputStream.nullOutputStream() : responseBody;
    }

    public void close() throws IOException {
        if (responseBody != null) {
            responseBody.close();
        }
    }

    private void applyResponseHeaders() {
        for (Map.Entry<String, List<String>> entry : responseHeaders.map().entrySet()) {
            for (String value : entry.getValue()) {
                response.setHeader(entry.getKey(), value);
            }
        }
    }

    private String headerValue(String name) {
        List<String> values = responseHeaders.map().get(name);
        return values == null || values.isEmpty() ? null : values.get(0);
    }

    public static final class HeaderMap {
        private final Map<String, List<String>> map = new HashMap<>();

        public void set(String name, String value) {
            map.put(name, new ArrayList<>(List.of(value)));
        }

        public String getFirst(String name) {
            List<String> values = map.get(name);
            if (values != null && !values.isEmpty()) {
                return values.get(0);
            }
            return null;
        }

        Map<String, List<String>> map() {
            return map;
        }
    }
}
