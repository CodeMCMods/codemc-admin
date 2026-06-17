package codemc.admin.api;

import java.util.List;
import java.util.Objects;

public record AdminPanelDescriptor(
        String id,
        String featureId,
        String mount,
        int order,
        String script,
        String titleKey,
        List<String> depends
) {
    public static final String MOUNT_DASHBOARD = "dashboard";
    public static final String MOUNT_SETTINGS = "settings";

    public AdminPanelDescriptor {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(featureId, "featureId");
        Objects.requireNonNull(mount, "mount");
        Objects.requireNonNull(script, "script");
        if (!MOUNT_DASHBOARD.equals(mount) && !MOUNT_SETTINGS.equals(mount)) {
            throw new IllegalArgumentException("mount must be dashboard or settings: " + mount);
        }
        if (titleKey == null) {
            titleKey = featureId + ".panel." + id;
        }
        depends = depends == null ? List.of() : List.copyOf(depends);
    }

    public AdminPanelDescriptor(String id, String featureId, String mount, int order, String script, String titleKey) {
        this(id, featureId, mount, order, script, titleKey, List.of());
    }
}
