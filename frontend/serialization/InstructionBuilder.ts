/**
 * Instruction Builder
 * Aggregates all nodes in a LogicFlow into instruction array
 * Handles graph traversal and nested structures
 */

import type { LogicFlow, FlowNode, Instruction } from '@core/types/event';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';

export class InstructionBuilder {
  /**
   * Build instruction array from a LogicFlow
   * Traverses nodes in execution order
   */
  build(flow: LogicFlow): Instruction[] {
    const instructions: Instruction[] = [];
    const visited = new Set<string>();

    // Find start node (type === 'start' or input with no incoming edges)
    const startNode = this.findStartNode(flow);
    if (!startNode) return instructions;

    // Traverse from start
    this.traverseNode(startNode, flow, visited, instructions);

    return instructions;
  }

  /**
   * Find the entry point node
   */
  private findStartNode(flow: LogicFlow): FlowNode | undefined {
    // First look for explicit start node
    const startNode = flow.nodes.find(n => n.type === 'start');
    if (startNode) return startNode;

    // Otherwise find node with no incoming edges
    const targets = new Set(flow.edges.map(e => e.target));
    return flow.nodes.find(n => !targets.has(n.id));
  }

  /**
   * Traverse a node and its outputs recursively
   */
  private traverseNode(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>,
    instructions: Instruction[]
  ): void {
    if (visited.has(node.id)) return;
    visited.add(node.id);

    // Skip start node (just a marker)
    if (node.type === 'start') {
      this.traverseOutputs(node, flow, visited, instructions);
      return;
    }

    // Special handling for If nodes - need to capture branch instructions as children
    if (node.type === 'if') {
      const { instruction, mergeNodeId } = this.serializeIfNode(node, flow, visited);
      instructions.push(instruction);

      if (!mergeNodeId) {
        console.warn(`[InstructionBuilder] If node ${node.id} has no common merge node; stopping after branch serialization`);
        return;
      }

      const mergeNode = flow.nodes.find(n => n.id === mergeNodeId);
      if (!mergeNode) {
        console.warn(`[InstructionBuilder] Resolved merge node ${mergeNodeId} was not found for if node ${node.id}`);
        return;
      }

      visited.add(mergeNodeId);
      this.traverseOutputs(mergeNode, flow, visited, instructions);
      return;
    }

    // Special handling for Repeat nodes
    if (node.type === 'repeat') {
      const loopInstruction = this.serializeRepeatNode(node, flow, visited);
      instructions.push(loopInstruction);
      // Continue to traverse Repeat's outputs (e.g., exit handle)
      this.traverseOutputs(node, flow, visited, instructions);
      return;
    }

    // Special handling for Loop While nodes
    if (node.type === 'loop-while') {
      const loopInstruction = this.serializeLoopWhileNode(node, flow, visited);
      instructions.push(loopInstruction);
      // Continue to traverse Loop While's outputs (e.g., exit handle)
      this.traverseOutputs(node, flow, visited, instructions);
      return;
    }

    // Serialize this node (normal flow)
    const nodeInstructions = this.serializeNode(node);
    instructions.push(...nodeInstructions);

    // Traverse outputs (but skip merge node traversal - it's handled by If/Loop nodes)
    this.traverseOutputs(node, flow, visited, instructions);
  }

  /**
   * Special serialization for If nodes that captures branch instructions as children
   */
  private serializeIfNode(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>
  ): { instruction: Instruction; mergeNodeId?: string } {
    // Get the base instruction from the serializer
    const baseInstructions = this.serializeNode(node);
    const ifInstruction = baseInstructions[0] || { opcode: 'if', params: {} };

    // Find then and else branches
    const thenEdge = flow.edges.find(e => e.source === node.id && e.sourceHandle === 'then');
    const elseEdge = flow.edges.find(e => e.source === node.id && e.sourceHandle === 'else');

    // Collect instructions for each branch until we hit the merge node
    const thenInstructions: Instruction[] = [];
    const elseInstructions: Instruction[] = [];

    const thenVisited = new Set<string>();
    const elseVisited = new Set<string>();

    const thenMergeNodeId = thenEdge
      ? this.resolveBranchMergeNodeId(thenEdge.target, flow)
      : undefined;
    const elseMergeNodeId = elseEdge
      ? this.resolveBranchMergeNodeId(elseEdge.target, flow)
      : undefined;

    const mergeNodeId = thenMergeNodeId && thenMergeNodeId === elseMergeNodeId
      ? thenMergeNodeId
      : undefined;

    if (thenEdge) {
      const thenNode = flow.nodes.find(n => n.id === thenEdge.target);
      if (thenNode) {
        this.collectBranchInstructions(thenNode, flow, thenVisited, thenInstructions, mergeNodeId);
      }
    }

    if (elseEdge) {
      const elseNode = flow.nodes.find(n => n.id === elseEdge.target);
      if (elseNode) {
        this.collectBranchInstructions(elseNode, flow, elseVisited, elseInstructions, mergeNodeId);
      }
    }

    // Add branch-visited nodes to main visited set, but NOT the merge node
    // The merge node should be visited normally to allow its outputs to be traversed
    for (const visitedNodeId of new Set([...thenVisited, ...elseVisited])) {
      if (visitedNodeId !== mergeNodeId) {
        visited.add(visitedNodeId);
      }
    }

    // Add children to the If instruction
    ifInstruction.children = [
      { opcode: 'sequence', params: {}, children: thenInstructions },
      { opcode: 'sequence', params: {}, children: elseInstructions }
    ];

    return {
      instruction: ifInstruction,
      mergeNodeId
    };
  }

