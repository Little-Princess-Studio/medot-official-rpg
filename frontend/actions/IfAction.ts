/**
 * Built-in Action: If
 * Conditional branching with then/else paths
 */

import type { MedotPlugin, MedotEditor, NodeContext } from '@core/plugins/types/sdk';
import type { ActionParameters, Instruction } from '@core/types/event';
import { renderConditionSelector, type ConditionParams } from '@core/plugins/built-in/utils/conditionRenderer';

interface IfParams extends ConditionParams {
  conditionName: string;
  args: Record<string, unknown>;
}

export default function IfAction(editor: MedotEditor): MedotPlugin {
  return {
    metadata: {
      type: 'if',
      name: 'If',
      icon: '❓',
      category: 'logic',
      description: 'Conditional branching with then/else paths',
      outputs: [
        { id: 'then', label: 'Then', position: 'left' },
        { id: 'else', label: 'Else', position: 'right' }
      ]
    },

    render(container: HTMLElement, context: NodeContext) {
      const params = context.params as IfParams;

      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '12px';
      main.style.padding = '4px';
      main.style.boxSizing = 'border-box';

      renderConditionSelector(
        editor,
        main,
        { conditionName: params.conditionName, args: params.args },
        (newParams) => {
          params.conditionName = newParams.conditionName;
          params.args = newParams.args;
          editor.node.refresh();
        }
      );

      const hint = document.createElement('div');
      hint.style.fontSize = '10px';
      hint.style.color = '#8b949e';
      hint.style.marginTop = '8px';
      hint.innerHTML = 'Outputs: <strong>Then</strong> (condition true), <strong>Else</strong> (condition false)';
      main.appendChild(hint);

      container.appendChild(main);
    },

    serialize(params: ActionParameters, children?: Instruction[]) {
      const instruction: Instruction = {
        opcode: 'if',
        params: {
          conditionName: params.conditionName ?? '',
          args: params.args ?? {},
          branches: [
            { id: 'then', label: 'Then' },
            { id: 'else', label: 'Else' }
          ]
        }
      };

      if (children && children.length > 0) {
        instruction.children = children;
      }

      return instruction;
    }
  };
}
