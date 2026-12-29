import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'pinia';
import { expect, it } from 'vitest';
import { createSkillTools } from '@core/agent/skills';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import { registerOfficialRpgPlugin } from '../index';
import { version as rpgVersion } from '../../package.json';
import { registerOfficialGalPlugin } from '../../../medot-official-gal/frontend/index';
import { version as galVersion } from '../../../medot-official-gal/package.json';
import { registerRmvaSupportPlugin } from '@plugins/rmva-support';
import { version as rmvaVersion } from '../../../medot-rmva-support/package.json';

const packages = [
  {
    owner: 'official-rpg', packageVersion: rpgVersion, activate: registerOfficialRpgPlugin,
    id: 'event-conditions', reference: 'references/condition-edit.md',
    bodyFile: () => import('./event-conditions/SKILL.md?raw'),
    referenceFile: () => import('./event-conditions/references/condition-edit.md?raw')
  },
  {
    owner: 'official-gal', packageVersion: galVersion, activate: registerOfficialGalPlugin,
    id: 'story-branches', reference: 'references/story-validation.md',
    bodyFile: () => import('../../../medot-official-gal/frontend/skills/story-branches/SKILL.md?raw'),
    referenceFile: () => import('../../../medot-official-gal/frontend/skills/story-branches/references/story-validation.md?raw')
  },
  {
    owner: 'rmva-support', packageVersion: rmvaVersion, activate: registerRmvaSupportPlugin,
    id: 'native-event-pages', reference: 'references/native-preservation.md',
    bodyFile: () => import('../../../medot-rmva-support/frontend/skills/native-event-pages/SKILL.md?raw'),
    referenceFile: () => import('../../../medot-rmva-support/frontend/skills/native-event-pages/references/native-preservation.md?raw')
  }
] as const;

it.each(packages)('exposes shipped $owner skill files only while the owning plugin is active', async ({
  owner, packageVersion, activate, id, reference, bodyFile, referenceFile
}) => {
  const source = 'template';
  const identity = { source, owner, id };
  const previousPinia = getActivePinia();
  const pinia = createPinia();
  setActivePinia(pinia);
  try {
    expect(await activate()).toBe(true);
    const [list, read] = createSkillTools([], []);
    if (!list || !read) throw new Error('Missing fixed skill tools');

    const body = await read.invoke(identity);
    const details = await read.invoke({ ...identity, reference });
    const metadata = { ...identity, packageVersion, references: [reference], name: expect.any(String), description: expect.any(String) };
    await expect(list.invoke({ source })).resolves.toEqual({ items: expect.arrayContaining([metadata]), nextOffset: null });
    expect(body).toMatchObject({ ...metadata, instructions: (await bodyFile()).default, nextOffset: null });
    expect(details).toMatchObject({ ...identity, instructions: (await referenceFile()).default, nextOffset: null });

    expect(pluginRegistry.unregister(owner)).toBe(true);
    await expect(list.invoke({ source })).rejects.toMatchObject({ code: 'staleCatalog' });
    await expect(read.invoke(identity)).rejects.toMatchObject({ code: 'staleCatalog' });

    const [freshList, freshRead] = createSkillTools([], []);
    if (!freshList || !freshRead) throw new Error('Missing fixed skill tools after unload');
    await expect(freshList.invoke({ source })).resolves.toEqual({ items: [], nextOffset: null });
    await expect(freshRead.invoke(identity)).rejects.toMatchObject({ code: 'skill_not_found' });
  } finally {
    pluginRegistry.unregister(owner);
    disposePinia(pinia);
    setActivePinia(previousPinia);
  }
});
