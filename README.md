# Medot Official RPG Template

Standalone source package for **RPG Project** (template ID `standard`). It owns the scaffold and seed resources that previously lived in the editor core.

## Host contract

The editor mounts this repository as a submodule at `vendor/medot-official-rpg`.
Source development and tests run from the editor checkout so they use the
same host SDK, compiler and test configuration. The package can also be built
independently of the editor frontend and installed through Manage Templates.

The Medot Editor host supplies the core SDK modules through the `@core/*` alias: Vue types, Tauri filesystem access, the persistence adapter, project types, and the plugin registry. `@medot/editor-core` is declared as a peer dependency because the host must provide that SDK.

## Descriptor

`medot-template.json` is the package descriptor:

- `version`: `1`
- `pluginId`: `official-rpg`
- `templateIds`: `["standard"]`
- `frontend`: `frontend/index.ts`

## Registration

`frontend/index.ts` default-exports `registerOfficialRpgPlugin()`, which calls `PluginRegistry.register` with plugin ID `official-rpg`. The manifest contributes the `standard` template and resolves the `scaffoldStandardProject` export from `frontend/scaffold.ts`.

The scaffold explicitly writes `templateId: "standard"` into every new `editor_project.json`.

## Tests

From the editor checkout:

```bash
npx vitest run vendor/medot-official-rpg/frontend
npm run template:pack -- vendor/medot-official-rpg
```

## Maintenance

Commit and push template changes in this repository first, then update the
editor repository's submodule pointer to that commit. Do not copy template
sources back into the editor core. Native/build outputs, dependency directories
and local test data do not belong in this repository.
