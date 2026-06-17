package codemc.admin.server;

import codemc.admin.api.AdminIntegration;
import codemc.admin.api.AdminPanelDescriptor;
import codemc.admin.api.AdminPlugin;
import codemc.admin.api.AdminRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AdminRoutesTest {

    @AfterEach
    void tearDown() {
        AdminRoutes.INSTANCE.resetForTests();
        AdminIntegration.resetForTests();
    }

    @Test
    void manifestIncludesRegisteredPanels() {
        AdminIntegration.bind(AdminRoutes.INSTANCE, AdminServer.INSTANCE);
        AdminIntegration.register(new SamplePlugin());
        var json = AdminRoutes.INSTANCE.manifestJson("1.0.0");
        var plugins = json.getAsJsonArray("plugins");
        assertEquals(1, plugins.size());
        assertEquals("actions", plugins.get(0).getAsJsonObject().get("id").getAsString());
    }

    @Test
    void manifestIncludesSuites() {
        AdminIntegration.bind(AdminRoutes.INSTANCE, AdminServer.INSTANCE);
        AdminIntegration.register(new SamplePlugin());
        var json = AdminRoutes.INSTANCE.manifestJson("1.0.0");
        assertTrue(json.getAsJsonArray("suites").size() >= 1);
    }

    private static final class SamplePlugin implements AdminPlugin {
        @Override
        public String id() {
            return "actions";
        }

        @Override
        public String displayName() {
            return "Actions";
        }

        @Override
        public List<String> tabs() {
            return List.of("groups");
        }

        @Override
        public String suiteId() {
            return "chzzk";
        }

        @Override
        public String suiteLabel() {
            return "chzzk";
        }

        @Override
        public int suiteOrder() {
            return 10;
        }

        @Override
        public void registerAdmin(AdminRegistry registry) {
            registry.panel(new AdminPanelDescriptor("groups", id(), AdminPanelDescriptor.MOUNT_DASHBOARD, 10, "panel.js", "actions.ui.groups.title"));
        }
    }
}
