// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseOfflineReaderInput, parseOfflineReaderOutput } from '../../../src/workspace/offlineReaderContract';
import { read } from './persisted';

type Input = Parameters<typeof read>[0];
const file = (relativePath: string, value: unknown): Input['files'][number] => {
  const content = JSON.stringify(value);
  return { relativePath, content, sha256: createHash('sha256').update(content).digest('hex') };
};
const project = { workspaceId: '00000000-0000-4000-8000-000000000001', projectInstanceId: '00000000-0000-4000-8000-000000000002' };
const input = (kind: string, ...files: Input['files']) => parseOfflineReaderInput({ readerContractMajor: 1,
  project, providerId: 'official-rpg', kind, dataFormatVersion: 'medot-json.v1', files });
async function readValidated(request: Input) {
  const parsed = parseOfflineReaderInput(request);
  return parseOfflineReaderOutput(await read(parsed), parsed);
}

const town = { width: 2, height: 1, tileSize: 32, name: 'South Gate', layers: [{ name: 'ground', data: [[1, 0]] }],
  events: { 'gate-event': { eventId: 'gate-event', triggerType: 'Action', x: 1, y: 0 } } };
const event = file('data/events/gate-event.event.json', {
  metadata: { id: 'gate-event', name: 'Speak to the guard', createdAt: '2025-01-02T00:00:00Z', updatedAt: '2025-01-02T00:00:00Z', version: 1 },
  logic: { nodes: [{ id: 'msg-1', type: 'message-box', position: { x: 0, y: 0 },
    data: { type: 'message-box', params: { message: 'Halt, traveler!', buttonText: 'Continue' } } }], edges: [] }
});

describe('Standard saved projections', () => {
  it('uses the editor map ID and event document ID instead of the display names', async () => {
    const map = file('data/chapter-1/town.map.json', town);
    const orphan = file('data/orphan.map.json', town);
    const manifest = file('editor_project.json', { templateId: 'standard', maps: {}, persistedMapIds: ['chapter-1/town'] });
    const result = await readValidated({ ...input('map', map, orphan, manifest), dataFormatVersion: 'medot.standard-json.v1' });
    expect(result.summaries).toMatchObject([{ locator: { objectKey: 'chapter-1/town' }, title: 'South Gate', summary: '2 × 1' }]);
    expect(result.dependencies).toEqual([map, orphan, manifest].map(({ relativePath, sha256 }) => ({ relativePath, sha256 })));
    const indexed = await readValidated(input('event', event, file('data/events/gate-event.event.serialized.json', { instructions: [] })));
    expect(indexed.summaries).toMatchObject([{ locator: { objectKey: 'gate-event' }, title: 'Speak to the guard' }]);
  });

  it('reads authored text and respects a saved deletion index', async () => {
    const result = await readValidated(input('text', event));
    expect(result.summaries).toMatchObject(['message', 'buttonText'].map((field, index) => ({
      locator: { objectKey: JSON.stringify(['gate-event', 'msg-1', field]) }, summary: ['Halt, traveler!', 'Continue'][index]
    })));
    const deleted = await readValidated(input('text', event, file('.medot/events-deleted.json', ['gate-event'])));
    expect(deleted).toMatchObject({ summaries: [], dependencies: [{ relativePath: '.medot/events-deleted.json' }, { relativePath: event.relativePath }] });
  });

  it('reads schema-keyed variable rows and rejects malformed persisted data', async () => {
    const result = await readValidated(input('database', file('data/database/variables.json', { '4': { id: 4, name: 'GateUnlocked', value: 'yes' } })));
    expect(result.summaries).toMatchObject([{ locator: { objectKey: '["variables","4"]' }, title: 'GateUnlocked' }]);
    await expect(read(input('database', file('data/database/variables.json', [])))).rejects.toMatchObject({ code: 'invalidProjection' });
  });
});
