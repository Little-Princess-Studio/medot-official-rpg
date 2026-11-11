/**
 * Built-in Action: Repeat
 * Repeat actions a fixed number of times
 */

import type { MedotPlugin, MedotEditor, NodeContext } from '@core/plugins/types/sdk';
import type { ActionParameters, Instruction } from '@core/types/event';

interface RepeatParams {
  count: number;
}

export default function RepeatAction(editor: MedotEditor): MedotPlugin {
  return {
    metadata: {
      type: 'repeat',
      name: 'Repeat',
      icon: '🔁',
      category: 'logic',
      description: 'Repeat actions multiple times',
      outputs: [
        { id: 'body', label: 'Loop Body', position: 'right', color: '#3fb950' },
        { id: 'exit', label: 'After Loop', position: 'bottom', color: '#3fb950' }
      ]
    },

    render(container: HTMLElement, context: NodeContext) {
      const params = context.params as RepeatParams;
      
      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '8px';

      // Count Input
      main.appendChild(editor.ui.createLabel('Repeat Times:'));
      const countInput = editor.ui.createInput(
        String(params.count ?? 1),
        (val) => { params.count = parseInt(val) || 1; },
        { placeholder: '1' }
      );
      main.appendChild(countInput);

      container.appendChild(main);
    },

    serialize(params: ActionParameters, children?: Instruction[]) {
      const instruction: Instruction = {
        opcode: 'repeat',
        params: {
          count: params.count ?? 1
        }
      };
      
      if (children && children.length > 0) {
        instruction.children = children;
      }
      
      return instruction;
    }
  };
}
