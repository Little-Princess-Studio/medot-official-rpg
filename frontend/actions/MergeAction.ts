import type { MedotPlugin, MedotEditor, NodeContext } from '@core/plugins/types/sdk';
import type { Instruction } from '@core/types/event';

interface MergeParams {
  mode: 'any' | 'all';
}

/**
 * Built-in Action: Merge
 * Joins multiple branch outputs into a single flow
 * 
 * Use case: Connect Then and Else branches of an If node back together
 * 
 * Modes:
 * - 'any': Continue when any input branch fires (parallel)
 * - 'all': Continue only when all input branches have fired (synchronization)
 */
export default function MergeAction(editor: MedotEditor): MedotPlugin {
  return {
    metadata: {
      type: 'merge',
      name: 'Merge',
      icon: '🔀',
      category: 'flow',
      description: 'Join multiple branches into one flow',
      inputs: [
        { id: 'input1', label: 'Branch 1', position: 'left' },
        { id: 'input2', label: 'Branch 2', position: 'right' }
      ],
      outputs: [
        { id: 'output', label: 'Continue', position: 'bottom' }
      ]
    },

    render(container: HTMLElement, context: NodeContext) {
      const params = (context.params as MergeParams) || { mode: 'any' };

      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '8px';
      main.style.padding = '4px';
      main.style.boxSizing = 'border-box';

      // Mode selector
      main.appendChild(editor.ui.createLabel('Join Mode:'));
      
      const onModeChange = (value: string): void => {
        params.mode = value as 'any' | 'all';
        editor.node.refresh();
      };

      const currentValue = params.mode || 'any';

      const modeSelect = editor.ui.createSelect(
        [
          { label: 'Any (Continue when any branch fires)', value: 'any' },
          { label: 'All (Wait for all branches)', value: 'all' }
        ],
        currentValue,
        onModeChange
      );
      main.appendChild(modeSelect);

      // Hint text
      const hint = document.createElement('div');
      hint.style.fontSize = '10px';
      hint.style.color = '#8b949e';
      hint.style.marginTop = '4px';
      hint.innerHTML = params.mode === 'any' 
        ? 'Continue when <strong>any</strong> branch reaches this point'
        : 'Wait until <strong>all</strong> branches have fired';
      main.appendChild(hint);

      container.appendChild(main);
    },

    serialize(context: NodeContext): Instruction {
      const params = (context.params as MergeParams) || { mode: 'any' };
      
      return {
        opcode: 'merge',
        params: {
          mode: params.mode
        }
      };
    }
  };
}
