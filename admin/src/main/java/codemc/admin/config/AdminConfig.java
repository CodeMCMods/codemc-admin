package codemc.admin.config;

import codemc.admin.api.AdminHost;
import com.electronwill.nightconfig.core.Config;
import com.electronwill.nightconfig.core.file.CommentedFileConfig;
import net.neoforged.fml.loading.FMLPaths;

import java.nio.file.Files;
import java.nio.file.Path;

public record AdminConfig(
        boolean enabled,
        int port,
        boolean streamerMode
) {
    private static final String CONFIG_DIR = "codemc-admin";
    private static final String CONFIG_FILE = "admin.toml";

    public static AdminConfig defaults() {
        return new AdminConfig(true, AdminHost.DEFAULT_PORT, false);
    }

    public static Path configDir(Path rootConfigDir) {
        return rootConfigDir.resolve(CONFIG_DIR);
    }

    public static Path configFile(Path rootConfigDir) {
        return configDir(rootConfigDir).resolve(CONFIG_FILE);
    }

    public static AdminConfig load(Path rootConfigDir) {
        Path file = configFile(rootConfigDir);
        if (!Files.isRegularFile(file)) {
            AdminConfig defaults = defaults();
            save(rootConfigDir, defaults);
            return defaults;
        }
        try (CommentedFileConfig config = CommentedFileConfig.builder(file).sync().build()) {
            config.load();
            boolean enabled = config.getOrElse("admin.enabled", true);
            int port = clampPort(config.getOrElse("admin.port", AdminHost.DEFAULT_PORT));
            boolean streamerMode = config.getOrElse("admin.streamerMode", false);
            return new AdminConfig(enabled, port, streamerMode);
        } catch (Exception e) {
            return defaults();
        }
    }

    public static void save(Path rootConfigDir, AdminConfig cfg) {
        Path dir = configDir(rootConfigDir);
        Path file = configFile(rootConfigDir);
        try {
            Files.createDirectories(dir);
            try (CommentedFileConfig config = CommentedFileConfig.builder(file).sync().build()) {
                config.set("admin.enabled", cfg.enabled());
                config.set("admin.port", cfg.port());
                config.set("admin.streamerMode", cfg.streamerMode());
                config.save();
            }
        } catch (Exception ignored) {
        }
    }

    public static Path langOverrideDir() {
        return configDir(FMLPaths.CONFIGDIR.get()).resolve("admin-lang");
    }

    private static int clampPort(int port) {
        if (port < 1 || port > 65535) {
            return AdminHost.DEFAULT_PORT;
        }
        return port;
    }
}
