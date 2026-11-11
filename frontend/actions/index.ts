import type { MedotPluginFactory } from '@core/plugins/types/sdk';
import { inspectJSPluginFactory } from '@core/plugins/core/jsPluginManifest';
import { usePluginStore } from '@core/store/usePluginStore';

const modules = import.meta.glob<{ default: MedotPluginFactory }>(
  ['./*Action.ts', '!./*.spec.ts'], { eager: true }
);

export function registerRpgActions() {
  const store = usePluginStore();
  return Object.values(modules).map(({ default: factory }) => {
    const inspection = inspectJSPluginFactory(factory);
    store.registerJSPluginFactory(inspection.metadata.type, factory, 'official-rpg');
    return inspection.nodeDefinition;
  });
}
