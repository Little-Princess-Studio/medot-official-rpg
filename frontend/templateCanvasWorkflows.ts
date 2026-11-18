/**
 * Runtime factory for the Standard template's canvas workflow entries.
 *
 * The manifest only names this export; the editor resolves it and passes the
 * contribution's registered kind. Insertion stays in the core canvas runtime,
 * so the Standard template gains the same walking pipeline without depending
 * on RMVA or on any specific model plugin.
 */

import type { TemplateCanvasWorkflowFactory } from '@core/plugins/types';

type WalkingWorkflowKind = 'subgraph' | 'preset';

function isWalkingWorkflowKind(kind: string): kind is WalkingWorkflowKind {
  return kind === 'subgraph' || kind === 'preset';
}

export const insertStandardWalkingWorkflow: TemplateCanvasWorkflowFactory = ({ kind, placement, position, scope }) => {
  if (!isWalkingWorkflowKind(kind)) return { status: 'refused' };
  if (scope === undefined) return { status: 'refused', reason: 'missing_graph' };
  return scope.insertUnconnectedWalking(placement === undefined ? kind : placement === 'subgraph' ? 'subgraph' : 'preset', position);
};
