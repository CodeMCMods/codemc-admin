package codemc.admin.api;

/**
 * Allows mods to register Admin HTTP routes on the {@code codemc-admin} server.
 */
public interface AdminRegistrar {

    /**
     * @param path normalized API path, e.g. {@code "/api/presets"}
     */
    void register(String path, AdminRouteHandler handler);
}
