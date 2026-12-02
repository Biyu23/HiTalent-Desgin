import type { GetRowKey } from 'antd/es/table/interface';
import type { RowDragNode, RowDropPlacement, TableRowKey } from '../types/type';

/** 统一把 string | number 行 key 转为内部索引键，避免 DOM data-row-key 字符串化导致匹配失真。 */
export function toRowId(key: TableRowKey): string {
  return String(key);
}

/** 内部行树节点：在对外 RowDragNode 基础上补充子树高度、后代集合与路径信息。 */
export interface InternalRowDragNode<RecordType = Record<string, unknown>>
  extends RowDragNode<RecordType> {
  /** 归一化后的字符串 ID（与 dnd-kit id、DOM data-row-key 对齐）。 */
  id: string;
  /** 父节点归一化 ID；顶层节点为 null。 */
  parentId: string | null;
  /** 子节点总数（含多级后代，用于浮层展示整棵子树规模）。 */
  descendantCount: number;
  /** 当前节点作为子树时的最大深度（叶子为 1，有一层子节点为 2，用于精确校验 maxDepth）。 */
  subtreeHeight: number;
  /** 含自身在内的所有后代节点 ID 集合（O(1) 防成环与子树淡化判断）。 */
  descendantIds: ReadonlySet<string>;
  /** 从根节点到自身的归一化 ID 路径。 */
  path: readonly string[];
}

/** 行拖拽树索引快照。 */
export interface RowDragTree<RecordType = Record<string, unknown>> {
  nodes: ReadonlyMap<string, InternalRowDragNode<RecordType>>;
  /** 当前表格实际展开可见的行 ID 顺序（flat 模式仅含顶层行，tree 模式按展开态前序遍历）。 */
  visibleIds: readonly string[];
  /** 所有带子节点的原始 key 列表（供 defaultExpandAllRows 初始化展开态）。 */
  expandableKeys: readonly TableRowKey[];
}

/** 构造安全的 rowKey 读取函数，兼容属性名和函数两种 Antd 写法。 */
export function createRowKeyGetter<RecordType>(
  rowKey?: string | keyof RecordType | GetRowKey<RecordType>,
): (record: RecordType, index?: number) => TableRowKey | null {
  if (typeof rowKey === 'function') {
    return (record, index) => {
      const value = rowKey(record, index);
      return value === undefined || value === null ? null : value;
    };
  }
  const prop = (rowKey ?? 'key') as keyof RecordType;
  return (record) => {
    if (!record || typeof record !== 'object') return null;
    const value = record[prop] as unknown;
    return typeof value === 'string' || typeof value === 'number'
      ? value
      : null;
  };
}

/** 读取记录下的子节点数组；非数组或空数组均返回空数组。 */
export function getRowChildren<RecordType>(
  record: RecordType,
  childrenKey: string,
): readonly RecordType[] {
  if (!record || typeof record !== 'object') return [];
  const raw = (record as Record<string, unknown>)[childrenKey];
  return Array.isArray(raw) ? (raw as RecordType[]) : [];
}

/** 预先收集所有含子节点的行 key，供 defaultExpandAllRows 初始化展开态。 */
export function collectExpandableRowKeys<RecordType>(
  dataSource: readonly RecordType[],
  getRowKey: (record: RecordType, index?: number) => TableRowKey | null,
  childrenKey: string,
): TableRowKey[] {
  const keys: TableRowKey[] = [];
  const seen = new Set<string>();

  const visit = (list: readonly RecordType[]) => {
    list.forEach((record, index) => {
      const key = getRowKey(record, index);
      if (key === null) return;
      const id = toRowId(key);
      if (seen.has(id)) return;
      seen.add(id);
      const children = getRowChildren(record, childrenKey);
      if (children.length) {
        keys.push(key);
        visit(children);
      }
    });
  };

  visit(dataSource);
  return keys;
}

/**
 * 构建行拖拽树索引：
 * - 遇到缺失或重复 key 的记录自动跳过，避免污染索引；
 * - 同步计算每个节点的 `depth`、`subtreeHeight`、`descendantIds` 与当前展开可见行 `visibleIds`。
 */
