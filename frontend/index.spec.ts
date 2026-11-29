import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import {
  clearTemplateSerializationProviders,
  resolveTemplateSerialization
} from '@core/plugins/core/templateSerialization';
import { createTemplateTools } from '@core/agent/templateTools';
import { JSSerializer } from '@core/plugins/built-in/serializers/JSSerializer';
import { getLandingAvailability, listLandingTargets } from '@core/assetLanding/service';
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

vi.mock('@tauri-apps/plugin-fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tauri-apps/plugin-fs')>();
  return {
    ...actual,
    exists: fsMocks.existsMock,
    mkdir: fsMocks.mkdirMock,
    readDir: fsMocks.readDirMock,
    remove: fsMocks.removeMock
  };
});

vi.mock('@core/services/persistence', () => ({
  safeWriteFile: persistenceMocks.safeWriteFileMock
}));

import registerOfficialRpgPlugin, {
  manifest,
  registerOfficialRpgPlugin as namedRegisterOfficialRpgPlugin
} from './index';
import { rpgAssetLandingProvider } from './assetLanding';

describe('official RPG plugin registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    clearTemplateSerializationProviders();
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
    pluginRegistry.clear();
    vi.restoreAllMocks();
  });

  it('registers plugin official-rpg with the standard template only', async () => {
    expect(await registerOfficialRpgPlugin()).toBe(true);

    expect(pluginRegistry.getPlugin('official-rpg')).toBeDefined();
    expect(manifest.id).toBe('official-rpg');
    expect(manifest.contributes?.projectTemplates?.map((template) => template.id)).toEqual(['standard']);
    expect(manifest.contributes?.projectEngines).toBeUndefined();
    expect(listTemplates().map((template) => template.id)).toEqual(['standard']);
    expect(listProjectEngines('standard')).toEqual([]);
    expect(getTemplateCapabilities('standard')).toEqual({ walkingSpriteSample: true, characterArtSample: true });
    for (const type of ['if', 'repeat', 'loop-while', 'merge', 'set_variable', 'wait', 'debug']) {
      expect(pluginRegistry.getNodeDefinition(type)).toBeDefined();
      expect(pluginRegistry.getSerializer(type)).toBe(JSSerializer);
    }
    expect(namedRegisterOfficialRpgPlugin).toBe(registerOfficialRpgPlugin);
  });

  it('exposes the standard walking workflows and asset landing adapter', async () => {
    await registerOfficialRpgPlugin();

    expect(manifest.contributes?.templateCanvasWorkflows?.map((workflow) => workflow.id)).toEqual([
      'standard-tilemap',
      'standard-scene-outdoor',
      'standard-scene-interior',
      'standard-walking-fast',
      'standard-walking-preset'
    ]);
    expect(pluginRegistry.getTemplateCanvasWorkflows('standard').map((workflow) => workflow.kind)).toEqual([
      'tilemap',
      'scene-outdoor',
      'scene-interior',
      'walking-fast',
      'preset'
    ]);
    expect(pluginRegistry.getTemplateCanvasWorkflows('rmva')).toEqual([]);

    const landing = pluginRegistry.getAssetLandingProvider('standard');
    expect(landing?.contribution).toMatchObject({
      id: 'rpg-asset-landing',
      projectTemplateId: 'standard'
    });
    expect(landing?.provider).toBe(rpgAssetLandingProvider);
  });

  it('removes the asset workflows and landing adapter when unregistered', async () => {
    await registerOfficialRpgPlugin();

    pluginRegistry.unregister('official-rpg');

    expect(pluginRegistry.getTemplateCanvasWorkflows('standard')).toEqual([]);
    expect(pluginRegistry.getAssetLandingProvider('standard')).toBeUndefined();
  });

  it('registers the serialization builder without contributing engine tools', async () => {
    await registerOfficialRpgPlugin();

    const serialization = resolveTemplateSerialization('standard');
    expect(serialization).toMatchObject({
      pluginId: 'official-rpg',
      templateId: 'standard'
    });
    expect(serialization?.builder.build({ nodes: [], edges: [] })).toEqual([]);

    expect(resolveTemplateSerialization(undefined)).toBeUndefined();
    expect(createTemplateTools('/project').map((tool) => tool.name)).toEqual([
      'official-rpg.variables.read',
      'official-rpg.variables.edit',
      'official-rpg.variables.validate',
      'official-rpg.events.read',
      'official-rpg.events.edit',
      'official-rpg.events.validate'
    ]);
  });

  it('offers asset landing for standard projects without an engine target', async () => {
    await registerOfficialRpgPlugin();
    const project = { projectPath: '/project', templateId: 'standard' };

    expect(getLandingAvailability(project)).toMatchObject({ available: true });
    expect(await listLandingTargets(project)).toEqual([
      expect.objectContaining({ id: 'characters', acceptedMimeTypes: expect.arrayContaining(['image/png']) }),
      expect.objectContaining({ id: 'materials', acceptedMimeTypes: expect.arrayContaining(['image/png']) }),
      expect.objectContaining({ id: 'tilesets', acceptedMimeTypes: expect.arrayContaining(['image/png', 'application/json']) })
    ]);

    pluginRegistry.unregister('official-rpg');
    expect(getLandingAvailability(project)).toMatchObject({ available: false });
  });

  it('stops resolving providers when the plugin is unregistered', async () => {
    await registerOfficialRpgPlugin();
    expect(resolveTemplateSerialization('standard')).toBeDefined();

    pluginRegistry.unregister('official-rpg');

    expect(resolveTemplateSerialization('standard')).toBeUndefined();
    expect(resolveTemplateSerialization(undefined)).toBeUndefined();
    expect(createTemplateTools('/project')).toEqual([]);
  });

  it('creates a standard project with editor data only', async () => {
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
    expect(writtenPaths.some((path) => path.includes('/godot/'))).toBe(false);
    expect(writtenPaths).not.toContain('/tmp/standard-project/project.godot');
  });

  it('rejects an engine the template package does not own', async () => {
    await registerOfficialRpgPlugin();

    await expect(createProjectFromTemplate('/tmp/standard-godot', 'standard', 'godot-standard'))
      .rejects.toThrow('Unknown project engine: godot-standard');
    expect(fsMocks.mkdirMock).not.toHaveBeenCalled();
    expect(persistenceMocks.safeWriteFileMock).not.toHaveBeenCalled();
  });

  it('is idempotent for the plugin registry', async () => {
    await registerOfficialRpgPlugin();
    expect(await registerOfficialRpgPlugin()).toBe(false);

    expect(pluginRegistry.getAllPlugins().filter((plugin) => plugin.id === 'official-rpg')).toHaveLength(1);
  });
});
