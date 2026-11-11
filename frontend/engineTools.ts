/**
 * Engine tool adapters owned by the official-rpg template package.
 *
 * Wrap the godot-mcp sidecar operations as {@link ToolDefinition}s. No
 * godot-mcp client currently exists inside the editor, so each tool invokes the
 * sidecar directly through Tauri's `invoke('plugin:godot-mcp|<op>')` bridge.
 *
 * The owning project directory is bound at registration time and injected into
 * every sidecar call, so the agent only needs to supply operation-specific
 * arguments (scene path, node type, ...).
 */

import { invoke } from '@tauri-apps/api/core';
import { ToolInvocationError, type ToolDefinition } from '@core/agent/ToolRegistry';

/** Prefix used to address the godot-mcp Tauri sidecar plugin. */
const GODOT_MCP_PLUGIN = 'plugin:godot-mcp';

/** Invoke a single godot-mcp operation through the Tauri sidecar bridge. */
async function invokeGodotMcp<T>(operation: string, payload: Record<string, unknown>): Promise<T> {
  return invoke<T>(`${GODOT_MCP_PLUGIN}|${operation}`, payload);
}

function requireString(
  toolName: string,
  args: Record<string, unknown>,
  key: string
): string {
  const value = args[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new ToolInvocationError(toolName, `'${key}' is required and must be a non-empty string`);
  }
  return value;
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function optionalRecord(
  args: Record<string, unknown>,
  key: string
): Record<string, unknown> | undefined {
  const value = args[key];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

/**
 * Build the four engine {@link ToolDefinition}s bound to a project directory.
 *
 * @param projectPath - Absolute project root forwarded to every godot-mcp call.
 */
export function createEngineTools(projectPath: string): ToolDefinition[] {
  const createScene: ToolDefinition = {
    name: 'engine.create_scene',
    description: 'Create a new Godot scene file via the godot-mcp sidecar.',
    inputSchema: {
      type: 'object',
      properties: {
        scenePath: { type: 'string', description: 'Project-relative path for the new .tscn scene.' },
        rootNodeType: { type: 'string', description: 'Root node type, e.g. Node2D or Node3D.', default: 'Node2D' },
      },
      required: ['scenePath'],
    },
    async invoke(args) {
      const scenePath = requireString('engine.create_scene', args, 'scenePath');
      const rootNodeType = optionalString(args, 'rootNodeType');

      const result = await invokeGodotMcp('create_scene', {
        projectPath,
        scenePath,
        ...(rootNodeType ? { rootNodeType } : {}),
      });

      return { success: true, scenePath, result };
    },
  };

  const addNode: ToolDefinition = {
    name: 'engine.add_node',
    description: 'Add a node to an existing Godot scene via the godot-mcp sidecar.',
    inputSchema: {
      type: 'object',
      properties: {
        scenePath: { type: 'string', description: 'Project-relative path to the target .tscn scene.' },
        nodeType: { type: 'string', description: 'Type of node to add, e.g. Sprite2D.' },
        nodeName: { type: 'string', description: 'Name for the new node.' },
        parentNodePath: { type: 'string', description: 'Parent node path, e.g. "root" or "root/Player".', default: 'root' },
        properties: { type: 'object', description: 'Optional properties to set on the new node.' },
      },
      required: ['scenePath', 'nodeType', 'nodeName'],
    },
    async invoke(args) {
      const scenePath = requireString('engine.add_node', args, 'scenePath');
      const nodeType = requireString('engine.add_node', args, 'nodeType');
      const nodeName = requireString('engine.add_node', args, 'nodeName');
      const parentNodePath = optionalString(args, 'parentNodePath');
      const properties = optionalRecord(args, 'properties');

      const result = await invokeGodotMcp('add_node', {
        projectPath,
        scenePath,
        nodeType,
        nodeName,
        ...(parentNodePath ? { parentNodePath } : {}),
        ...(properties ? { properties } : {}),
      });

      return { success: true, scenePath, nodeName, result };
    },
  };

  const runProject: ToolDefinition = {
    name: 'engine.run_project',
    description: 'Run the Godot project and capture output via the godot-mcp sidecar.',
    inputSchema: {
      type: 'object',
      properties: {
        scene: { type: 'string', description: 'Optional specific scene to run instead of the main scene.' },
      },
      required: [],
    },
    async invoke(args) {
      const scene = optionalString(args, 'scene');

      const result = await invokeGodotMcp('run_project', {
        projectPath,
        ...(scene ? { scene } : {}),
      });

      return { success: true, result };
    },
  };

  const getDebugOutput: ToolDefinition = {
    name: 'engine.get_debug_output',
    description: 'Fetch the current debug output and errors from the godot-mcp sidecar.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
    async invoke() {
      const result = await invokeGodotMcp('get_debug_output', {});
      return { success: true, result };
    },
  };

  return [createScene, addNode, runProject, getDebugOutput];
}
