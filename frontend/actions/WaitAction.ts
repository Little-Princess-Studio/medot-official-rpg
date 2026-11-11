/**
 * Built-in Action: Wait
 * Waits for a specified duration before continuing
 */

import type { MedotPlugin, MedotEditor, NodeContext } from '@core/plugins/types/sdk';
import type { ActionParameters } from '@core/types/event';

interface WaitParams {
  duration: number;
  unit: 'seconds' | 'milliseconds' | 'frames';
}

export default function WaitAction(editor: MedotEditor): MedotPlugin {
  return {
    metadata: {
      type: 'wait',
      name: 'Wait',
      icon: '⏱️',
      category: 'action',
      description: 'Wait for a specified duration',
      outputs: [
        { id: 'output', label: 'Continue', position: 'bottom' }
      ]
    },

    render(container: HTMLElement, context: NodeContext) {
      const params = context.params as WaitParams;
      
      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '8px';

      // Duration Input
      main.appendChild(editor.ui.createLabel('Duration:'));
      const durationInput = editor.ui.createInput(
        String(params.duration ?? 1),
        (val) => { params.duration = parseFloat(val) || 0; },
        { placeholder: '1' }
      );
      main.appendChild(durationInput);

      // Unit Select
      main.appendChild(editor.ui.createLabel('Unit:'));
      const unitSelect = editor.ui.createSelect(
        [
          { label: 'Seconds', value: 'seconds' },
          { label: 'Milliseconds', value: 'milliseconds' },
          { label: 'Frames', value: 'frames' }
        ],
        params.unit ?? 'seconds',
        (val) => { params.unit = val as 'seconds' | 'milliseconds' | 'frames'; }
      );
      main.appendChild(unitSelect);

      container.appendChild(main);
    },

    serialize(params: ActionParameters) {
      return {
        opcode: 'wait',
        params: {
          duration: params.duration ?? 1,
          unit: params.unit ?? 'seconds'
        }
      };
    }
  };
}