export function buildRowDragTree<RecordType>(params: {
  dataSource: readonly RecordType[];
  getRowKey: (record: RecordType, index?: number) => TableRowKey | null;
  childrenKey: string;
  treeMode: boolean;
  expandedIdSet: ReadonlySet<string>;
}): RowDragTree<RecordType> {
  const { dataSource, getRowKey, childrenKey, treeMode, expandedIdSet } =
    params;
  const nodes = new Map<string, InternalRowDragNode<RecordType>>();
  const visibleIds: string[] = [];
  const expandableKeys: TableRowKey[] = [];

  const visit = (
    list: readonly RecordType[],
    parentKey: TableRowKey | null,
    parentId: string | null,
    depth: number,
    parentPath: readonly string[],
    parentVisible: boolean,
  ): { maxHeight: number; ids: string[] } => {
    let maxHeight = 0;
    const collectedIds: string[] = [];

    list.forEach((record, index) => {
      const key = getRowKey(record, index);
      if (key === null) return;
      const id = toRowId(key);
      // 防止脏数据存在重复 key 时产生覆盖或死循环。
      if (nodes.has(id)) return;

      const children = getRowChildren(record, childrenKey);
      const hasChildren = children.length > 0;
      const path = [...parentPath, id];

      if (parentVisible && (treeMode || depth === 1)) {
        visibleIds.push(id);
      }
      if (hasChildren) {
        expandableKeys.push(key);
      }

      // 先占位写入，待递归返回后再补齐子树高度与后代集合，保证前置访问顺序与表格渲染一致。
      const placeholder: InternalRowDragNode<RecordType> = {
        id,
        key,
        record,
        parentKey,
        parentId,
        depth,
        index,
        hasChildren,
        descendantCount: 0,
        subtreeHeight: 1,
        descendantIds: new Set([id]),
        path,
      };
      nodes.set(id, placeholder);

      let subtreeHeight = 1;
      const descendantIds = new Set<string>([id]);
      if (hasChildren) {
        const childVisible = parentVisible && treeMode && expandedIdSet.has(id);
        const childStats = visit(
          children,
          key,
          id,
          depth + 1,
          path,
          childVisible,
        );
        subtreeHeight = 1 + childStats.maxHeight;
        childStats.ids.forEach((childId) => descendantIds.add(childId));
      }

      nodes.set(id, {
        ...placeholder,
        descendantCount: descendantIds.size - 1,
        subtreeHeight,
        descendantIds,
      });

      if (subtreeHeight > maxHeight) maxHeight = subtreeHeight;
      descendantIds.forEach((descId) => collectedIds.push(descId));
    });

    return { maxHeight, ids: collectedIds };
  };

  visit(dataSource, null, null, 1, [], true);

  return { nodes, visibleIds, expandableKeys };
}

/** 不可变移除指定 id 节点（连同其完整子树），仅沿路径浅拷贝，空子节点数组清理为省略字段。 */
function removeRecordById<RecordType>(
  list: readonly RecordType[],
  targetId: string,
  getRowKey: (record: RecordType, index?: number) => TableRowKey | null,
  childrenKey: string,
): { nextList: RecordType[]; removed: RecordType | null } {
  for (let i = 0; i < list.length; i += 1) {
    const record = list[i];
    const key = getRowKey(record, i);
    if (key !== null && toRowId(key) === targetId) {
      const nextList = [...list];
      nextList.splice(i, 1);
      return { nextList, removed: record };
    }
    const children = getRowChildren(record, childrenKey);
    if (children.length) {
      const childResult = removeRecordById(
        children,
        targetId,
        getRowKey,
        childrenKey,
      );
      if (childResult.removed !== null) {
        const nextList = [...list];
        const cloned = { ...(record as Record<string, unknown>) };
        // 子数组清空后移除该字段，避免 Antd 仍渲染无效的展开按钮。
        if (childResult.nextList.length > 0) {
          cloned[childrenKey] = childResult.nextList;
        } else {
          delete cloned[childrenKey];
        }
        nextList[i] = cloned as RecordType;
        return { nextList, removed: childResult.removed };
      }
    }
  }
  return { nextList: list as RecordType[], removed: null };
}

