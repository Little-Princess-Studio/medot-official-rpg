import { exists, mkdir, readDir } from '@tauri-apps/plugin-fs';
import projectTemplateDocument from './resources/editor_project.template.json';
import conditionTemplateDocument from './resources/Config/condition.schema.json';
import demoPluginSource from './resources/plugins/demo_message_box_node.plugin.js?raw';
import pluginReadmeSource from './resources/plugins/README.md?raw';
import { GODOT_PROJECT_DATA_README, GODOT_PROJECT_DATA_SOURCE } from './godotAdapter';
import type { GameProject } from '@core/store/useProjectStore';
import type { ProjectTemplateScaffoldOptions } from '@core/plugins/types';
import type { ConditionCatalogDocument } from '@core/types/condition';
import { joinPaths, normalizePath } from '@core/utils/path';
import { safeWriteFile } from '@core/services/persistence';

const STANDARD_TEMPLATE_ID = 'standard';

const TEMPLATE_DIRECTORIES = [
  'Config',
  joinPaths('Config', 'schema'),
  'plugins',
  'tilesets',
  'data',
  joinPaths('data', 'database'),
  joinPaths('data', 'events')
];

interface TemplateFile {
  relativePath: string;
  content: string;
}

interface StandardProjectTemplatePlan {
  project: GameProject;
  directories: string[];
  files: TemplateFile[];
}

/**
 * Create the editor-owned data for a Standard project.
 *
 * Data only: this stage never writes `project.godot` or any engine artifact.
 * The optional Godot engine stage installs a JSON data adapter, and core
 * persists `editor_project.json` after that stage succeeds.
 */
export async function scaffoldStandardProject(
  targetPath: string,
  _options?: ProjectTemplateScaffoldOptions
): Promise<GameProject> {
  const normalizedTargetPath = normalizePath(targetPath);
  await ensureTargetDirectoryIsEmpty(normalizedTargetPath);

  const templatePlan = buildStandardProjectTemplatePlan(normalizedTargetPath);

  for (const directory of templatePlan.directories) {
    await mkdir(directory, { recursive: true });
  }

  for (const file of templatePlan.files) {
    await safeWriteFile(file.relativePath, file.content, normalizedTargetPath);
  }

  return templatePlan.project;
}

/**
 * Install the Godot 4 data adapter for a Standard project.
 *
 * This is deliberately not a runnable project generator: it writes a typed
 * GDScript adapter (plus usage documentation) that loads the editor-owned JSON
 * from a user-supplied root. It never writes `project.godot` or a main scene.
 */
export async function scaffoldStandardGodot(targetPath: string, project: GameProject, options?: ProjectTemplateScaffoldOptions): Promise<void> {
  const projectRoot = normalizePath(project.projectPath || targetPath);
  const godotDirectory = normalizePath(joinPaths(projectRoot, 'godot'));
  const executable = options?.engineOptions?.executable;
  if (typeof executable === 'string' && executable) {
    project.settings = { ...project.settings, lastRunTargetId: 'godot-standard',
      runtimeExecutables: { ...project.settings?.runtimeExecutables, 'godot-standard': executable } };
  }
  await mkdir(godotDirectory, { recursive: true });
  await safeWriteFile(
    normalizePath(joinPaths(godotDirectory, 'medot_project_data.gd')),
    GODOT_PROJECT_DATA_SOURCE,
    projectRoot
  );
  await safeWriteFile(
    normalizePath(joinPaths(godotDirectory, 'README.md')),
    GODOT_PROJECT_DATA_README,
    projectRoot
  );
}

function buildStandardProjectTemplatePlan(targetPath: string): StandardProjectTemplatePlan {
  const normalizedTargetPath = normalizePath(targetPath);
  const project = buildTemplateProjectConfig(normalizedTargetPath);
  const conditionCatalog = cloneConditionCatalog(conditionTemplateDocument as ConditionCatalogDocument);

  return {
    project,
    directories: TEMPLATE_DIRECTORIES.map((directory) => normalizePath(joinPaths(normalizedTargetPath, directory))),
    files: [
      {
        relativePath: normalizePath(joinPaths(normalizedTargetPath, 'Config', 'schema', 'README.md')),
        content: `# Schema Directory\n\nThis directory holds table schema definitions for the database.\n\n## Format\nEach \`*.schema.json\` file is a SchemaDocument with \`{ version, tables[] }\`.\n\n## Note\nGame-specific tables (RPG actors, items, etc.) are contributed by plugins.\nThe \`variables.schema.json\` is a neutral engine sample — safe to delete.\n`
      },
      {
        relativePath: normalizePath(joinPaths(normalizedTargetPath, 'Config', 'schema', 'variables.schema.json')),
        content: JSON.stringify(
          {
            $schema: 'https://medot.game/schemas/schema-document/v1',
            version: '1.0.0',
            tables: [
              {
                id: 'variables',
                displayName: 'Global Variables',
                idField: 'id',
                fields: [
                  { name: 'id', label: 'ID', type: 'number', required: true },
                  { name: 'name', label: 'Name', type: 'string', required: true },
                  { name: 'value', label: 'Value', type: 'string' }
                ]
              }
            ]
          },
          null,
          2
        )
      },
      {
        relativePath: normalizePath(joinPaths(normalizedTargetPath, 'Config', 'condition.schema.json')),
        content: JSON.stringify(conditionCatalog, null, 2)
      },
      {
        relativePath: normalizePath(joinPaths(normalizedTargetPath, 'data', 'database', 'variables.json')),
        content: JSON.stringify({}, null, 2)
      },
      {
        relativePath: normalizePath(joinPaths(normalizedTargetPath, 'plugins', 'demo_message_box_node.plugin.js')),
        content: demoPluginSource
      },
      {
        relativePath: normalizePath(joinPaths(normalizedTargetPath, 'plugins', 'README.md')),
        content: pluginReadmeSource
      }
    ]
  };
}

function buildTemplateProjectConfig(targetPath: string): GameProject {
  const template = cloneProjectTemplate(projectTemplateDocument as GameProject);
  const normalizedTargetPath = normalizePath(targetPath);

  template.projectPath = normalizedTargetPath;
  template.templateId = STANDARD_TEMPLATE_ID;
  template.assetConfig.tilesetsDir = normalizePath(joinPaths(normalizedTargetPath, 'tilesets'));
  template.assetConfig.dataDir = normalizePath(joinPaths(normalizedTargetPath, 'data'));
  template.assetConfig.pluginsDir = normalizePath(joinPaths(normalizedTargetPath, 'plugins'));

  return template;
}

async function ensureTargetDirectoryIsEmpty(targetPath: string): Promise<void> {
  const normalizedTargetPath = normalizePath(targetPath);

  if (!(await exists(normalizedTargetPath))) {
    await mkdir(normalizedTargetPath, { recursive: true });
    return;
  }

  const entries = await readDir(normalizedTargetPath);
  if (entries.length > 0) {
    throw new Error('New Project requires an empty target directory.');
  }
}

function cloneProjectTemplate(template: GameProject): GameProject {
  return JSON.parse(JSON.stringify(template)) as GameProject;
}

function cloneConditionCatalog(document: ConditionCatalogDocument): ConditionCatalogDocument {
  return JSON.parse(JSON.stringify(document)) as ConditionCatalogDocument;
}
