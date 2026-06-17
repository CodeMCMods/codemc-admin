package codemc.http;

import org.eclipse.jetty.server.Handler;
import org.eclipse.jetty.server.Request;
import org.eclipse.jetty.server.Response;
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.util.Callback;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executor;

/**
 * Small embedded HTTP server for localhost Admin UI and OAuth callback (Jetty).
 */
public final class EmbeddedHttpServer {
    private final Server server;
    private final List<Context> contexts = new CopyOnWriteArrayList<>();
    private Executor executor = Runnable::run;

    private EmbeddedHttpServer(InetSocketAddress address) {
        this.server = new Server(address);
        server.setHandler(new RouterHandler());
    }

    public static EmbeddedHttpServer create(String host, int port) {
        return new EmbeddedHttpServer(new InetSocketAddress(host, port));
    }

    public void setExecutor(Executor executor) {
        this.executor = executor == null ? Runnable::run : executor;
    }

    public void createContext(String path, HttpHandler handler) {
        contexts.add(new Context(normalizePath(path), handler));
    }

    public void start() throws IOException {
        try {
            server.start();
        } catch (Exception e) {
            throw new IOException("Failed to start embedded HTTP server", e);
        }
    }

    public void stop(int delayMs) {
        try {
            server.stop();
        } catch (Exception ignored) {
        }
    }

    private static String normalizePath(String path) {
        if (path == null || path.isBlank() || "/".equals(path)) {
            return "/";
        }
        String normalized = path.startsWith("/") ? path : "/" + path;
        while (normalized.length() > 1 && normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized;
    }

    @FunctionalInterface
    public interface HttpHandler {
        void handle(HttpRequest request, HttpResponse response) throws IOException;
    }

    public interface HttpRequest {
        String method();

        String path();

        String rawQuery();

        String header(String name);

        InputStream body();
    }

    public interface HttpResponse {
        void setHeader(String name, String value);

        void send(int status, String contentType, byte[] body) throws IOException;

        OutputStream openStream(int status, String contentType) throws IOException;
    }

    private record Context(String path, HttpHandler handler) {
    }

    private final class RouterHandler extends Handler.Abstract {
        @Override
        public boolean handle(Request request, Response response, Callback callback) {
            executor.execute(() -> dispatch(request, response, callback));
            return true;
        }

        private void dispatch(Request request, Response response, Callback callback) {
            String method = request.getMethod();
            String path = normalizePath(request.getHttpURI().getPath());
            HttpRequest httpRequest = new JettyHttpRequest(request, method, path);
            HttpResponse httpResponse = new JettyHttpResponse(response, callback);

            try {
                Context matched = findContext(path);
                if (matched == null) {
                    httpResponse.send(404, "text/plain; charset=utf-8", "Not found".getBytes(StandardCharsets.UTF_8));
                    return;
                }
                matched.handler().handle(httpRequest, httpResponse);
            } catch (IOException e) {
                try {
                    httpResponse.send(500, "text/plain; charset=utf-8",
                            "Internal Server Error".getBytes(StandardCharsets.UTF_8));
                } catch (IOException ignored) {
                    callback.failed(e);
                }
            }
        }

        private Context findContext(String path) {
            Context best = null;
            int bestLen = -1;
            for (Context context : contexts) {
                String ctxPath = context.path();
                boolean matches = switch (ctxPath) {
                    case "/" -> !path.startsWith("/api");
                    default -> path.equals(ctxPath) || path.startsWith(ctxPath + "/");
                };
                if (matches && ctxPath.length() > bestLen) {
                    best = context;
                    bestLen = ctxPath.length();
                }
            }
            return best;
        }
    }

    private record JettyHttpRequest(Request request, String method, String path) implements HttpRequest {
        @Override
        public String rawQuery() {
            return request.getHttpURI().getQuery();
        }

        @Override
        public String header(String name) {
            return request.getHeaders().get(name);
        }

        @Override
        public InputStream body() {
            return Request.asInputStream(request);
        }
    }

    private static final class JettyHttpResponse implements HttpResponse {
        private final Response response;
        private final Callback callback;
        private boolean committed;

        private JettyHttpResponse(Response response, Callback callback) {
            this.response = response;
            this.callback = callback;
        }

        @Override
        public void setHeader(String name, String value) {
            response.getHeaders().put(name, value);
        }

        @Override
        public void send(int status, String contentType, byte[] body) throws IOException {
            if (committed) {
                return;
            }
            committed = true;
            response.setStatus(status);
            if (contentType != null) {
                response.getHeaders().put("Content-Type", contentType);
            }
            byte[] payload = body == null ? new byte[0] : body;
            response.write(true, ByteBuffer.wrap(payload), callback);
        }

        @Override
        public OutputStream openStream(int status, String contentType) throws IOException {
            if (committed) {
                throw new IOException("Response already committed");
            }
            committed = true;
            response.setStatus(status);
            if (contentType != null) {
                response.getHeaders().put("Content-Type", contentType);
            }
            return new ChunkedOutputStream(response, callback);
        }
    }

    private static final class ChunkedOutputStream extends OutputStream {
        private final Response response;
        private final Callback callback;

        private ChunkedOutputStream(Response response, Callback callback) {
            this.response = response;
            this.callback = callback;
        }

        @Override
        public void write(int b) throws IOException {
            write(new byte[]{(byte) b}, 0, 1);
        }

        @Override
        public void write(byte[] b, int off, int len) throws IOException {
            if (len <= 0) {
                return;
            }
            byte[] chunk = new byte[len];
            System.arraycopy(b, off, chunk, 0, len);
            response.write(false, ByteBuffer.wrap(chunk), Callback.NOOP);
        }

        @Override
        public void close() {
            response.write(true, ByteBuffer.allocate(0), callback);
        }
    }
}