/** 不可变将节点插入到目标节点的 before / after / inside 位置，仅浅拷贝插入路径。 */
function insertRecordAtTarget<RecordType>(
  list: readonly RecordType[],
  targetId: string,
  movedRecord: RecordType,
  placement: RowDropPlacement,
  getRowKey: (record: RecordType, index?: number) => TableRowKey | null,
  childrenKey: string,
): { nextList: RecordType[]; inserted: boolean } {
  for (let i = 0; i < list.length; i += 1) {
    const record = list[i];
    const key = getRowKey(record, i);
    if (key !== null && toRowId(key) === targetId) {
      const nextList = [...list];
      if (placement === 'inside') {
        const currentChildren = getRowChildren(record, childrenKey);
        nextList[i] = {
          ...(record as Record<string, unknown>),
          [childrenKey]: [...currentChildren, movedRecord],
        } as RecordType;
      } else {
        const insertIndex = placement === 'before' ? i : i + 1;
        nextList.splice(insertIndex, 0, movedRecord);
      }
      return { nextList, inserted: true };
    }

    const children = getRowChildren(record, childrenKey);
    if (children.length) {
      const childResult = insertRecordAtTarget(
        children,
        targetId,
        movedRecord,
        placement,
        getRowKey,
        childrenKey,
      );
      if (childResult.inserted) {
        const nextList = [...list];
        nextList[i] = {
          ...(record as Record<string, unknown>),
          [childrenKey]: childResult.nextList,
        } as RecordType;
        return { nextList, inserted: true };
      }
    }
  }
  return { nextList: list as RecordType[], inserted: false };
}

/**
 * 不可变执行行/子树移动，返回下一份数据源及是否真正发生变化：
 * - 若目标位置与源位置完全等价（例如拖到紧邻下一行的 before），提前返回 `changed: false`；
 * - 整个过程不修改原始 `dataSource` 与任何节点引用，仅浅拷贝变动路径。
 */
export function applyRowDrop<RecordType>(params: {
  dataSource: readonly RecordType[];
  tree: RowDragTree<RecordType>;
  sourceId: string;
  targetId: string;
  placement: RowDropPlacement;
  getRowKey: (record: RecordType, index?: number) => TableRowKey | null;
  childrenKey: string;
}): { nextDataSource: RecordType[]; changed: boolean } {
  const {
    dataSource,
    tree,
    sourceId,
    targetId,
    placement,
    getRowKey,
    childrenKey,
  } = params;
  const source = tree.nodes.get(sourceId);
  const target = tree.nodes.get(targetId);
  if (
    !source ||
    !target ||
    source.id === target.id ||
    source.descendantIds.has(target.id)
  ) {
    return { nextDataSource: [...dataSource], changed: false };
  }

  // 无效位移提前早退：避免原地放下误触发 onRowDragEnd。
  if (placement !== 'inside' && source.parentId === target.parentId) {
    if (
      (placement === 'before' && source.index === target.index - 1) ||
      (placement === 'after' && source.index === target.index + 1)
    ) {
      return { nextDataSource: [...dataSource], changed: false };
    }
  }
  if (placement === 'inside' && source.parentId === target.id) {
    const targetChildren = getRowChildren(target.record, childrenKey);
    if (source.index === targetChildren.length - 1) {
      return { nextDataSource: [...dataSource], changed: false };
    }
  }

  const removedResult = removeRecordById(
    dataSource,
    sourceId,
    getRowKey,
    childrenKey,
  );
  if (removedResult.removed === null) {
    return { nextDataSource: [...dataSource], changed: false };
  }

  const insertedResult = insertRecordAtTarget(
    removedResult.nextList,
    targetId,
    removedResult.removed,
    placement,
    getRowKey,
    childrenKey,
  );
  if (!insertedResult.inserted) {
    return { nextDataSource: [...dataSource], changed: false };
  }

  return { nextDataSource: insertedResult.nextList, changed: true };
}
