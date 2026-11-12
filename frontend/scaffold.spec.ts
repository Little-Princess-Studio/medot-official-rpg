/// <reference types="node" />

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const fsMocks = vi.hoisted(() => ({
  existsMock: vi.fn(),
  mkdirMock: vi.fn(),
  readDirMock: vi.fn(),
  writeTextFileMock: vi.fn()
}));

const persistenceMocks = vi.hoisted(() => ({
  safeWriteFileMock: vi.fn()
}));

vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: fsMocks.existsMock,
  mkdir: fsMocks.mkdirMock,
  readDir: fsMocks.readDirMock,
  writeTextFile: fsMocks.writeTextFileMock
}));

vi.mock('@core/services/persistence', () => ({
  safeWriteFile: persistenceMocks.safeWriteFileMock
}));

import { scaffoldStandardGodot, scaffoldStandardProject } from './scaffold';

const normalizeSlashes = (value: string): string => value.replace(/\\/g, '/');

describe('scaffoldStandardProject', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(globalThis, 'window', {
      value: {
        navigator: {
          platform: 'Linux x86_64'
        }
      },
      configurable: true
    });
  });

  it('creates the standard project structure, writes the standard template id, and rewrites asset directories', async () => {
    fsMocks.existsMock.mockResolvedValue(true);
    fsMocks.readDirMock.mockResolvedValue([]);
    fsMocks.mkdirMock.mockResolvedValue(undefined);
    persistenceMocks.safeWriteFileMock.mockResolvedValue(undefined);

    const project = await scaffoldStandardProject('/tmp/medot-project');

    expect(project.projectPath).toBe('/tmp/medot-project');
    expect(project.templateId).toBe('standard');
    expect(project.assetConfig.tilesetsDir).toBe('/tmp/medot-project/tilesets');
    expect(project.assetConfig.dataDir).toBe('/tmp/medot-project/data');
    expect(project.assetConfig.pluginsDir).toBe('/tmp/medot-project/plugins');

    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/Config', { recursive: true });
    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/Config/schema', { recursive: true });
    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/plugins', { recursive: true });
    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/tilesets', { recursive: true });
    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/data', { recursive: true });
    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/data/database', { recursive: true });
    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/data/events', { recursive: true });
    const createdDirectories = fsMocks.mkdirMock.mock.calls.map((call) => call[0] as string);
    expect(createdDirectories.some((path) => path.includes('/Graphics/'))).toBe(false);
    expect(createdDirectories.some((path) => path.includes('/Audio/'))).toBe(false);

    const writtenPaths = persistenceMocks.safeWriteFileMock.mock.calls.map((call) => call[0]);
    expect(writtenPaths).toEqual([
      '/tmp/medot-project/Config/schema/README.md',
      '/tmp/medot-project/Config/schema/variables.schema.json',
      '/tmp/medot-project/Config/condition.schema.json',
      '/tmp/medot-project/data/database/variables.json',
      '/tmp/medot-project/plugins/demo_message_box_node.plugin.js',
      '/tmp/medot-project/plugins/README.md'
    ]);

    const schemaWrite = persistenceMocks.safeWriteFileMock.mock.calls.find(
      (call) => call[0] === '/tmp/medot-project/Config/schema/variables.schema.json'
    );
    expect(schemaWrite).toBeTruthy();
    expect(JSON.parse(schemaWrite?.[1] as string).tables[0].id).toBe('variables');

    const variablesDataWrite = persistenceMocks.safeWriteFileMock.mock.calls.find(
      (call) => call[0] === '/tmp/medot-project/data/database/variables.json'
    );
    expect(variablesDataWrite).toBeTruthy();
    expect(JSON.parse(variablesDataWrite?.[1] as string)).toEqual({});

    expect(writtenPaths).not.toContain('/tmp/medot-project/Config/schema/actors.schema.json');
    expect(writtenPaths).not.toContain('/tmp/medot-project/Config/schema/items.schema.json');
    expect(writtenPaths).not.toContain('/tmp/medot-project/Config/schema/skills.schema.json');

    // Core owns editor_project.json, so the base data stage must not write it.
    expect(writtenPaths).not.toContain('/tmp/medot-project/editor_project.json');
    expect(writtenPaths).not.toContain('/tmp/medot-project/project.godot');
    expect(writtenPaths.some((path) => String(path).includes('/godot/'))).toBe(false);
  });

  it('never writes adapter or engine files during the base stage, even when an engine is selected', async () => {
    fsMocks.existsMock.mockResolvedValue(true);
    fsMocks.readDirMock.mockResolvedValue([]);
    fsMocks.mkdirMock.mockResolvedValue(undefined);
    persistenceMocks.safeWriteFileMock.mockResolvedValue(undefined);

    await scaffoldStandardProject('/tmp/medot-project', { backendEngineId: 'godot-standard' });

    const writtenPaths = persistenceMocks.safeWriteFileMock.mock.calls.map((call) => String(call[0]));
    expect(writtenPaths.some((path) => path.endsWith('medot_project_data.gd'))).toBe(false);
    expect(writtenPaths).not.toContain('/tmp/medot-project/project.godot');
  });

  it('installs only the Godot data adapter and its README during the engine stage', async () => {
    fsMocks.mkdirMock.mockResolvedValue(undefined);
    persistenceMocks.safeWriteFileMock.mockResolvedValue(undefined);

    await scaffoldStandardGodot('/tmp/medot-project', {
      projectPath: '/tmp/medot-project',
      templateId: 'standard',
      assetConfig: {
        tilesetsDir: '/tmp/medot-project/tilesets',
        dataDir: '/tmp/medot-project/data',
        pluginsDir: '/tmp/medot-project/plugins',
        globalTileSize: 32
      },
      maps: {}
    });

    expect(fsMocks.mkdirMock).toHaveBeenCalledWith('/tmp/medot-project/godot', { recursive: true });
    const writtenPaths = persistenceMocks.safeWriteFileMock.mock.calls.map((call) => String(call[0]));
    expect(writtenPaths).toEqual([
      '/tmp/medot-project/godot/medot_project_data.gd',
      '/tmp/medot-project/godot/README.md'
    ]);
    expect(writtenPaths.some((path) => path.endsWith('project.godot'))).toBe(false);
    expect(writtenPaths.some((path) => path.endsWith('.tscn'))).toBe(false);
  });

  it('rejects a non-empty target directory', async () => {
    fsMocks.existsMock.mockResolvedValue(true);
    fsMocks.readDirMock.mockResolvedValue([
      { name: 'existing.txt', isFile: true, isDirectory: false, isSymlink: false }
    ]);

    await expect(scaffoldStandardProject('/tmp/non-empty-project')).rejects.toThrow(
      'New Project requires an empty target directory.'
    );

    expect(fsMocks.mkdirMock).not.toHaveBeenCalled();
    expect(persistenceMocks.safeWriteFileMock).not.toHaveBeenCalled();
  });

  it('materializes a real standard project in an empty directory', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'medot-official-rpg-'));
    const targetDir = join(tempRoot, 'project');

    fsMocks.existsMock.mockImplementation(async (targetPath: string) => {
      try {
        await stat(targetPath);
        return true;
      } catch {
        return false;
      }
    });
    fsMocks.readDirMock.mockImplementation(async (targetPath: string) => {
      const entries = await readdir(targetPath, { withFileTypes: true });
      return entries.map((entry) => ({
        name: entry.name,
        isFile: entry.isFile(),
        isDirectory: entry.isDirectory(),
        isSymlink: entry.isSymbolicLink()
      }));
    });
    fsMocks.mkdirMock.mockImplementation(async (targetPath: string, options?: { recursive?: boolean }) => {
      await mkdir(targetPath, { recursive: options?.recursive ?? false });
    });
    persistenceMocks.safeWriteFileMock.mockImplementation(async (targetPath: string, content: string) => {
      await writeFile(targetPath, content, 'utf8');
    });

    try {
      const project = await scaffoldStandardProject(targetDir);
      const schemaReadme = await readFile(join(targetDir, 'Config', 'schema', 'README.md'), 'utf8');
      const schemaDocument = JSON.parse(
        await readFile(join(targetDir, 'Config', 'schema', 'variables.schema.json'), 'utf8')
      );
      const variablesData = JSON.parse(await readFile(join(targetDir, 'data', 'database', 'variables.json'), 'utf8'));
      const seededConditions = JSON.parse(await readFile(join(targetDir, 'Config', 'condition.schema.json'), 'utf8'));
      const pluginFiles = await readdir(join(targetDir, 'plugins'));

      expect(normalizeSlashes(project.projectPath)).toBe(normalizeSlashes(targetDir));
      expect(project.templateId).toBe('standard');
      expect(normalizeSlashes(project.assetConfig.tilesetsDir)).toBe(
        normalizeSlashes(join(targetDir, 'tilesets'))
      );
      expect(normalizeSlashes(project.assetConfig.dataDir)).toBe(normalizeSlashes(join(targetDir, 'data')));
      expect(normalizeSlashes(project.assetConfig.pluginsDir)).toBe(
        normalizeSlashes(join(targetDir, 'plugins'))
      );
      expect(schemaReadme).toContain('Schema Directory');
      expect(schemaDocument.tables[0].id).toBe('variables');
      expect(variablesData).toEqual({});
      expect(seededConditions.conditions.length).toBeGreaterThan(0);
      expect(pluginFiles).toContain('demo_message_box_node.plugin.js');
      expect(pluginFiles).toContain('README.md');

      expect(await readdir(join(targetDir, 'Config', 'schema'))).not.toContain('actors.schema.json');
      expect(await readdir(join(targetDir, 'Config', 'schema'))).not.toContain('items.schema.json');
      expect(await readdir(join(targetDir, 'Config', 'schema'))).not.toContain('skills.schema.json');
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
