# Admin plugin guide

Extend the CodeMC Admin dashboard from your NeoForge mod using **`codemc-admin-api`**.

## Dependencies

```gradle
repositories {
    mavenLocal()
    maven {
        url = uri('https://maven.pkg.github.com/CodeMCMods/codemc-admin')
        credentials {
            username = findProperty('gpr.user') ?: System.getenv('GITHUB_ACTOR')
            password = findProperty('gpr.key') ?: System.getenv('GITHUB_TOKEN')
        }
    }
}

dependencies {
    compileOnly 'dev.codemc:codemc-admin-api:1.0.0'
}
```

Runtime: install the **`codemc_admin`** mod JAR so `AdminIntegration` can bind the HTTP host.

## Register a plugin

```java
import codemc.admin.api.*;

@Mod("my_mod")
public class MyMod {
    public MyMod() {
        AdminIntegration.register(new AdminPlugin() {
            @Override public String id() { return "my-mod"; }
            @Override public String displayName() { return "My Mod"; }
            @Override public List<String> tabs() { return List.of("main"); }
            @Override public String suiteId() { return "chzzk"; }
            @Override public String suiteLabel() { return "치지직"; }
            @Override public int suiteOrder() { return 10; }

            @Override
            public void registerAdmin(AdminRegistry registry) {
                registry.asset("/plugins/my-mod", MyMod.class);
                registry.panel(new AdminPanelDescriptor(
                    "main", id(), AdminPanelDescriptor.MOUNT_DASHBOARD,
                    10, "panel.js", "my.mod.title"));
                registry.register("/api/my-mod/status", MyRoutes::handleStatus);
            }
        });
    }
}
```

Call `AdminIntegration.register` during mod construction. If `codemc_admin` loads later, plugins are queued until `AdminIntegration.bind`.

## chzzk feature mods

Feature mods implement both `ChzzkFeatureModule` and `AdminPlugin`, then:

```java
ChzzkFeatures.register(feature); // also registers AdminPlugin when implemented
```

Delegate suite metadata to `ChzzkFeatureModule` defaults:

```java
@Override public int suiteOrder() {
    return ChzzkFeatureModule.super.suiteOrder();
}
```

## Web suite package

Add UI under `web/packages/suites/<suite>/plugin-<id>/` and sync into your mod:

```batch
set CHZZK_WEB_ROOT=..\web
set CHZZK_WEB_PLUGIN_DIR=plugin-my-mod
gradlew.bat syncAdminAssets
```

Classpath target: `assets/chzzkapi/admin/plugins/<id>/`.

Panels must call `registerDashboardPanel` / `registerSettingsSection` from the shell API (see existing `plugin-actions`).

## Manifest

`GET /api/admin/manifest` lists suites, plugins, panels, and settings contributed by all registered `AdminPlugin` instances.

## Open dashboard from game

Any mod on the classpath can call:

```java
AdminIntegration.openInBrowser();
String url = AdminIntegration.publicUrl();
```

`chzzk-core` wires `/chzzk ui` to these helpers.
