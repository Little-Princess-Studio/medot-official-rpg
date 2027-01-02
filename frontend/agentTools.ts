import { registerTemplateSkills } from '@core/agent/templateSkills';
import { createDatabaseDomainTools, registerTemplateToolProvider } from '@core/agent/templateTools';
import { version } from '../package.json';
import { createRpgEventTools } from './agentEvents';
import { registerRpgVerificationRunners } from './verificationRunners';

export function registerRpgAgentTools(): void {
  registerRpgVerificationRunners();
  registerTemplateToolProvider('official-rpg', (projectPath) => [...createDatabaseDomainTools('official-rpg.variables', projectPath, {
    variables: { name: { type: 'string', required: true }, value: { type: 'string' } }
  }), ...createRpgEventTools(projectPath)]);
  registerTemplateSkills('official-rpg', version, [{
    id: 'event-conditions',
    name: 'RPG event conditions and variables',
    description: 'Read and validate Standard events, edit existing variable conditions, and patch variable rows.',
    instructions: () => import('./skills/event-conditions/SKILL.md?raw').then(module => module.default),
    references: {
      'references/condition-edit.md': () => import('./skills/event-conditions/references/condition-edit.md?raw').then(module => module.default)
    }
  }]);
}
