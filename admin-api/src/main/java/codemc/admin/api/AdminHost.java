package codemc.admin.api;

/**
 * Runtime surface exposed by the installed {@code codemc_admin} mod.
 */
public interface AdminHost {

    int DEFAULT_PORT = 39218;

    boolean isRunning();

    String publicUrl();

    boolean openInBrowser();

    /**
     * Optional directory for per-locale Admin UI overrides ({@code {locale}.json}).
     */
    default java.nio.file.Path langOverrideDir() {
        return null;
    }
}
