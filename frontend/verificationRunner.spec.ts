import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pluginRegistry as registry } from '@core/plugins/core/PluginRegistry';
import { listVerificationRunners, unregisterVerificationRunners } from '@core/plugins/core/verificationRunners';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import { useProjectStore } from '@core/store/useProjectStore';
import { registerRpgVerificationRunners } from './verificationRunner';
import { getProjectEventService } from '@core/services/EventFileService';
import type { VerificationRunnerRequest } from '@core/plugins/core/verificationRunners';
const pluginId = 'official-rpg';
const templateId = 'standard';
const projectPath = '/game';
const runners = () => listVerificationRunners(templateId, 'unit');

beforeEach(() => {
  setActivePinia(createPinia());
  Object.assign(useProjectStore().project, { projectPath, templateId });
  registerRpgVerificationRunners();
});

afterEach(() => {
  registry.unregister(pluginId);
  unregisterVerificationRunners(pluginId);
  vi.restoreAllMocks();
});

function run(signal?: AbortSignal, args?: Record<string, unknown>, onCleanup: VerificationRunnerRequest['onCleanup'] = vi.fn()) {
  const runner = runners()[0];
  if (!runner) throw new Error('Verification runner was not registered');
  return runner.run({ project: useProjectStore().project, projectPath, timeoutMs: 1000, signal, args, onCleanup });
}

it('discovers the unit runner and removes it on plugin cleanup', async () => {
  expect(runners()).toMatchObject([{ pluginId, templateId, kind: 'unit' }]);
  expect(await registry.register({ id: pluginId, name: 'Rpg', version: '1.0.0', author: 'Medot',
    category: 'built-in', executionOnly: true }, new Map(), new Map())).toBe(true);
  expect(registry.unregister(pluginId)).toBe(true);
  expect(runners()).toEqual([]);
  registerRpgVerificationRunners();
  unregisterVerificationRunners(pluginId);
  expect(runners()).toEqual([]);
});

it('rejects a canceled request before reading project data', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(run(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
});

function setProject() {
  useDatabaseStore().database = { variables: { '1': { id: 1, name: 'quest', value: 'ready' } } };
  useProjectStore().project.maps = { town: { width: 1, height: 1, tileSize: 32, layers: [], events: {
    resident: { x: 0, y: 0, triggerType: 'Action', eventId: 'npc' }
  } } };
  const service = getProjectEventService(projectPath, templateId);
  vi.spyOn(service, 'listEvents').mockResolvedValue(['npc']);
  return vi.spyOn(service, 'loadEventData');
}

function eventDocument(variableName: string, target: string): NonNullable<Awaited<ReturnType<ReturnType<typeof getProjectEventService>['loadEventData']>>> {
  const timestamp = '2026-01-01T00:00:00Z';
  return { metadata: { id: 'npc', name: 'NPC', version: 2, createdAt: timestamp, updatedAt: timestamp }, logic: {
    nodes: [{ id: 'if', position: { x: 0, y: 0 }, data: { type: 'if', params: { conditionName: 'check_variable', args: { variableName } } } }],
    edges: [{ id: 'next', source: 'if', target }]
  } };
}

it('passes valid tables, placements and graphs without changing project data', async () => {
  const load = setProject();
  load.mockResolvedValue(eventDocument('quest', 'if'));
  const project = useProjectStore().project;
  const before = JSON.stringify([project, useDatabaseStore().database]);
  const outcome = await run();
  expect(outcome).toMatchObject({ status: 'passed', evidence: { channel: 'unit', targetRef: 'standard:project', passed: true } });
  expect(outcome.evidence.assertions.map(assertion => assertion.passed)).toEqual([true, true, true]);
  expect(JSON.stringify([project, useDatabaseStore().database])).toBe(before);
});

it('reports malformed variables, missing placements and invalid graph references', async () => {
  const load = setProject();
  useDatabaseStore().database.variables = { '1': { id: 1, name: '' } };
  useProjectStore().project.maps.town.events.missing = { x: 0, y: 0, triggerType: 'Action', eventId: 'missing' };
  load.mockImplementation(async (id) => id === 'npc' ? eventDocument('unknown', 'gone') : null);
  const outcome = await run();
  expect(outcome.status).toBe('failed');
  expect(outcome.evidence.assertions).toEqual([
    expect.objectContaining({ id: 'database', passed: false, detail: expect.stringContaining('variables.1') }),
    expect.objectContaining({ id: 'placements', passed: false, detail: expect.stringContaining('missing or invalid event document') }),
    expect.objectContaining({ id: 'event-graphs', passed: false, detail: expect.stringMatching(/unknown condition variable.*dangling event edge/) })
  ]);
});

it('stops after cleanup while an event read is in flight', async () => {
  const load = setProject();
  let resolve: (value: null) => void = () => { throw new Error('Read did not start'); };
  load.mockImplementation(() => new Promise<null>(r => { resolve = r; }));
  const onCleanup = vi.fn<VerificationRunnerRequest['onCleanup']>();
  const outcome = run(undefined, undefined, onCleanup);
  await Promise.resolve();
  expect(load).toHaveBeenCalledOnce();
  const cleanup = onCleanup.mock.calls[0]?.[0];
  if (!cleanup) throw new Error('Missing cleanup');
  await cleanup();
  resolve(null);
  await expect(outcome).rejects.toMatchObject({ name: 'AbortError' });
});
