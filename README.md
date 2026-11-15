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
- `composition.kind`: `template` for `standard`

## Registration

`frontend/index.ts` default-exports `registerOfficialRpgPlugin()`, which calls `PluginRegistry.register` with plugin ID `official-rpg`. The manifest contributes the `standard` template and resolves the `scaffoldStandardProject` export from `frontend/scaffold.ts`.

The scaffold returns a project config with `templateId: "standard"`; core
persists `editor_project.json` after the optional engine stage succeeds.

## Engine integration

The template package owns editor data only. The `godot-standard` engine was
moved to the `rpg-official-godot-target` package, and the Godot 4 data adapter
bytes were moved to `rpg-official-godot-target-data` behind the
`rpg.godot.project-data` capability. The target requests that slot and binds
the data package as its default provider.

The adapter is still a **data adapter, not a game runtime**: it loads
`editor_project.json` and `data/database/variables.json` through `FileAccess`.
The target deliberately does not write `project.godot`, a main scene, or
gameplay code. Integrate the generated folder into your own Godot 4 project
and call:

```gdscript
var data = preload("res://godot/medot_project_data.gd").new()
var err := data.load_project("res://")
```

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
