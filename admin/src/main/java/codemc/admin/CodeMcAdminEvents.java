package codemc.admin;

import codemc.admin.config.AdminConfig;
import codemc.admin.server.AdminServer;
import com.mojang.logging.LogUtils;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.fml.loading.FMLPaths;
import net.neoforged.neoforge.event.server.ServerStartedEvent;
import net.neoforged.neoforge.event.server.ServerStoppingEvent;
import org.slf4j.Logger;

import java.io.IOException;

@EventBusSubscriber(modid = CodeMcAdminMod.MODID)
public final class CodeMcAdminEvents {
    private static final Logger LOGGER = LogUtils.getLogger();

    private CodeMcAdminEvents() {
    }

    @SubscribeEvent
    public static void onServerStarted(ServerStartedEvent event) {
        AdminConfig config = AdminConfig.load(FMLPaths.CONFIGDIR.get());
        if (!config.enabled()) {
            LOGGER.info("[codemc_admin] Admin UI disabled in config/codemc-admin/admin.toml");
            return;
        }
        try {
            AdminServer.INSTANCE.start(config);
        } catch (IOException e) {
            LOGGER.error("[codemc_admin] Admin UI failed to bind on port {}: {}", config.port(), e.getMessage());
        }
    }

    @SubscribeEvent
    public static void onServerStopping(ServerStoppingEvent event) {
        AdminServer.INSTANCE.stop();
    }
}
