import type { GameProject } from '@core/store/useProjectStore';

export const RPG_GODOT_PROJECT_DATA_SLOT = 'rpg.godot.project-data';
export const RPG_GODOT_PROJECT_DATA_CONTRACT_ID = 'rpg.godot.project-data';
export const RPG_GODOT_PROJECT_DATA_CONTRACT_VERSION = '1';
export const STANDARD_JSON_DATA_FORMAT = 'medot.standard-json.v1';

export interface ProjectDataInstallContext {
  readonly projectRoot: string;
  readonly project: GameProject;
  readonly target: { readonly pluginId: string; readonly engineId: string };
}

export interface ProjectDataProvider {
  readonly pluginId: string;
  readonly slotId: string;
  readonly contractId: string;
  readonly contractVersion: string;
  readonly dataFormats: readonly string[];
  install(context: ProjectDataInstallContext): Promise<void>;
}
