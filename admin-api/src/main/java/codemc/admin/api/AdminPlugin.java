package codemc.admin.api;

import java.util.List;

/**
 * Mod that contributes Admin UI panels and HTTP routes.
 */
public interface AdminPlugin {

    String id();

    String displayName();

    List<String> tabs();

    String suiteId();

    String suiteLabel();

    int suiteOrder();

    void registerAdmin(AdminRegistry registry);
}
