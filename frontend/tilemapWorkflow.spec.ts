import { beforeEach, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAssetCanvasStore } from '@core/store/useAssetCanvasStore';
import { registerGenerationTestPlugins } from '../../../tests/generationPlugins';
import { insertStandardTilemapWorkflow } from './tilemapWorkflow';
import { buildCanvasSaveFiles, parseCanvasGraph } from '../../../src/assetLanding/canvasPersistence';
import { resolveEffectiveGeneration } from '../../../src/assetSubgraph/resolution';

beforeEach(async () => {
  setActivePinia(createPinia());
  await registerGenerationTestPlugins();
});

it('preserves reviewed reference branches and editable reusable terrain through save/open', async () => {
  const store = useAssetCanvasStore();
  const result = await insertStandardTilemapWorkflow({ kind: 'tilemap', position: { x: 40, y: 80 }, scope: store.scope([]) });
  expect(result.status).toBe('inserted');
  const generations = store.nodes.filter((node) => node.kind === 'generation');
  expect(generations).toHaveLength(5);
  expect(store.nodes.filter((node) => node.transform?.kind === 'repeatTerrain')).toHaveLength(2);
  const scene = generations[0];
  const ground = generations[1];
  if (scene === undefined || ground === undefined) throw new Error('Missing scene or ground');
  expect(generations.every((node) => node.generationReview?.manual)).toBe(true);
  const reference = store.edges.find((edge) => edge.target === ground.id && edge.targetPortId === 'input');
  const objects = store.nodes.filter((node) => node.transform?.kind === 'objectShadow');
  expect(objects).toHaveLength(2);
  expect(reference?.source).toBe(scene.id);
  expect(resolveEffectiveGeneration({ graph: [], nodeId: ground.id }, store.document)).toMatchObject({ status: 'resolved', reference: { kind: 'invalid' } });
  const prompt = store.edges.find((edge) => edge.target === scene.id && edge.targetPortId === 'prompt');
  if (prompt === undefined) throw new Error('Missing prompt');
  store.setSourceText(prompt.source, 'Snow and stone paths');
  expect(resolveEffectiveGeneration({ graph: [], nodeId: scene.id }, store.document)).toMatchObject({ recipe: { prompt: 'Snow and stone paths' } });
  const object = objects[0];
  if (object === undefined) throw new Error('Missing object');
  store.setTransformParams(object.id, { offsetX: 21, opacity: 42 });
  const files = buildCanvasSaveFiles('/map-fixture', store.snapshot());
  const json = files.find((file) => typeof file.contents === 'string')?.contents;
  if (typeof json !== 'string') throw new Error('Missing saved graph');
  const restored = await parseCanvasGraph('/map-fixture', json, async (path) => {
    const file = files.find((file) => file.path === path);
    return file === undefined || typeof file.contents === 'string' ? undefined : new Uint8Array(file.contents);
  });
  expect(restored?.missingFiles).toEqual([]);
  if (restored === undefined) throw new Error('Missing restored graph');
  store.hydrate(restored);
  expect(store.edges.filter(edge => edge.targetPortId === 'grass' || edge.targetPortId === 'dirt').map(edge => edge.artifactSlotKeys)).toEqual([['tile'], ['tile']]);
  expect(store.getNode(object.id)?.transform).toMatchObject({ offsetX: 21, opacity: 42 });
  expect(store.getNode(scene.id)?.generationReview).toEqual({ required: true });
  expect(resolveEffectiveGeneration({ graph: [], nodeId: scene.id }, store.document)).toMatchObject({ recipe: { prompt: 'Snow and stone paths' } });
});
