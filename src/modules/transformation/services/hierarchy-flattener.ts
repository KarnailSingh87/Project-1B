export interface HierarchyRawNode {
  nodeId: string;
  nodeName: string;
  parentId?: string | null;
  nodeType?: string;
  metadata?: Record<string, unknown>;
}

export interface FlattenedHierarchyNode {
  nodeId: string;
  nodeName: string;
  parentId: string | null;
  level: number;
  pathString: string;
  pathIds: string[];
  isRoot: boolean;
  isLeaf: boolean;
  hasMissingParent: boolean;
  isCircularDetached: boolean;
  depthCapped: boolean;
  level1Id?: string;
  level2Id?: string;
  level3Id?: string;
  level4Id?: string;
  level5Id?: string;
}

export interface HierarchyFlattenOptions {
  maxDepth?: number;
  rootIdentifier?: string;
  virtualRootName?: string;
}

export class HierarchyFlattenerService {
  private readonly defaultMaxDepth = 10;

  /**
   * Flattens parent-child hierarchy tree into denormalized tabular node records.
   */
  public flattenHierarchy(
    rawNodes: HierarchyRawNode[],
    options: HierarchyFlattenOptions = {}
  ): FlattenedHierarchyNode[] {
    const maxDepth = options.maxDepth || this.defaultMaxDepth;
    const nodeMap = new Map<string, HierarchyRawNode>();
    const childrenMap = new Map<string, string[]>();

    // 1. Index all raw nodes
    for (const node of rawNodes) {
      nodeMap.set(node.nodeId, node);
      if (!childrenMap.has(node.nodeId)) {
        childrenMap.set(node.nodeId, []);
      }
    }

    // 2. Identify roots and build children adjacency list, detecting missing parents
    const rootNodeIds: string[] = [];
    const orphanNodeIds: string[] = [];

    for (const node of rawNodes) {
      const parentId = node.parentId?.trim();

      if (!parentId || parentId === '' || parentId === node.nodeId) {
        rootNodeIds.push(node.nodeId);
      } else if (nodeMap.has(parentId)) {
        childrenMap.get(parentId)!.push(node.nodeId);
      } else {
        // Missing parent (Orphan)
        orphanNodeIds.push(node.nodeId);
      }
    }

    const results: FlattenedHierarchyNode[] = [];
    const globalVisited = new Set<string>();

    // 3. Helper traversal function with cycle detection & depth capping
    const traverse = (
      currentId: string,
      currentLevel: number,
      ancestorIds: string[],
      ancestorNames: string[]
    ) => {
      const node = nodeMap.get(currentId)!;
      const isCycle = ancestorIds.includes(currentId);

      if (isCycle) {
        // Break cycle and emit detached node
        results.push({
          nodeId: currentId,
          nodeName: `${node.nodeName} [CIRCULAR_LOOP_BROKEN]`,
          parentId: '_CIRCULAR_CONTAINER_',
          level: currentLevel,
          pathString: `/_CIRCULAR_CONTAINER_/${node.nodeId}`,
          pathIds: ['_CIRCULAR_CONTAINER_', node.nodeId],
          isRoot: false,
          isLeaf: true,
          hasMissingParent: false,
          isCircularDetached: true,
          depthCapped: false
        });
        return;
      }

      globalVisited.add(currentId);

      const pathIds = [...ancestorIds, node.nodeId];
      const pathNames = [...ancestorNames, node.nodeName];
      const pathString = '/' + pathNames.join('/');

      const isCapped = currentLevel >= maxDepth;
      const directChildren = isCapped ? [] : childrenMap.get(currentId) || [];
      const isLeaf = directChildren.length === 0;

      const flattened: FlattenedHierarchyNode = {
        nodeId: node.nodeId,
        nodeName: node.nodeName,
        parentId: node.parentId || null,
        level: currentLevel,
        pathString,
        pathIds,
        isRoot: currentLevel === 1,
        isLeaf,
        hasMissingParent: false,
        isCircularDetached: false,
        depthCapped: isCapped,
        level1Id: pathIds[0],
        level2Id: pathIds[1],
        level3Id: pathIds[2],
        level4Id: pathIds[3],
        level5Id: pathIds[4]
      };

      results.push(flattened);

      if (!isCapped) {
        for (const childId of directChildren) {
          traverse(childId, currentLevel + 1, pathIds, pathNames);
        }
      }
    };

    // 4. Process from identified roots
    for (const rootId of rootNodeIds) {
      traverse(rootId, 1, [], []);
    }

    // 5. Process orphan nodes re-parented to _UNASSIGNED_
    for (const orphanId of orphanNodeIds) {
      const orphanNode = nodeMap.get(orphanId)!;
      results.push({
        nodeId: orphanNode.nodeId,
        nodeName: orphanNode.nodeName,
        parentId: '_UNASSIGNED_',
        level: 2,
        pathString: `/_UNASSIGNED_/${orphanNode.nodeName}`,
        pathIds: ['_UNASSIGNED_', orphanNode.nodeId],
        isRoot: false,
        isLeaf: (childrenMap.get(orphanId) || []).length === 0,
        hasMissingParent: true,
        isCircularDetached: false,
        depthCapped: false,
        level1Id: '_UNASSIGNED_',
        level2Id: orphanNode.nodeId
      });
    }

    return results;
  }
}

export const hierarchyFlattener = new HierarchyFlattenerService();