  /**
   * Resolve the first merge node reachable from a branch entry point
   */
  private resolveBranchMergeNodeId(
    nodeId: string,
    flow: LogicFlow,
    seen: Set<string> = new Set<string>()
  ): string | undefined {
    if (seen.has(nodeId)) return undefined;
    seen.add(nodeId);

    const node = flow.nodes.find(n => n.id === nodeId);
    if (!node) return undefined;

    if (node.type === 'merge') {
      return node.id;
    }

    const outgoingEdges = flow.edges
      .filter(e => e.source === node.id)
      .sort((a, b) => {
        const aHandle = a.sourceHandle || '';
        const bHandle = b.sourceHandle || '';
        return aHandle.localeCompare(bHandle);
      });

    for (const edge of outgoingEdges) {
      const mergeNodeId = this.resolveBranchMergeNodeId(edge.target, flow, seen);
      if (mergeNodeId) {
        return mergeNodeId;
      }
    }

    return undefined;
  }

  /**
   * Special serialization for Repeat nodes that captures loop body as children
   */
  private serializeRepeatNode(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>
  ): Instruction {
    const baseInstructions = this.serializeNode(node);
    const loopInstruction = baseInstructions[0] || { opcode: 'repeat', params: {} };

    // Find loop body edge (connected to 'body' handle)
    const bodyEdge = flow.edges.find(e => e.source === node.id && e.sourceHandle === 'body');

    // Collect instructions for loop body
    const bodyInstructions: Instruction[] = [];

    if (bodyEdge) {
      const bodyNode = flow.nodes.find(n => n.id === bodyEdge.target);
      if (bodyNode) {
        this.collectLoopBodyInstructions(bodyNode, flow, visited, bodyInstructions, node.id);
      }
    }

    // Add children to the loop instruction
    if (bodyInstructions.length > 0) {
      loopInstruction.children = bodyInstructions;
    }

    return loopInstruction;
  }

  /**
   * Special serialization for Loop While nodes that captures loop body as children
   */
  private serializeLoopWhileNode(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>
  ): Instruction {
    const baseInstructions = this.serializeNode(node);
    const loopInstruction = baseInstructions[0] || { opcode: 'loop.while', params: {} };

    // Find loop body edge (connected to 'body' handle)
    const bodyEdge = flow.edges.find(e => e.source === node.id && e.sourceHandle === 'body');

    // Collect instructions for loop body
    const bodyInstructions: Instruction[] = [];

    if (bodyEdge) {
      const bodyNode = flow.nodes.find(n => n.id === bodyEdge.target);
      if (bodyNode) {
        this.collectLoopBodyInstructions(bodyNode, flow, visited, bodyInstructions, node.id);
      }
    }

    // Add children to the loop instruction
    if (bodyInstructions.length > 0) {
      loopInstruction.children = bodyInstructions;
    }

    return loopInstruction;
  }

  /**
   * Collect instructions for loop body until hitting the loop node again or a merge node
   */
  private collectLoopBodyInstructions(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>,
    instructions: Instruction[],
    loopNodeId: string
  ): void {
    // Stop if we return to the loop node itself (cycle detection)
    if (node.id === loopNodeId) {
      return;
    }

    // Stop at merge nodes that are connected to the loop's exit
    if (node.type === 'merge') {
      const isLoopExitMerge = flow.edges.some(
        e => e.source === loopNodeId && e.sourceHandle === 'exit' && e.target === node.id
      );
      if (isLoopExitMerge) {
        visited.add(node.id);
        return;
      }
    }

    if (visited.has(node.id)) return;
    visited.add(node.id);

    // Skip start nodes
    if (node.type === 'start') {
      this.collectLoopBodyOutputs(node, flow, visited, instructions, loopNodeId);
      return;
    }

    // Serialize this node
    const nodeInstructions = this.serializeNode(node);
    instructions.push(...nodeInstructions);

    // Continue collecting
    this.collectLoopBodyOutputs(node, flow, visited, instructions, loopNodeId);
  }

