import godotAdapterSource from './resources/godot/medot_project_data.gd?raw';
import godotReadmeSource from './resources/godot/README.md?raw';

/**
 * The exact GDScript installed by the `godot-standard` engine stage.
 *
 * Exported as a string so tests and tooling can materialize it without going
 * through the Tauri filesystem adapter.
 */
export const GODOT_PROJECT_DATA_SOURCE = godotAdapterSource;

/** The README installed next to {@link GODOT_PROJECT_DATA_SOURCE}. */
export const GODOT_PROJECT_DATA_README = godotReadmeSource;
