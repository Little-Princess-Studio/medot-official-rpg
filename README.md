# Medot Official RPG Template

Standalone source package for **RPG Project** (template ID `standard`). It owns the scaffold and seed resources that previously lived in the editor core.

## Host contract

The editor mounts this repository as a submodule at `vendor/medot-official-rpg`.
Source development and tests run from the editor checkout so they use the
same host SDK, compiler and test configuration. The package can also be built
independently of the editor frontend and installed through Manage Templates.

Package `0.1.1` gives the updated RPG template its own installable version.
Install it alongside `0.1.0`, then explicitly select it in the composition of
any existing project you want to upgrade. This version does not change the
project-data contract used by the Godot target and its data provider.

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

## Asset landing

The RPG plugin contributes a `Materials` destination to output nodes without
requiring an engine target. Processed images and slices land in the same material
library used by the canvas and GUI editor: `<assetConfig.dataDir>/materials`
(normally `<project>/data/materials`). Existing files require confirmation;
case-only collisions block export. The shared host transaction writer rechecks
file hashes and rolls back a failed batch. Development mode loads this provider
from source through the regular plugin loader.

Logical slicing exports the processed original texture and a version 1 region
descriptor in one transaction, named `<output>.png` and `<output>.atlas.json`
(the image extension follows its actual format). Each descriptor names a sibling
image and stable region IDs with integer `x/y/w/h` rectangles. The material
browser and GUI consume these regions without cropped files or engine-specific
resources. Independent slice files remain an explicit output option.

## Asset canvas

The template contributes map and walking workflows and a landing adapter for the
asset canvas. The palette offers a choice between subgraph insertion and direct
expansion for the composite workflows.

- `standard-walking-subgraph` and `standard-walking-preset` resolve
  `insertStandardWalkingWorkflow`, which delegates insertion to the core canvas
  runtime. They require the `image` and `walking-video` model capabilities, so
  model packages such as Qwen Image Turbo and H3 provide the implementations
  while this package names no model, provider, or ComfyUI node.
- `standard-tilemap` and `standard-desert-town` use the shared
  `@medot/asset-workflows` source library. It is bundled from the editor source
  tree, not installed separately at runtime.
- `rpg-asset-landing` resolves `rpgAssetLandingProvider` and offers
  three project-owned targets: `assets/characters`, `data/materials` (the
  Material Library root) and `tilesets` (the map editor tileset root). The
  image formats are PNG, JPEG, and WebP; Materials also accepts GIF and atlas
  descriptors, and Tilesets accepts the tilemap JSON sidecar. The material
  directory follows the project's configured asset data directory.

Landing is a two-phase plan and commit. Commit recomputes the plan and writes
through `asset_landing_commit`, which re-checks every path precondition under
its journaled transaction. Landing writes bytes only: it creates no Godot
`.import` files, does not edit `editor_project.json`, and does not wire assets
into scenes. The Godot data adapter reads JSON only, so no engine runtime
consumption is claimed.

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
