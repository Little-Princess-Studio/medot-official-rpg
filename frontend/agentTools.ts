import { createDatabaseDomainTools, registerTemplateToolProvider } from '@core/agent/templateTools';
import { createRpgEventTools } from './agentEvents';

export function registerRpgAgentTools(): void {
  registerTemplateToolProvider('official-rpg', (projectPath) => [...createDatabaseDomainTools('official-rpg.variables', projectPath, {
    variables: { name: { type: 'string', required: true }, value: { type: 'string' } }
  }), ...createRpgEventTools(projectPath)]);
}
