import type { VerificationAssertion } from '@core/agent/orchestration/verificationEvidence';
import { registerVerificationRunner } from '@core/plugins/core/verificationRunners';
import { getProjectEventService } from '@core/services/EventFileService';
import { useDatabaseStore } from '@core/store/useDatabaseStore';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isName = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function checkGraph(graph: unknown, documentId: string, names: ReadonlySet<string>, errors: string[]): void {
  const pending = [graph];
  while (pending.length) {
    const flow = pending.pop();
    if (!isRecord(flow) || !Array.isArray(flow.nodes) || !Array.isArray(flow.edges)) {
      errors.push(`${documentId}: expected nodes and edges`);
      continue;
    }
    const nodeIds = new Set<string>();
    for (const node of flow.nodes as unknown[]) {
      if (!isRecord(node) || !isName(node.id) || nodeIds.has(node.id)) {
        errors.push(`${documentId}: malformed node or duplicate node id`);
        continue;
      }
      nodeIds.add(node.id);
      if (!isRecord(node.data) || !isName(node.data.type) || !isRecord(node.data.params)) {
        errors.push(`${documentId}: malformed data on node ${node.id}`);
      } else if (node.data.params.conditionName === 'check_variable') {
        const args = node.data.params.args;
        if (!isRecord(args) || typeof args.variableName !== 'string' || !names.has(args.variableName)) {
          errors.push(`${documentId}: unknown condition variable on ${node.id}`);
        }
      }
      if (node.children !== undefined) pending.push(node.children);
    }
    const edgeIds = new Set<string>();
    for (const edge of flow.edges as unknown[]) {
      if (!isRecord(edge) || !isName(edge.id) || edgeIds.has(edge.id)) {
        errors.push(`${documentId}: malformed edge or duplicate edge id`);
        continue;
      }
      edgeIds.add(edge.id);
      if (typeof edge.source !== 'string' || typeof edge.target !== 'string'
        || !nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
        errors.push(`${documentId}: dangling event edge ${edge.id}`);
      }
    }
  }
}

export function registerRpgVerificationRunners(): void {
  registerVerificationRunner({
    id: 'official-rpg.unit.integrity',
    kind: 'unit',
    pluginId: 'official-rpg',
    templateId: 'standard',
    label: 'RPG project integrity',
    description: 'Check the RPG database, map event references, and event graphs without running the game.',
    async run({ project, projectPath, target, signal, onCleanup }) {
      signal?.throwIfAborted();
      // Tauri file reads cannot be interrupted. Stop processing their results after cleanup or abort.
      const lifetime = new AbortController();
      onCleanup(() => lifetime.abort());
      const checkCurrent = (): void => {
        signal?.throwIfAborted();
        lifetime.signal.throwIfAborted();
      };
      const database = useDatabaseStore().database;
      const databaseErrors: string[] = [];
      const names = new Set<string>();
      if (!Object.prototype.hasOwnProperty.call(database, 'variables')) databaseErrors.push('Missing variables table');
      for (const [table, rows] of Object.entries(database)) {
        if (!isRecord(rows)) {
          databaseErrors.push(`${table}: expected a table of rows`);
          continue;
        }
        for (const [id, row] of Object.entries(rows)) {
          if (!isName(id) || !isRecord(row)) {
            databaseErrors.push(`${table}.${id}: malformed row`);
          } else if (table === 'variables') {
            if (typeof row.id !== 'number' || !Number.isSafeInteger(row.id) || String(row.id) !== id
              || !isName(row.name) || names.has(row.name) || (row.value !== undefined && typeof row.value !== 'string')) {
              databaseErrors.push(`variables.${id}: invalid id, name, or value`);
            }
            if (isName(row.name)) names.add(row.name);
          }
        }
      }
      const documents = getProjectEventService(projectPath, project.templateId);
      const placementErrors: string[] = [];
      const graphErrors: string[] = [];
      const placements = new Map<string, string[]>();
      for (const [mapId, map] of Object.entries(project.maps)) {
        for (const [id, event] of Object.entries(map.events)) {
          if (!isRecord(event) || !isName(event.eventId)) {
            placementErrors.push(`${mapId}/${id}: missing event document id`);
            continue;
          }
          const refs = placements.get(event.eventId) ?? [];
          refs.push(`${mapId}/${id}`);
          placements.set(event.eventId, refs);
        }
      }
      const documentIds = new Set(placements.keys());
      try {
        for (const id of await documents.listEvents()) documentIds.add(id);
      } catch (error) {
        graphErrors.push(`Could not list event documents: ${String(error)}`);
      }
      for (const id of [...documentIds].sort()) {
        checkCurrent();
        let document: unknown;
        try {
          document = await documents.loadEventData(id);
        } catch (error) {
          graphErrors.push(`${id}: could not read event document: ${String(error)}`);
        }
        checkCurrent();
        if (!isRecord(document) || !isRecord(document.logic)) {
          const refs = placements.get(id);
          if (refs) placementErrors.push(`${refs.join(', ')}: missing or invalid event document ${id}`);
          else graphErrors.push(`${id}: missing or invalid event document`);
        } else {
          checkGraph(document.logic, id, names, graphErrors);
        }
      }
      checkCurrent();
      const assertions: VerificationAssertion[] = [
        assertGroup('database', 'Database tables and variable rows', databaseErrors),
        assertGroup('placements', 'Map placements reference event documents', placementErrors),
        assertGroup('event-graphs', 'Event graphs and condition variables', graphErrors)
      ];
      const passed = assertions.every((assertion) => assertion.passed);
      return {
        status: passed ? 'passed' : 'failed',
        summary: passed ? 'RPG project integrity checks passed.' : 'RPG project integrity checks failed.',
        evidence: { channel: 'unit', targetRef: target ?? 'standard:project', passed, assertions,
          limitations: ['Checks editor data only; the engine and event behavior are not executed.'] }
      };
    }
  });
}

function assertGroup(id: string, label: string, errors: string[]): VerificationAssertion {
  return { id, label, passed: errors.length === 0, ...(errors.length ? { detail: errors.join('; ').slice(0, 2048) } : {}) };
}
