package codemc.admin.api;

/**
 * Extended Admin registration: HTTP routes, UI panels, static assets, i18n.
 */
public interface AdminRegistry extends AdminRegistrar {

    /** Records plugin metadata for manifest generation. */
    default void trackPlugin(AdminPlugin plugin) {
    }

    void panel(AdminPanelDescriptor panel);

    void settingsSection(AdminSettingsSection section);

    /**
     * @param urlPrefix e.g. {@code "/plugins/actions"}
     * @param anchor    class whose classloader owns {@code assets/chzzkapi/admin/plugins/}
     */
    void asset(String urlPrefix, Class<?> anchor);

    /**
     * @param locale       e.g. {@code "ko_kr"}
     * @param resourcePath classpath resource, e.g. {@code "/assets/chzzkapi/admin/plugins/lang/ko_kr.json"}
     */
    void i18n(String locale, String resourcePath);
}
