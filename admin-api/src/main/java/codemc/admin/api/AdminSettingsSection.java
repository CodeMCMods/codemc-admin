package codemc.admin.api;

import java.util.Objects;

public record AdminSettingsSection(
        String id,
        String featureId,
        int order,
        String script,
        String titleKey
) {
    public AdminSettingsSection {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(featureId, "featureId");
        Objects.requireNonNull(script, "script");
        if (titleKey == null) {
            titleKey = featureId + ".settings." + id;
        }
    }
}
