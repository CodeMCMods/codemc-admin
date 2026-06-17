# codemc-admin

NeoForge mod **`codemc_admin`** — localhost Admin dashboard host for CodeMC mods.

Also publishes:

| Artifact | Package | Role |
|----------|---------|------|
| `codemc-admin-api` | `codemc.admin.api.*` | `AdminPlugin`, `AdminRegistry`, `AdminIntegration` |
| `codemc-embedded-http` | `codemc.http.*` | `EmbeddedHttpServer` (shared with chzzk-core OAuth) |

## Install

Copy `admin/build/libs/codemcadmin-{mc}-neoforge.jar` into the server `mods/` folder together with mods that register `AdminPlugin` (e.g. `chzzk-core`, feature mods).

## Configuration

Copy [`config/admin.toml.example`](config/admin.toml.example) to `config/codemc-admin/admin.toml`:

```toml
[admin]
enabled = true
port = 39218
streamerMode = false
```

Language overrides: `config/codemc-admin/admin-lang/`.

## Build

```batch
gradlew.bat publishToMavenLocal
set CHZZK_WEB_ROOT=..\web
cd admin
gradlew.bat syncAdminAssets shadowJar
```

## Admin UI assets

Shell only (`packages/shell`) is synced into this mod JAR at `assets/chzzkapi/admin/`.  
Suite plugins (`plugin-core`, `plugin-actions`, …) are synced by each chzzk mod repo.

## Dev UI server

```batch
set CHZZK_WEB_ROOT=..\web
gradlew.bat :admin:adminDev
```

Or from the web repo: `npm run dev` / `npm run dev:proxy` (proxy → game `:39218`).

## Integrating another mod

1. Add `compileOnly dev.codemc:codemc-admin-api` (mavenLocal or GitHub Packages).
2. Implement `AdminPlugin` and call `AdminIntegration.register(plugin)` at mod init (or implement `ChzzkFeatureModule` + `AdminPlugin` and use `ChzzkFeatures.register`).
3. Optional FML dependency: `codemc_admin` with `type="optional"`.

See [`docs/plugin-guide.md`](docs/plugin-guide.md).

## Publish

Tag `v*` → GitHub Packages (`dev.codemc:codemc-admin-api`, `dev.codemc:codemc-embedded-http`, `dev.codemc:codemc-admin`).

## Related repos

| Repo | Role |
|------|------|
| `web` | Frontend source |
| `chzzk-core` | Core API routes via `CoreAdminPlugin` |
| `chzzk-actions` / `donations` / `subscriptions` | Suite plugins + panels |
