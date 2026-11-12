import { exists } from '@tauri-apps/plugin-fs';
import { registerProjectRunProvider } from '@core/services/projectRun';
import { joinPaths } from '@core/utils/path';

export function registerStandardRunProvider(): void {
  registerProjectRunProvider('official-rpg', 'standard', async (project) => {
    if (project.settings?.backendEngineId !== 'godot-standard') return [];
    const executable = project.settings.runtimeExecutables?.['godot-standard'] ?? '';
    const hasProject = await exists(joinPaths(project.projectPath, 'project.godot'));
    return [{ id: 'godot-standard', label: 'Godot', executable, args: ['--path', project.projectPath], workingDirectory: project.projectPath,
      ...(!hasProject ? { unavailableReason: 'Add a Godot project using the template data adapter before running.' } : !executable ? { unavailableReason: 'Select a Godot executable.' } : {}) }];
  });
}
