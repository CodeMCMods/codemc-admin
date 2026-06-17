package codemc.admin;

import codemc.admin.api.AdminIntegration;
import codemc.admin.server.AdminManifestRoutes;
import codemc.admin.server.AdminRoutes;
import codemc.admin.server.AdminServer;
import com.mojang.logging.LogUtils;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import org.slf4j.Logger;

@Mod(CodeMcAdminMod.MODID)
public class CodeMcAdminMod {
    public static final String MODID = "codemc_admin";
    private static final Logger LOGGER = LogUtils.getLogger();

    public CodeMcAdminMod(IEventBus modEventBus) {
        AdminIntegration.bind(AdminRoutes.INSTANCE, AdminServer.INSTANCE);
        AdminManifestRoutes.register();
        LOGGER.info("[codemc_admin] Admin host loaded");
    }
}
