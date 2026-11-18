// @vitest-environment node
import { mkdtemp, mkdir, writeFile, rm, readdir, readFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectStore } from '@core/store/useProjectStore';
import { rpgAssetLandingProvider } from './assetLanding';
import { LandingRejectedError } from '@core/assetLanding/commit';

const ipc = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: ipc.invoke }));
vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: async (path: string) => {
    try { await access(path); return true; }
    catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return false;
      throw error;
    }
  },
  readFile: async (path: string) => new Uint8Array(await readFile(path)),
  readDir: async (path: string) => (await readdir(path, { withFileTypes: true })).map((entry) => ({
    name: entry.name, isFile: entry.isFile(), isDirectory: entry.isDirectory(), isSymlink: entry.isSymbolicLink()
  }))
}));

describe('RPG material landing', () => {
  let projectPath: string;
  const asset = { id: 'slice', fileName: '切片 1.png', mimeType: 'image/png', bytes: new Uint8Array([1, 2, 3]) };
  const request = () => ({ context: { projectPath, templateId: 'standard' }, targetId: 'materials', assets: [asset] });

  beforeEach(async () => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    projectPath = await mkdtemp(join(tmpdir(), 'medot-rpg-landing-'));
    useProjectStore().project.projectPath = projectPath;
    useProjectStore().project.assetConfig.dataDir = join(projectPath, '资源');
    ipc.invoke.mockResolvedValue(undefined);
  });
  afterEach(async () => { await rm(projectPath, { recursive: true, force: true }); });

  it('plans every slice in the configured material library with missing-file preconditions', async () => {
    const plan = await rpgAssetLandingProvider.prepareLanding(request());
    expect(plan.commitBlocked).toBe(false);
    expect(plan.writes).toEqual([expect.objectContaining({
      destinationPath: join(projectPath, '资源/materials/切片 1.png'), contents: asset.bytes,
      preconditions: expect.arrayContaining([{ kind: 'pathMissing', path: join(projectPath, '资源/materials/切片 1.png') }])
    })]);
  });

  it('keeps character and tilemap targets alongside atlas-aware materials', async () => {
    expect((await rpgAssetLandingProvider.listTargets(request().context)).map((target) => target.id)).toEqual(['characters', 'materials', 'tilesets']);
    const character = await rpgAssetLandingProvider.prepareLanding({ ...request(), targetId: 'characters' });
    expect(character.writes[0]?.destinationPath).toBe(join(projectPath, 'assets/characters/切片 1.png'));
    const metadata = { id: 'map', fileName: 'map.json', mimeType: 'application/json', bytes: new TextEncoder().encode('{}') };
    const tiles = await rpgAssetLandingProvider.prepareLanding({ ...request(), targetId: 'tilesets', assets: [asset, metadata] });
    expect(tiles.commitBlocked).toBe(false);
    expect(tiles.writes.map((write) => write.destinationPath)).toEqual([join(projectPath, 'tilesets/切片 1.png'), join(projectPath, 'tilesets/map.json')]);
    const rejected = await rpgAssetLandingProvider.prepareLanding({ ...request(), targetId: 'characters', assets: [metadata] });
    expect(rejected.commitBlocked).toBe(true);
  });

  it('requires renewed confirmation if an existing material changes after preview', async () => {
    const directory = join(projectPath, '资源/materials');
    await mkdir(directory, { recursive: true });
    const path = join(directory, asset.fileName);
    await writeFile(path, 'old');
    const plan = await rpgAssetLandingProvider.prepareLanding(request());
    expect(plan.conflicts).toEqual([expect.objectContaining({ kind: 'projectOverwrite', severity: 'confirm' })]);
    await writeFile(path, 'changed');

    await expect(rpgAssetLandingProvider.commitLanding({ ...request(), acknowledgedConflictIds: plan.conflicts.map((item) => item.id) }))
      .rejects.toBeInstanceOf(LandingRejectedError);
    expect(ipc.invoke).not.toHaveBeenCalled();
    expect(await readFile(path, 'utf8')).toBe('changed');
  });

  it('blocks case collisions rather than creating platform-dependent duplicates', async () => {
    const directory = join(projectPath, '资源/materials');
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'HERO.png'), 'keep');
    const plan = await rpgAssetLandingProvider.prepareLanding({ ...request(), assets: [{ ...asset, fileName: 'hero.png' }] });
    expect(plan.commitBlocked).toBe(true);
    expect(plan.conflicts[0]).toMatchObject({ kind: 'projectCaseCollision' });
  });

  it.each(['../escape.png', 'nested/slice.png', '.hidden.png'])('rejects unsafe output name %s', async (fileName) => {
    await expect(rpgAssetLandingProvider.prepareLanding({ ...request(), assets: [{ ...asset, fileName }] }))
      .rejects.toThrow('file name');
  });

  it('does not report success when the transactional writer rejects the batch', async () => {
    ipc.invoke.mockRejectedValue(new Error('disk full'));
    await expect(rpgAssetLandingProvider.commitLanding({ ...request(), acknowledgedConflictIds: [] })).rejects.toThrow('disk full');
  });

  it('plans the atlas image and region descriptor together in the material library', async () => {
    const metadata = { id: 'metadata', fileName: 'UI.atlas.json', mimeType: 'application/json',
      bytes: new TextEncoder().encode(JSON.stringify({ version: 1, image: asset.fileName,
        regions: [{ id: 'button', name: 'Button', rect: { x: 0, y: 0, w: 16, h: 16 } }] })) };
    const plan = await rpgAssetLandingProvider.prepareLanding({ ...request(), assets: [asset, metadata] });
    expect(plan.commitBlocked).toBe(false);
    expect(plan.writes.map(write => write.displayPath)).toEqual([asset.fileName, 'UI.atlas.json']);
    await expect(rpgAssetLandingProvider.prepareLanding({ ...request(), assets: [metadata] })).rejects.toThrow('atlas image batch');
  });
});
