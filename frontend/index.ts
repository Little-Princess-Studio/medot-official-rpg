import manifestJson from './manifest.json';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import { registerTemplateSerializationProvider } from '@core/plugins/core/templateSerialization';
import { JSSerializer } from '@core/plugins/built-in/serializers/JSSerializer';
import type { PluginManifest } from '@core/plugins/types';
import { registerRpgActions } from './actions';
import { InstructionBuilder } from './serialization/InstructionBuilder';
import { scaffoldStandardProject } from './scaffold';
import { registerRpgAgentTools } from './agentTools';

export { registerRpgAgentTools };

export const manifest = manifestJson as PluginManifest;

/**
 * Register the official RPG template package.
 *
 * This package owns the `standard` template, its editor data scaffold, RPG
 * action nodes, and the event instruction builder. Engine integration lives in
 * `rpg-official-godot-target`; the Godot data adapter lives in
 * `rpg-official-godot-target-data`.
 */
export function registerOfficialRpgPlugin(): boolean | Promise<boolean> {
  registerRpgAgentTools();
  registerTemplateSerializationProvider('official-rpg', () => new InstructionBuilder());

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
    new Map()
  );
}

export { scaffoldStandardProject };
export default registerOfficialRpgPlugin;
