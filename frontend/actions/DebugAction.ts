/**
 * Built-in Action: Debug
 * Prints a debug message to the console
 */

import type { MedotPlugin, MedotEditor, NodeContext } from '@core/plugins/types/sdk';
import type { ActionParameters } from '@core/types/event';

interface DebugParams {
  message: string;
}

export default function DebugAction(editor: MedotEditor): MedotPlugin {
  return {
    metadata: {
      type: 'debug',
      name: 'Debug',
      icon: '🔍',
      category: 'action',
      description: 'Print a debug message',
      outputs: [
        { id: 'output', label: 'Continue', position: 'bottom' }
      ]
    },

    render(container: HTMLElement, context: NodeContext) {
      const params = context.params as DebugParams;
      
      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '8px';

      // Message Input
      main.appendChild(editor.ui.createLabel('Message:'));
      const messageInput = editor.ui.createInput(
        params.message ?? 'Hello, World!',
        (val) => { params.message = val; },
        { placeholder: 'Enter debug message...' }
      );
      main.appendChild(messageInput);

      container.appendChild(main);
    },

    serialize(params: ActionParameters) {
      return {
        opcode: 'debug',
        params: {
          message: params.message ?? 'Hello, World!'
        }
      };
    }
  };
}
