import { createApp, h, reactive, type App } from 'vue';
import type { MedotPlugin, MedotEditor, MedotPluginFactory, NodeContext } from '@core/plugins/types/sdk';
import type { FieldSchema, TableSchema } from '@core/schema/types';
import type { ActionParameters } from '@core/types/event';
import SchemaForm from '@core/components/schema/SchemaForm.vue';

const OPCODE_SET_VARIABLE = 'set_variable';

/**
 * Schema-driven field definitions for the SetVariable action.
 *
 * These describe the action's editable parameters using the SAME FieldSchema
 * contract that database tables use, so node forms and DB tables render through
 * one shared form engine (SchemaForm.vue) instead of hand-coded DOM.
 */
export const SET_VARIABLE_FIELDS: FieldSchema[] = [
  {
    name: 'variableName',
    label: 'Variable Name',
    type: 'string',
    placeholder: 'e.g., questComplete, playerLevel'
  },
  {
    name: 'value',
    label: 'Value',
    type: 'string',
    placeholder: 'Enter value'
  }
];

/**
 * TableSchema wrapper consumed by SchemaForm. `idField` points at the variable
 * name so the form treats it as row identity, mirroring DB table behavior.
 */
export const SET_VARIABLE_SCHEMA: TableSchema = {
  id: 'set-variable',
  displayName: 'Set Variable',
  idField: 'variableName',
  fields: SET_VARIABLE_FIELDS
};

/**
 * Factory augmented with a static `fields` property so callers can introspect
 * the action's schema without instantiating the plugin.
 */
type SetVariableActionFactory = MedotPluginFactory & { fields: FieldSchema[] };

/**
 * Built-in Action: SetVariable
 * Sets a variable value in the execution context
 *
 * Use case: Store values like quest flags, player counters, or temporary calculation results
 */
function createSetVariablePlugin(editor: MedotEditor): MedotPlugin {
  let activeApp: App | null = null;

  const destroyApp = () => {
    if (activeApp) {
      activeApp.unmount();
      activeApp = null;
    }
  };

  return {
    metadata: {
      type: OPCODE_SET_VARIABLE,
      name: 'Set Variable',
      icon: '📝',
      category: 'data',
      description: 'Set a variable value in the execution context',
      inputs: [{ id: 'input', label: 'Input', position: 'top' }],
      outputs: [{ id: 'output', label: 'Continue', position: 'bottom' }]
    },

    render(container: HTMLElement, context: NodeContext) {
      // Drop any previous mount on this instance before re-rendering
      destroyApp();

      const params = context.params as Record<string, unknown>;

      // Reactive holder so the controlled SchemaForm reflects committed edits
      const formState = reactive<{ model: Record<string, unknown> }>({
        model: { ...params }
      });

      const app = createApp({
        render: () =>
          h(SchemaForm, {
            schema: SET_VARIABLE_SCHEMA,
            modelValue: formState.model,
            'onUpdate:modelValue': (next: Record<string, unknown>) => {
              const prev = formState.model;
              formState.model = next;
              // Commit only the fields that actually changed, mirroring the
              // original single-param update semantics.
              for (const key of Object.keys(next)) {
                if (next[key] !== prev[key]) {
                  params[key] = next[key];
                  editor.node.updateParam(key, next[key]);
                }
              }
            }
          })
      });

      app.mount(container);
      activeApp = app;
    },

    onUnmount() {
      destroyApp();
    },

    serialize(params: ActionParameters) {
      return {
        opcode: OPCODE_SET_VARIABLE,
        params: {
          variableName: params.variableName,
          value: params.value
        }
      };
    }
  };
}

const SetVariableAction: SetVariableActionFactory = Object.assign(createSetVariablePlugin, {
  fields: SET_VARIABLE_FIELDS
});

export default SetVariableAction;
