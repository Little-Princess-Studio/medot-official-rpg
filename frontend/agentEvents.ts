import { createEventDomainTools } from '@core/agent/templateTools';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import type { ToolDefinition } from '@core/agent/ToolRegistry';

export function createRpgEventTools(projectPath: string): ToolDefinition[] {
  return createEventDomainTools('official-rpg.events', projectPath, 'persist', {
    nodeId: { type: 'string' }, variableName: { type: 'string' }, expectedValue: { type: 'string' },
    operator: { type: 'string', enum: ['==', '!=', '>', '>=', '<', '<='] }
  }, (document, args) => {
    const node = document.logic.nodes.find((entry) => entry.id === args.nodeId);
    if (!node?.data || node.data.type !== 'if') throw new Error('Existing RPG if node is required');
    if (typeof args.variableName !== 'string' || typeof args.expectedValue !== 'string'
      || typeof args.operator !== 'string' || !['==', '!=', '>', '>=', '<', '<='].includes(args.operator)) throw new Error('Invalid variable condition');
    node.data.params = { ...node.data.params, conditionName: 'check_variable', args: {
      variableName: args.variableName, operator: args.operator, expectedValue: args.expectedValue
    } };
    return document;
  }, (document) => {
    const errors: string[] = [];
    const ids = new Set(document.logic.nodes.map((node) => node.id));
    for (const edge of document.logic.edges) if (!ids.has(edge.source) || !ids.has(edge.target)) errors.push(`Dangling event edge ${edge.id}`);
    for (const node of document.logic.nodes) {
      if (node.data?.params.conditionName !== 'check_variable') continue;
      const args = node.data.params.args;
      if (!args || typeof args !== 'object' || !('variableName' in args)
        || !Object.values(useDatabaseStore().database.variables ?? {}).some((row) => row && typeof row === 'object' && 'name' in row && row.name === args.variableName)) errors.push(`Unknown condition variable on ${node.id}`);
    }
    return errors;
  });
}