  /**
   * Collect outputs for loop body traversal
   */
  private collectLoopBodyOutputs(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>,
    instructions: Instruction[],
    loopNodeId: string
  ): void {
    const outgoingEdges = flow.edges.filter(e => e.source === node.id);

    outgoingEdges.sort((a, b) => {
      const aHandle = a.sourceHandle || '';
      const bHandle = b.sourceHandle || '';
      return aHandle.localeCompare(bHandle);
    });

    for (const edge of outgoingEdges) {
      const targetNode = flow.nodes.find(n => n.id === edge.target);
      if (targetNode) {
        this.collectLoopBodyInstructions(targetNode, flow, visited, instructions, loopNodeId);
      }
    }
  }

  /**
   * Collect instructions for a branch until hitting a merge node
   */
  private collectBranchInstructions(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>,
    instructions: Instruction[],
    stopMergeNodeId?: string
  ): string | undefined {
    // Stop at merge nodes - they're the branch terminator
    if (node.type === 'merge') {
      return node.id;
    }

    if (stopMergeNodeId && node.id === stopMergeNodeId) {
      return stopMergeNodeId;
    }

    if (visited.has(node.id)) return undefined;
    visited.add(node.id);

    // Skip start nodes
    if (node.type === 'start') {
      return this.collectBranchOutputs(node, flow, visited, instructions, stopMergeNodeId);
    }

    // Special handling for Repeat nodes - need to collect body as children
    if (node.type === 'repeat') {
      const repeatInstruction = this.serializeRepeatNode(node, flow, visited);
      instructions.push(repeatInstruction);
      // Continue collecting outputs (exit handle)
      return this.collectBranchOutputs(node, flow, visited, instructions, stopMergeNodeId);
    }

    // Special handling for Loop While nodes - need to collect body as children
    if (node.type === 'loop-while') {
      const loopInstruction = this.serializeLoopWhileNode(node, flow, visited);
      instructions.push(loopInstruction);
      // Continue collecting outputs (exit handle)
      return this.collectBranchOutputs(node, flow, visited, instructions, stopMergeNodeId);
    }

    // Serialize this node (normal flow)
    const nodeInstructions = this.serializeNode(node);
    instructions.push(...nodeInstructions);

    // Continue collecting
    return this.collectBranchOutputs(node, flow, visited, instructions, stopMergeNodeId);
  }

  /**
   * Collect outputs for branch traversal
   */
  private collectBranchOutputs(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>,
    instructions: Instruction[],
    stopMergeNodeId?: string
  ): string | undefined {
    const outgoingEdges = flow.edges.filter(e => e.source === node.id);

    outgoingEdges.sort((a, b) => {
      const aHandle = a.sourceHandle || '';
      const bHandle = b.sourceHandle || '';
      return aHandle.localeCompare(bHandle);
    });

    for (const edge of outgoingEdges) {
      const targetNode = flow.nodes.find(n => n.id === edge.target);
      if (targetNode) {
        const mergeNodeId = this.collectBranchInstructions(targetNode, flow, visited, instructions, stopMergeNodeId);
        if (mergeNodeId) {
          return mergeNodeId;
        }
      }
    }

    return undefined;
  }

  /**
   * Serialize a single node using its registered serializer
   */
  private serializeNode(node: FlowNode): Instruction[] {
    const nodeType = node.type || 'unknown';
    console.log(`[InstructionBuilder] Serializing node type: ${nodeType}`);
    const SerializerClass = pluginRegistry.getSerializer(nodeType);
    
    if (!SerializerClass) {
      console.warn(`[InstructionBuilder] No serializer found for node type: ${node.type}`);
      console.log(`[InstructionBuilder] Available serializers:`, Array.from(pluginRegistry.getAllNodeDefinitions().map(n => n.type)));
      return [{
        opcode: 'unknown',
        params: { type: node.type, data: node.data }
      }];
    }
    console.log(`[InstructionBuilder] Found serializer for ${nodeType}:`, SerializerClass.name);

    const serializer = new SerializerClass();
    
    if (!serializer.validate(node)) {
      console.warn(`Node validation failed: ${node.id}`);
    }

    return serializer.serialize(node);
  }

  /**
   * Traverse all outputs of a node
   */
  private traverseOutputs(
    node: FlowNode,
    flow: LogicFlow,
    visited: Set<string>,
    instructions: Instruction[]
  ): void {
    // Find outgoing edges
    const outgoingEdges = flow.edges.filter(e => e.source === node.id);

    // Sort by sourceHandle if present (for multi-output nodes)
    outgoingEdges.sort((a, b) => {
      const aHandle = a.sourceHandle || '';
      const bHandle = b.sourceHandle || '';
      return aHandle.localeCompare(bHandle);
    });

    for (const edge of outgoingEdges) {
      const targetNode = flow.nodes.find(n => n.id === edge.target);
      if (targetNode) {
        this.traverseNode(targetNode, flow, visited, instructions);
      }
    }
  }
}
