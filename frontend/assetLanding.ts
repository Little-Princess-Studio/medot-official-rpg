import { exists, readDir } from '@tauri-apps/plugin-fs';
import { commitLandingFiles, sha256Hex } from '@core/assetLanding/commit';
import { resolveMaterialRoot } from '@core/services/materialPaths';
import { useProjectStore } from '@core/store/useProjectStore';
import { joinPaths, normalizePath } from '@core/utils/path';
import { parseMaterialAtlas } from '@core/lib/materialAtlas';
import type {
  AssetLandingConflict,
  AssetLandingPlan,
  AssetLandingPrepareRequest,
  AssetLandingProvider,
  AssetLandingWrite
} from '@core/plugins/types';

const CONTRIBUTION_ID = 'rpg-asset-landing';
const TARGETS = [{
  id: 'characters',
  label: 'Characters',
  acceptedMimeTypes: ['image/png', 'image/jpeg', 'image/webp']
}, {
  id: 'materials',
  label: 'Materials',
  acceptedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/json']
}, {
  id: 'tilesets',
  label: 'Tilesets',
  acceptedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'application/json']
}] as const;

export class RpgLandingInputError extends Error {
  constructor(readonly field: string) {
    super(`Invalid asset landing ${field}.`);
    this.name = 'RpgLandingInputError';
  }
}

async function prepareLanding({ context, targetId, assets }: AssetLandingPrepareRequest): Promise<AssetLandingPlan> {
  const target = TARGETS.find((entry) => entry.id === targetId);
  if (target === undefined) throw new RpgLandingInputError('target');
  const project = useProjectStore().project;
  const directory = targetId === 'materials' ? resolveMaterialRoot({
    projectPath: context.projectPath,
    assetConfig: normalizePath(project.projectPath) === normalizePath(context.projectPath) ? project.assetConfig : undefined
  }) : normalizePath(joinPaths(context.projectPath, ...(targetId === 'characters' ? ['assets', 'characters'] : ['tilesets'])));
  const entries = await exists(directory) ? await readDir(directory) : [];
  const conflicts: AssetLandingConflict[] = [];
  const writes: AssetLandingWrite[] = [];
  const names = new Set<string>();
  // An atlas descriptor is valid only as part of the image batch it describes.
  for (const asset of assets.filter(asset => targetId === 'materials' && asset.mimeType === 'application/json')) {
    if (!/(?:^|\/)atlas\.json$|\.atlas\.json$/i.test(asset.fileName)) throw new RpgLandingInputError('atlas descriptor name');
    const atlas = parseMaterialAtlas(JSON.parse(new TextDecoder().decode(asset.bytes)));
    if (!assets.some(image => image.fileName === atlas.image && image.mimeType.startsWith('image/'))) {
      throw new RpgLandingInputError('atlas image batch');
    }
  }
  for (const asset of assets) {
    // Artifact names cross the plugin boundary; they must remain single files.
    if (!asset.fileName || /[\\/:*?"<>|]/.test(asset.fileName)
      || [...asset.fileName].some((character) => character.charCodeAt(0) < 32)
      || asset.fileName.startsWith('.') || /[. ]$/.test(asset.fileName)) {
      throw new RpgLandingInputError('file name');
    }
    const folded = asset.fileName.toLowerCase();
    if (names.has(folded)) throw new RpgLandingInputError('duplicate file name');
    names.add(folded);
    if (!target.acceptedMimeTypes.some((mime) => mime === asset.mimeType)) {
      conflicts.push({
        id: `mime:${asset.id}`, kind: 'unsupportedMimeType', severity: 'block',
        assetId: asset.id, mimeType: asset.mimeType, acceptedMimeTypes: target.acceptedMimeTypes,
        message: `Unsupported material type: ${asset.mimeType}`
      });
      continue;
    }
    const destinationPath = normalizePath(joinPaths(directory, asset.fileName));
    const collision = entries.find((entry) => entry.name.toLowerCase() === folded);
    if (collision && (collision.name !== asset.fileName || !collision.isFile)) {
      conflicts.push({
        id: `collision:${asset.id}`, kind: 'projectCaseCollision', severity: 'block', assetId: asset.id,
        destinationPath, existingPath: normalizePath(joinPaths(directory, collision.name)),
        message: `Material name conflicts with ${collision.name}. Rename the output before exporting.`
      });
      continue;
    }
    const hash = collision ? await sha256Hex(destinationPath) : undefined;
    if (hash !== undefined) conflicts.push({
      id: `overwrite:${asset.id}:${hash}`, kind: 'projectOverwrite', severity: 'confirm',
      assetId: asset.id, destinationPath, existingPath: destinationPath,
      message: `Replace existing material ${asset.fileName}?`
    });
    writes.push({
      assetId: asset.id, destinationPath, displayPath: asset.fileName, contents: asset.bytes,
      preconditions: [
        hash === undefined
          ? { kind: 'pathMissing', path: destinationPath }
          : { kind: 'pathHashEquals', path: destinationPath, sha256: hash },
        { kind: 'caseFoldNameAvailable', directory, fileName: asset.fileName,
          ...(hash === undefined ? {} : { allowPath: destinationPath }) }
      ]
    });
  }
  return { contributionId: CONTRIBUTION_ID, targetId, writes, conflicts,
    commitBlocked: conflicts.some((conflict) => conflict.severity === 'block') };
}

export const rpgAssetLandingProvider: AssetLandingProvider = {
  contributionId: CONTRIBUTION_ID,
  async listTargets() { return TARGETS; },
  prepareLanding,
  commitLanding(request) {
    return commitLandingFiles(request, (context, targetId, assets) => prepareLanding({ context, targetId, assets }));
  }
};
