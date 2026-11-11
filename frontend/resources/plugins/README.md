# Custom Plugin Demo

This folder contains example custom plugins for the Medot RPG Editor.

## Demo: Message Box (`demo_message_box_node.plugin.js`)

A demonstration plugin that shows how to create a custom message box node with rich configuration options.

### Features

- **Multi-line Text Input**: Supports long dialogue text
- **Typing Effect**: Simulates text appearing character-by-character
- **Configurable Speed**: Adjust typing speed (characters per second)
- **Custom Button Text**: Change the "Next" button label
- **Close on Click**: Option to dismiss without a button

### Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `message` | string | `"Hello, World!"` | The text to display |
| `typingEffect` | boolean | `true` | Enable typing animation |
| `typingSpeed` | number | `30` | Characters per second |
| `buttonText` | string | `"Next"` | Continue button label |
| `closeOnClick` | boolean | `false` | Close on click (no button) |

### Serialized Output

```json
{
  "opcode": "ui.messagebox",
  "params": {
    "message": "Hello, adventurer!",
    "typingEffect": true,
    "typingSpeed": 30,
    "buttonText": "Continue",
    "closeOnClick": false
  }
}
```

### How to Use

1. Automatic loading: keep this file in your project's `plugins` directory.
2. Add Node: drag "Message Box" from the Node Palette.
3. Configure: set your message and options.
4. Connect: link to other nodes in your event flow.

### Godot Integration

The Godot engine should handle the `ui.messagebox` opcode by:
1. Creating a dialogue UI overlay.
2. Displaying the message text.
3. Optionally animating text appearance.
4. Waiting for player input.
5. Continuing to the next instruction.
