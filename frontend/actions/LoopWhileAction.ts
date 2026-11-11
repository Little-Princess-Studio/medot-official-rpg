/**
 * Built-in Action: Loop While
 * Loop while condition is true
 */

import type { MedotPlugin, MedotEditor, NodeContext } from '@core/plugins/types/sdk';
import type { ActionParameters, Instruction } from '@core/types/event';
import { renderConditionSelector, type ConditionParams } from '@core/plugins/built-in/utils/conditionRenderer';

interface LoopWhileParams extends ConditionParams {
  maxIterations: number;
}

export default function LoopWhileAction(editor: MedotEditor): MedotPlugin {
  return {
    metadata: {
      type: 'loop-while',
      name: 'While Loop',
      icon: '🔄',
      category: 'logic',
      description: 'Loop while condition is true',
      outputs: [
        { id: 'body', label: 'Loop Body', position: 'right', color: '#3fb950' },
        { id: 'exit', label: 'After Loop', position: 'bottom', color: '#8b949e' }
      ]
    },

    render(container: HTMLElement, context: NodeContext) {
      const params = context.params as LoopWhileParams;
      
      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '8px';

      // Use shared condition renderer (like IfAction)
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

      // Max Iterations (Safety)
      main.appendChild(editor.ui.createLabel('Max Iterations (0=∞):'));
      const maxInput = editor.ui.createInput(
        String(params.maxIterations ?? 1000),
        (val) => { params.maxIterations = parseInt(val) || 0; },
        { placeholder: '1000' }
      );
      main.appendChild(maxInput);

      container.appendChild(main);
    },

    serialize(params: ActionParameters, children?: Instruction[]) {
      const instruction: Instruction = {
        opcode: 'loop.while',
        params: {
          condition: params.condition ?? 'true',
          maxIterations: params.maxIterations ?? 1000
        }
      };
      
      if (children && children.length > 0) {
        instruction.children = children;
      }
      
      return instruction;
    }
  };
}
