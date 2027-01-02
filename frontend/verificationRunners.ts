import { exists } from '@tauri-apps/plugin-fs';
import { registerVerificationRunner, type VerificationRunnerOutcome } from '@core/plugins/core/verificationRunners';
import type { VerificationAssertion } from '@core/agent/orchestration/verificationEvidence';
import { getProjectEventService } from '@core/services/EventFileService';
import { launchOwnedProjectTarget, listProjectRunTargets } from '@core/services/projectRun';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import { joinPaths } from '@core/utils/path';
import { InstructionBuilder } from './serialization/InstructionBuilder';

export function registerRpgVerificationRunners(): void {
  registerVerificationRunner({
    id: 'official-rpg.unit.event-instructions',
    label: 'Official RPG Event Graph & Instruction Compiler Check',
    kind: 'unit',
    templateId: 'standard',
    pluginId: 'official-rpg',
    description: 'Validates RPG event graph integrity, variable condition references, and deterministic Godot instruction serialization without mutating the project.',
    async run(request): Promise<VerificationRunnerOutcome> {
      const service = getProjectEventService(request.projectPath, 'standard');
      const targetIds: string[] = [];
      if (request.target) {
        targetIds.push(request.target);
      } else {
        for (const map of Object.values(request.project.maps)) {
          for (const ev of Object.values(map.events ?? {})) {
            if (ev.eventId) targetIds.push(ev.eventId);
          }
        }
      }
      if (!targetIds.length) {
        return {
          status: 'passed',
          summary: 'No RPG events found to verify.',
          evidence: {
            channel: 'unit',
            targetRef: `rpg:project:${request.projectPath}`,
            passed: true,
            assertions: [{ label: 'event graph scan completed', passed: true, actual: '0 events' }],
            limitations: ['Project contains no map events.']
          }
        };
      }
      const variables = useDatabaseStore().database.variables ?? {};
      const knownVarNames = new Set(
        Object.values(variables)
          .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object' && typeof row.name === 'string'))
          .map((row) => String(row.name))
      );
      const assertions: VerificationAssertion[] = [];
      for (const id of targetIds) {
        request.signal?.throwIfAborted();
        const doc = await service.loadEventData(id);
        if (!doc) {
          assertions.push({ label: `load event ${id}`, passed: false, actual: 'missing' });
          continue;
        }
        const nodeIds = new Set(doc.logic.nodes.map((n) => n.id));
        const dangling = doc.logic.edges.filter((e) => !nodeIds.has(e.source) || !nodeIds.has(e.target));
        assertions.push({
          label: `${id}: no dangling edges`,
          passed: dangling.length === 0,
          expected: '0',
          actual: String(dangling.length)
        });
        const missingVars: string[] = [];
        for (const node of doc.logic.nodes) {
          if (node.data?.params.conditionName !== 'check_variable') continue;
          const condArgs = node.data.params.args as Record<string, unknown> | undefined;
          const varName = typeof condArgs?.variableName === 'string' ? condArgs.variableName : '';
          if (!varName || !knownVarNames.has(varName)) missingVars.push(varName || node.id);
        }
        assertions.push({
          label: `${id}: variable references exist`,
          passed: missingVars.length === 0,
          expected: 'all known',
          actual: missingVars.length ? missingVars.join(', ') : 'all known'
        });
        try {
          const instructions = new InstructionBuilder().build(doc.logic);
          assertions.push({
            label: `${id}: instruction serialization succeeds`,
            passed: Array.isArray(instructions),
            actual: `${instructions.length} instructions`
          });
        } catch (err) {
          assertions.push({
            label: `${id}: instruction serialization succeeds`,
            passed: false,
            detail: err instanceof Error ? err.message : String(err)
          });
        }
      }
      const passed = assertions.every((a) => a.passed);
      return {
        status: passed ? 'passed' : 'failed',
        summary: `Verified ${targetIds.length} RPG event(s): ${assertions.filter((a) => a.passed).length}/${assertions.length} assertions passed.`,
        evidence: {
          channel: 'unit',
          targetRef: request.target ? `rpg:event:${request.target}` : `rpg:project:${request.projectPath}`,
          passed,
          assertions,
          limitations: ['Static event graph and instruction serialization check; does not execute Godot runtime scenes.']
        }
      };
    }
  });

  registerVerificationRunner({
    id: 'official-rpg.e2e.godot-owned-launch',
    label: 'Official RPG Godot E2E Smoke Launch',
    kind: 'e2e',
    templateId: 'standard',
    pluginId: 'official-rpg',
    description: 'Launches the saved Official RPG Godot target in read-only mode via owned process supervision with mandatory process-tree cleanup.',
    async run(request): Promise<VerificationRunnerOutcome> {
      const manifestPresent = await exists(joinPaths(request.projectPath, 'editor_project.json'));
      if (!manifestPresent) {
        return {
          status: 'unavailable',
          reason: 'savedProjectRequired',
          summary: 'Official RPG E2E launch requires an already-saved project on disk.',
          evidence: {
            channel: 'e2e',
            targetRef: `rpg:project:${request.projectPath}`,
            passed: false,
            assertions: [{ label: 'saved project manifest exists', passed: false }],
            limitations: ['Save the project before running E2E verification.']
          }
        };
      }
      const targets = await listProjectRunTargets(request.project);
      const selected = request.target
        ? targets.find((t) => t.id === request.target)
        : targets.find((t) => !t.unavailableReason && t.executable);
      if (!selected || selected.unavailableReason || !selected.executable) {
        return {
          status: 'unavailable',
          reason: selected?.unavailableReason ?? 'noExecutableRunTarget',
          summary: 'No configured Official RPG Godot runtime target is available for E2E launch.',
          evidence: {
            channel: 'e2e',
            targetRef: `rpg:target:${request.target ?? 'default'}`,
            passed: false,
            assertions: [{ label: 'configured Godot runtime target available', passed: false }],
            limitations: ['Configure the Godot executable before running E2E launch.']
          }
        };
      }
      const spawn = await launchOwnedProjectTarget({
        project: request.project,
        target: selected,
        readOnly: true,
        save: async () => true,
        beforeSpawn: () => {
          request.signal?.throwIfAborted();
        }
      });
      if (!spawn) {
        return {
          status: 'failed',
          reason: 'launchReturnedNull',
          summary: `Failed to launch Official RPG target '${selected.id}'.`,
          evidence: {
            channel: 'e2e',
            targetRef: `rpg:target:${selected.id}`,
            passed: false,
            assertions: [{ label: `spawn owned target ${selected.id}`, passed: false }]
          }
        };
      }
      request.onCleanup(async () => {
        await spawn.owner?.stop();
      });
      const state = spawn.owner ? await spawn.owner.inspect() : { status: 'running' as const, terminal: false as const };
      const passed = state.status === 'running' || (state.status === 'exited' && state.exitCode === 0);
      return {
        status: passed ? 'passed' : 'failed',
        summary: `Official RPG target '${selected.id}' spawned (pid=${spawn.pid}, state=${state.status}) and scheduled for owned teardown.`,
        evidence: {
          channel: 'e2e',
          targetRef: `rpg:target:${selected.id}`,
          passed,
          assertions: [
            { label: `spawn owned target ${selected.id}`, passed: true, actual: `pid=${spawn.pid}` },
            { label: 'process healthy at inspection', passed, actual: state.status }
          ],
          limitations: ['Process launch verifies startup health only; interactive scene assertions require GUT/GdUnit or Computer Use.']
        },
        details: { targetId: selected.id, pid: spawn.pid, state }
      };
    }
  });
}
