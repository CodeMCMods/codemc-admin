package codemc.admin.api;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Cross-mod bridge to the optional {@code codemc_admin} mod.
 */
public final class AdminIntegration {
    private static final List<AdminPlugin> PENDING = new ArrayList<>();
    private static volatile AdminRegistry registry;
    private static volatile AdminHost host;

    private AdminIntegration() {
    }

    public static void bind(AdminRegistry adminRegistry, AdminHost adminHost) {
        registry = Objects.requireNonNull(adminRegistry, "adminRegistry");
        host = Objects.requireNonNull(adminHost, "adminHost");
        List<AdminPlugin> queued;
        synchronized (PENDING) {
            queued = List.copyOf(PENDING);
            PENDING.clear();
        }
        for (AdminPlugin plugin : queued) {
            register(plugin);
        }
    }

    public static void register(AdminPlugin plugin) {
        Objects.requireNonNull(plugin, "plugin");
        AdminRegistry active = registry;
        if (active == null) {
            synchronized (PENDING) {
                if (registry == null) {
                    PENDING.add(plugin);
                    return;
                }
                active = registry;
            }
        }
        active.trackPlugin(plugin);
        plugin.registerAdmin(active);
    }

    public static boolean isAvailable() {
        return host != null && host.isRunning();
    }

    public static String publicUrl() {
        AdminHost active = host;
        if (active != null && active.isRunning()) {
            return active.publicUrl();
        }
        return AdminHost.DEFAULT_PORT > 0
                ? "http://127.0.0.1:" + AdminHost.DEFAULT_PORT
                : "";
    }

    public static boolean openInBrowser() {
        AdminHost active = host;
        return active != null && active.openInBrowser();
    }

    public static void resetForTests() {
        synchronized (PENDING) {
            PENDING.clear();
        }
        registry = null;
        host = null;
    }
}
