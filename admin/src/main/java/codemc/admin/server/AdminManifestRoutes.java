package codemc.admin.server;

import codemc.admin.api.AdminApiException;
import codemc.http.HttpExchangeView;
import com.google.gson.JsonObject;
import net.neoforged.fml.ModList;

import java.io.IOException;

public final class AdminManifestRoutes {
    private AdminManifestRoutes() {
    }

    public static void register() {
        AdminRoutes.INSTANCE.register("/api/admin/manifest", AdminManifestRoutes::handleManifest);
        AdminRoutes.INSTANCE.register("/api/features", AdminManifestRoutes::handleManifest);
    }

    private static void handleManifest(HttpExchangeView exchange, String method) throws IOException {
        if (!"GET".equalsIgnoreCase(method)) {
            AdminSupport.sendJson(exchange, 405, AdminSupport.error("Method not allowed"));
            return;
        }
        String version = ModList.get().getModContainerById("codemc_admin")
                .map(c -> c.getModInfo().getVersion().toString())
                .orElse("1.0.0");
        JsonObject json = AdminRoutes.INSTANCE.manifestJson(version);
        AdminSupport.sendJson(exchange, 200, json);
    }
}
