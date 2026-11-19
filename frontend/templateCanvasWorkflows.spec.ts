import { describe, expect, it, vi } from 'vitest';
import { insertStandardWalkingWorkflow } from './templateCanvasWorkflows';
import type { CanvasGraphRuntime } from '@core/assetSubgraph/contracts';

function scopeWith(result: { status: 'inserted'; nodeId: string }) {
  const insertUnconnectedWalking = vi.fn(async () => result);
  return {
    scope: { insertUnconnectedWalking } as unknown as CanvasGraphRuntime,
    insertUnconnectedWalking
  };
}

describe('Standard walking workflow factory', () => {
  it.each(['subgraph', 'preset'] as const)('inserts the %s walking workflow at the activation point', async (kind) => {
    const { scope, insertUnconnectedWalking } = scopeWith({ status: 'inserted', nodeId: `${kind}-node` });
    const position = { x: 160, y: 100 };

    const result = await insertStandardWalkingWorkflow({ kind, position, scope });

    expect(insertUnconnectedWalking).toHaveBeenCalledWith(kind, position);
    expect(result).toEqual({ status: 'inserted', nodeId: `${kind}-node` });
  });

  it('refuses a missing graph instead of throwing', async () => {
    const result = await insertStandardWalkingWorkflow({
      kind: 'subgraph',
      position: { x: 0, y: 0 },
      scope: undefined
    });

    expect(result).toEqual({ status: 'refused', reason: 'missing_graph' });
  });

  it('refuses an unregistered kind without touching the canvas', async () => {
    const { scope, insertUnconnectedWalking } = scopeWith({ status: 'inserted', nodeId: 'n' });

    const result = await insertStandardWalkingWorkflow({ kind: 'not-walking', position: { x: 0, y: 0 }, scope });

    expect(result).toEqual({ status: 'refused' });
    expect(insertUnconnectedWalking).not.toHaveBeenCalled();
  });
});
