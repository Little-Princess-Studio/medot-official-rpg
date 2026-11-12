import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import {
  clearTemplateSerializationProviders,
  resolveTemplateSerialization
} from '@core/plugins/core/templateSerialization';
import {
  clearTemplateToolProviders,
  createTemplateTools
} from '@core/agent/templateTools';
import { JSSerializer } from '@core/plugins/built-in/serializers/JSSerializer';
import {
  createProjectFromTemplate,
  getTemplateCapabilities,
  listProjectEngines,
  listTemplates
} from '@core/services/projectTemplate';

const fsMocks = vi.hoisted(() => ({
  existsMock: vi.fn(),
  mkdirMock: vi.fn(),
  readDirMock: vi.fn(),
  removeMock: vi.fn()
}));

const persistenceMocks = vi.hoisted(() => ({
  safeWriteFileMock: vi.fn()
}));

vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: fsMocks.existsMock,
  mkdir: fsMocks.mkdirMock,
  readDir: fsMocks.readDirMock,
  remove: fsMocks.removeMock
}));

vi.mock('@core/services/persistence', () => ({
  safeWriteFile: persistenceMocks.safeWriteFileMock
}));

import registerOfficialRpgPlugin, {
  manifest,
  registerOfficialRpgPlugin as namedRegisterOfficialRpgPlugin
} from './index';

describe('official RPG plugin registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    clearTemplateSerializationProviders();
    clearTemplateToolProviders();
    pluginRegistry.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    Object.defineProperty(globalThis, 'window', {
      value: { navigator: { platform: 'Linux x86_64' } },
      configurable: true
    });
    fsMocks.existsMock.mockResolvedValue(true);
    fsMocks.readDirMock.mockResolvedValue([]);
    fsMocks.mkdirMock.mockResolvedValue(undefined);
    fsMocks.removeMock.mockResolvedValue(undefined);
    persistenceMocks.safeWriteFileMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    clearTemplateSerializationProviders();
    clearTemplateToolProviders();
    pluginRegistry.clear();
    vi.restoreAllMocks();
  });

  it('registers plugin official-rpg with the standard template', async () => {
    expect(await registerOfficialRpgPlugin()).toBe(true);

    expect(pluginRegistry.getPlugin('official-rpg')).toBeDefined();
    expect(manifest.id).toBe('official-rpg');
    expect(manifest.contributes?.projectTemplates?.map((template) => template.id)).toEqual(['standard']);
    expect(manifest.contributes?.projectEngines?.map((engine) => engine.id)).toEqual(['godot-standard']);
    expect(listTemplates().map((template) => template.id)).toEqual(['standard']);
    expect(listProjectEngines('standard').map((engine) => engine.id)).toEqual(['godot-standard']);
    expect(getTemplateCapabilities('standard')).toEqual({});
    for (const type of ['if', 'repeat', 'loop-while', 'merge', 'set_variable', 'wait', 'debug']) {
      expect(pluginRegistry.getNodeDefinition(type)).toBeDefined();
      expect(pluginRegistry.getSerializer(type)).toBe(JSSerializer);
    }
    expect(namedRegisterOfficialRpgPlugin).toBe(registerOfficialRpgPlugin);
  });

  it('registers the serialization builder and engine tools by plugin id', async () => {
    await registerOfficialRpgPlugin();

    const serialization = resolveTemplateSerialization('standard');
    expect(serialization).toMatchObject({
      pluginId: 'official-rpg',
      templateId: 'standard'
    });
    expect(serialization?.builder.build({ nodes: [], edges: [] })).toEqual([]);

    expect(resolveTemplateSerialization(undefined)).toBeUndefined();
    expect(createTemplateTools('/project').map((tool) => tool.name)).toEqual([
      'engine.create_scene',
      'engine.add_node',
      'engine.run_project',
      'engine.get_debug_output'
    ]);
  });

  it('stops resolving providers when the plugin is unregistered', async () => {
    await registerOfficialRpgPlugin();
    expect(resolveTemplateSerialization('standard')).toBeDefined();

    pluginRegistry.unregister('official-rpg');

    expect(resolveTemplateSerialization('standard')).toBeUndefined();
    expect(resolveTemplateSerialization(undefined)).toBeUndefined();
    expect(createTemplateTools('/project')).toEqual([]);
  });

  it('creates a standard project through the registered scaffold', async () => {
    await registerOfficialRpgPlugin();

    const project = await createProjectFromTemplate('/tmp/standard-project', 'standard');

    expect(project.templateId).toBe('standard');
    expect(persistenceMocks.safeWriteFileMock).toHaveBeenCalledWith(
      '/tmp/standard-project/editor_project.json',
      expect.stringContaining('"templateId": "standard"'),
      '/tmp/standard-project'
    );
    const writtenPaths = persistenceMocks.safeWriteFileMock.mock.calls.map((call) => String(call[0]));
    expect(writtenPaths.some((path) => path.endsWith('medot_project_data.gd'))).toBe(false);
    expect(writtenPaths).not.toContain('/tmp/standard-project/project.godot');
  });

  it('creates the Godot data adapter when the godot-standard engine is selected', async () => {
    await registerOfficialRpgPlugin();

    const project = await createProjectFromTemplate('/tmp/standard-godot', 'standard', 'godot-standard', undefined, { executable: '/engine/Godot' });

    expect(project).toMatchObject({ settings: { backendEngineId: 'godot-standard', lastRunTargetId: 'godot-standard', runtimeExecutables: { 'godot-standard': '/engine/Godot' } } });
    const writtenPaths = persistenceMocks.safeWriteFileMock.mock.calls.map((call) => String(call[0]));
    expect(writtenPaths).toContain('/tmp/standard-godot/godot/medot_project_data.gd');
    expect(writtenPaths).toContain('/tmp/standard-godot/godot/README.md');
    expect(writtenPaths).not.toContain('/tmp/standard-godot/project.godot');
    expect(writtenPaths.some((path) => path.endsWith('.tscn'))).toBe(false);
  });

  it('is idempotent for the plugin registry', async () => {
    await registerOfficialRpgPlugin();
    expect(await registerOfficialRpgPlugin()).toBe(false);

    expect(pluginRegistry.getAllPlugins().filter((plugin) => plugin.id === 'official-rpg')).toHaveLength(1);
  });
});
