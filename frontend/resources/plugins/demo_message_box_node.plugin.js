/**
 * Demo Plugin: Message Box
 * Shows a message box in the game with configurable text and display options
 *
 * This is a demo custom plugin that demonstrates:
 * - Multiple input parameters
 * - Rich text support
 * - Typing effect configuration
 * - Button customization
 */

export default function(editor) {
  return {
    metadata: {
      type: 'message-box',
      name: 'Message Box',
      icon: '💬',
      category: 'custom/ui',
      description: 'Display a message box with text',
      outputs: [
        { id: 'continue', label: 'On Continue', position: 'bottom', color: '#3fb950' }
      ]
    },

    render(container, context) {
      const { params } = context;

      const main = document.createElement('div');
      main.style.display = 'flex';
      main.style.flexDirection = 'column';
      main.style.gap = '10px';

      main.appendChild(editor.ui.createLabel('Message Text:'));
      const textTextarea = editor.ui.createTextarea(
        params.message || 'Hello, World!',
        (val) => { params.message = val; },
        { rows: 3, placeholder: 'Enter your message...' }
      );
      main.appendChild(textTextarea);

      const typingRow = document.createElement('div');
      typingRow.style.display = 'flex';
      typingRow.style.alignItems = 'center';
      typingRow.style.gap = '8px';

      const typingCheckbox = document.createElement('input');
      typingCheckbox.type = 'checkbox';
      typingCheckbox.checked = params.typingEffect ?? true;
      typingCheckbox.id = 'typing-effect';
      typingCheckbox.onchange = (e) => {
        params.typingEffect = e.target.checked;
        editor.node.refresh();
      };

      const typingLabel = document.createElement('label');
      typingLabel.htmlFor = 'typing-effect';
      typingLabel.textContent = 'Typing Effect';
      typingLabel.style.fontSize = '12px';
      typingLabel.style.color = '#8b949e';
      typingLabel.style.cursor = 'pointer';

      typingRow.appendChild(typingCheckbox);
      typingRow.appendChild(typingLabel);
      main.appendChild(typingRow);

      if (params.typingEffect ?? true) {
        main.appendChild(editor.ui.createLabel('Typing Speed (chars/sec):'));
        const speedInput = editor.ui.createInput(
          String(params.typingSpeed ?? 30),
          (val) => { params.typingSpeed = parseInt(val, 10) || 30; },
          { placeholder: '30' }
        );
        main.appendChild(speedInput);
      }

      main.appendChild(editor.ui.createLabel('Continue Button Text:'));
      const buttonInput = editor.ui.createInput(
        params.buttonText || 'Next',
        (val) => { params.buttonText = val; },
        { placeholder: 'Next' }
      );
      main.appendChild(buttonInput);

      const closeRow = document.createElement('div');
      closeRow.style.display = 'flex';
      closeRow.style.alignItems = 'center';
      closeRow.style.gap = '8px';

      const closeCheckbox = document.createElement('input');
      closeCheckbox.type = 'checkbox';
      closeCheckbox.checked = params.closeOnClick ?? false;
      closeCheckbox.id = 'close-on-click';
      closeCheckbox.onchange = (e) => {
        params.closeOnClick = e.target.checked;
      };

      const closeLabel = document.createElement('label');
      closeLabel.htmlFor = 'close-on-click';
      closeLabel.textContent = 'Close on Click (no button)';
      closeLabel.style.fontSize = '12px';
      closeLabel.style.color = '#8b949e';
      closeLabel.style.cursor = 'pointer';

      closeRow.appendChild(closeCheckbox);
      closeRow.appendChild(closeLabel);
      main.appendChild(closeRow);

      container.appendChild(main);
    },

    serialize(params) {
      return {
        opcode: 'ui.messagebox',
        params: {
          message: params.message || 'Hello, World!',
          typingEffect: params.typingEffect ?? true,
          typingSpeed: params.typingSpeed ?? 30,
          buttonText: params.buttonText || 'Next',
          closeOnClick: params.closeOnClick ?? false,
          canClose: !(params.typingEffect ?? true) || (params.typingSpeed ?? 30) > 0
        }
      };
    }
  };
}
