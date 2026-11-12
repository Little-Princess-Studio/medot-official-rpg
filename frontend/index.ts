import manifestJson from './manifest.json';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import { registerTemplateSerializationProvider } from '@core/plugins/core/templateSerialization';
import { registerTemplateToolProvider } from '@core/agent/templateTools';
import { JSSerializer } from '@core/plugins/built-in/serializers/JSSerializer';
import type { PluginManifest } from '@core/plugins/types';
import { registerRpgActions } from './actions';
import { createEngineTools } from './engineTools';
import { InstructionBuilder } from './serialization/InstructionBuilder';
import { scaffoldStandardGodot, scaffoldStandardProject } from './scaffold';

export const manifest = manifestJson as PluginManifest;

/**
 * Register the official RPG template package.
 *
 * Two runtime providers are owned by this package, both keyed by the plugin id:
 * the instruction builder for the serialized event artifact and the Godot
 * engine tool adapters for the agent. Both are inert until official-rpg itself
 * is registered, so registration order does not expose tools for a missing
 * plugin.
 */
export function registerOfficialRpgPlugin(): boolean | Promise<boolean> {
  registerTemplateSerializationProvider('official-rpg', () => new InstructionBuilder());
  registerTemplateToolProvider('official-rpg', createEngineTools);

  return pluginRegistry.register(
    {
      ...manifest,
      nodes: registerRpgActions()
    },
    new Map(),
    new Map([['JSSerializer', JSSerializer]]),
    '',
    new Map(),
    new Map([['scaffoldStandardProject', scaffoldStandardProject]]),
    new Map(),
    new Map(),
    new Map([['scaffoldStandardGodot', scaffoldStandardGodot]])
  );
}

export { scaffoldStandardGodot, scaffoldStandardProject };
export { GODOT_PROJECT_DATA_README, GODOT_PROJECT_DATA_SOURCE } from './godotAdapter';
export default registerOfficialRpgPlugin;
