import manifestJson from './manifest.json';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import { registerTemplateSerializationProvider } from '@core/plugins/core/templateSerialization';
import { JSSerializer } from '@core/plugins/built-in/serializers/JSSerializer';
import type { PluginManifest } from '@core/plugins/types';
import { registerRpgActions } from './actions';
import { InstructionBuilder } from './serialization/InstructionBuilder';
import { scaffoldStandardProject } from './scaffold';
import { registerRpgAgentTools } from './agentTools';
import { registerRpgVerificationRunners } from './verificationRunner';
import { rpgAssetLandingProvider } from './assetLanding';
import { insertStandardWalkingWorkflow } from './templateCanvasWorkflows';
import { insertStandardTilemapWorkflow } from './tilemapWorkflow';
import { insertInteriorSceneLayeringWorkflow, insertOutdoorSceneLayeringWorkflow } from '@medot/asset-workflows/scene-layering';
import { insertFastWalkingWorkflow } from '@medot/asset-workflows/fast-walking';

export const manifest = manifestJson as PluginManifest;

export { registerRpgAgentTools };

export function registerRpgRuntime(): void {
  registerRpgAgentTools();
  registerRpgVerificationRunners();
}

/**
 * Register the official RPG template package.
 *
 * This package owns the `standard` template, its editor data scaffold, RPG
 * action nodes, the event instruction builder, the template's asset-canvas
 * workflows, and the asset landing adapter. Engine integration lives in
 * `rpg-official-godot-target`; the Godot data adapter lives in
 * `rpg-official-godot-target-data`.
 */
export function registerOfficialRpgPlugin(): boolean | Promise<boolean> {
  registerRpgRuntime();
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
    new Map([['rpgAssetLandingProvider', rpgAssetLandingProvider]]),
    new Map([
      ['insertStandardWalkingWorkflow', insertStandardWalkingWorkflow],
      ['insertFastWalkingWorkflow', insertFastWalkingWorkflow],
      ['insertStandardTilemapWorkflow', insertStandardTilemapWorkflow],
      ['insertOutdoorSceneLayeringWorkflow', insertOutdoorSceneLayeringWorkflow],
      ['insertInteriorSceneLayeringWorkflow', insertInteriorSceneLayeringWorkflow]
    ]),
    new Map()
  );
}

export { scaffoldStandardProject };
export { rpgAssetLandingProvider } from './assetLanding';
export { insertStandardWalkingWorkflow } from './templateCanvasWorkflows';
export { insertStandardTilemapWorkflow } from './tilemapWorkflow';
export { insertInteriorSceneLayeringWorkflow, insertOutdoorSceneLayeringWorkflow };
export { insertFastWalkingWorkflow };
export default registerOfficialRpgPlugin;
