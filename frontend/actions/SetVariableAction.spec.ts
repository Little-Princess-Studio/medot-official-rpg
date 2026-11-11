import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import SetVariableAction, { SET_VARIABLE_FIELDS, SET_VARIABLE_SCHEMA } from './SetVariableAction';
import { createPluginMetadataReader } from '@core/plugins/core/jsPluginManifest';
import type { MedotEditor, MedotPlugin, NodeContext } from '@core/plugins/types/sdk';

// Narrows away null DOM elements so tests fail at the query with a clear message.
const requireElement = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`expected ${selector} to render`);
  }
  return element;
};

const makeEditor = (updateParam = vi.fn()): { editor: MedotEditor; updateParam: ReturnType<typeof vi.fn> } => {
  const editor = createPluginMetadataReader();
  editor.node.updateParam = updateParam;
  return { editor, updateParam };
};

describe('SetVariableAction serialize (golden Godot contract)', () => {
  it('produces byte-identical {opcode, params} for set_variable', () => {
    const { editor } = makeEditor();
    const plugin = SetVariableAction(editor);

    const result = plugin.serialize({ variableName: 'hp', value: 10 });

    // Explicit golden object: the Godot parser depends on this exact shape.
    expect(result).toEqual({
      opcode: 'set_variable',
      params: { variableName: 'hp', value: 10 }
    });

    // Golden snapshot captured before/after the SchemaForm migration.
    expect(result).toMatchInlineSnapshot(`
      {
        "opcode": "set_variable",
        "params": {
          "value": 10,
          "variableName": "hp",
        },
      }
    `);
  });

  it('passes parameter values through unchanged (string + number)', () => {
    const { editor } = makeEditor();
    const plugin = SetVariableAction(editor);

    expect(plugin.serialize({ variableName: 'questComplete', value: 'yes' })).toEqual({
      opcode: 'set_variable',
      params: { variableName: 'questComplete', value: 'yes' }
    });
  });
});

describe('SetVariableAction.fields (shared schema introspection)', () => {
  it('exposes a static FieldSchema[] for variableName and value with correct types', () => {
    expect(Array.isArray(SetVariableAction.fields)).toBe(true);
    expect(SetVariableAction.fields).toBe(SET_VARIABLE_FIELDS);

    const byName = Object.fromEntries(SetVariableAction.fields.map((field) => [field.name, field]));

    expect(byName.variableName).toBeDefined();
    expect(byName.variableName.type).toBe('string');
    expect(byName.value).toBeDefined();
    expect(byName.value.type).toBe('string');
  });

  it('wraps the fields in a TableSchema keyed by variableName', () => {
    expect(SET_VARIABLE_SCHEMA.id).toBe('set-variable');
    expect(SET_VARIABLE_SCHEMA.displayName).toBe('Set Variable');
    expect(SET_VARIABLE_SCHEMA.idField).toBe('variableName');
    expect(SET_VARIABLE_SCHEMA.fields).toBe(SET_VARIABLE_FIELDS);
  });
});

describe('SetVariableAction render (schema-driven via SchemaForm.vue)', () => {
  const containers: HTMLElement[] = [];
  const instances: MedotPlugin[] = [];

  const renderInto = (params: Record<string, unknown>, updateParam = vi.fn()) => {
    const { editor } = makeEditor(updateParam);
    const plugin = SetVariableAction(editor);

    const container = document.createElement('div');
    document.body.appendChild(container);

    const context: NodeContext = { id: 'node-1', type: 'set_variable', params };
    plugin.render(container, context);

    containers.push(container);
    instances.push(plugin);

    return { container, context, updateParam };
  };

  afterEach(() => {
    for (const instance of instances.splice(0)) {
      instance.onUnmount?.();
    }
    for (const container of containers.splice(0)) {
      container.remove();
    }
  });

  it('mounts SchemaForm (not hand-coded DOM) with variableName and value fields', () => {
    const { container } = renderInto({ variableName: 'hp', value: 10 });

    // Proof: the node renders through the SAME form engine as DB tables.
    expect(container.querySelector('.schema-form')).not.toBeNull();
    expect(container.querySelector('input[data-field="variableName"]')).not.toBeNull();
    expect(container.querySelector('input[data-field="value"]')).not.toBeNull();

    // The old imperative editor.ui.createInput() markup must be gone.
    expect(container.querySelector('.sdk-input')).toBeNull();
  });

  it('seeds the shared form with the current node params', () => {
    const { container } = renderInto({ variableName: 'hp', value: 10 });

    const nameInput = container.querySelector<HTMLInputElement>('input[data-field="variableName"]');
    const valueInput = container.querySelector<HTMLInputElement>('input[data-field="value"]');

    expect(nameInput?.value).toBe('hp');
    expect(valueInput?.value).toBe('10');
  });

  it('writes edits back through editor.node.updateParam and node params', async () => {
    const { container, context, updateParam } = renderInto({ variableName: 'hp', value: 10 });

    const nameInput = requireElement<HTMLInputElement>(container, 'input[data-field="variableName"]');

    nameInput.value = 'mp';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    expect(updateParam).toHaveBeenCalledWith('variableName', 'mp');
    expect(context.params.variableName).toBe('mp');
    // Unchanged field must not be re-committed.
    expect(updateParam).not.toHaveBeenCalledWith('value', expect.anything());
  });
});
