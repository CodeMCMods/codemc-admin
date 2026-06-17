package codemc.admin.api;

import codemc.http.HttpExchangeView;

import java.io.IOException;

@FunctionalInterface
public interface AdminRouteHandler {
    void handle(HttpExchangeView exchange, String method) throws IOException;
}
