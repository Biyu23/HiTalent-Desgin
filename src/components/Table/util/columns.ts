import type { Breakpoint } from 'antd';
import type { ColumnsType, ColumnType } from 'antd/es/table';
import type {
  ColumnMeta,
  HeaderCellInteraction,
  TableColumn,
  TableColumnGroup,
  TableLeafColumn,
} from '../types/column';
import type {
  ColumnDragNode,
  TableColumnKey,
  TableColumnState,
  TableColumnStateItem,
} from '../types/type';

/** 内部列树节点：在对外 ColumnDragNode 基础上补充换位与状态更新所需的索引信息。 */
export interface InternalColumnDragNode<RecordType = Record<string, unknown>>
  extends ColumnDragNode<RecordType> {
  /** 原始 columns 定义中的默认父分组 key（顶层为 null）。 */
  defaultParentKey: TableColumnKey | null;
  /** 节点自身是否被固定、显式锁定或继承了父组的位置锁。 */
  positionLocked: boolean;
  /** 在当前显示顺序中，经过此节点前、后的锁定叶子列数。 */
  locksBefore: number;
  locksAfter: number;
  /**
   * 仅同层连续非固定叶子列分段编号（用于 same-group 模式，避免叶子列越过中间分组）。
   */
  leafSegment: number;
  /**
   * 同级非固定节点（含父分组与叶子列）分段编号（用于 sibling / tree 模式，按固定列分段）。
   */
  siblingSegment: number;
  /** 当前节点覆盖的所有可见叶子列 key（按渲染从左到右顺序；叶子列自身为 [key]）。 */
  leafKeys: readonly TableColumnKey[];
  /** 当前节点及其所有可见后代节点 key（含自身，用于整组视觉同步滑动与防成环校验）。 */
  descendantKeys: readonly TableColumnKey[];
  /** 同父分组下的所有可见兄弟节点 key（按渲染从左到右顺序）。 */
  siblingKeys: readonly TableColumnKey[];
}

/** 当前渲染表头的列树索引，供规则判定、实时换位与状态提交共用。 */
export interface ColumnDragTree<RecordType = Record<string, unknown>> {
  nodes: ReadonlyMap<TableColumnKey, InternalColumnDragNode<RecordType>>;
  /** 所有参与 SortableContext 注册的非固定节点 key（含可拖父分组与叶子列）。 */
  sortableKeys: readonly TableColumnKey[];
  /** 拖拽提交与表格渲染共用的叶子列顺序。 */
  visibleLeafColumns: readonly VisibleLeafColumn<RecordType>[];
}

/** 是否为分组列（以 children 数组区分）。 */
export function isColumnGroup<RecordType>(
  column: TableColumn<RecordType>,
): column is TableColumnGroup<RecordType> {
  return Array.isArray((column as TableColumnGroup<RecordType>).children);
}

/** 为分组列生成稳定 key：优先使用业务传入 key，缺省时按原始路径兜底。 */
export function resolveGroupKey<RecordType>(
  column: TableColumnGroup<RecordType>,
  parentPath: string,
  index: number,
): TableColumnKey {
  if (column.key !== undefined && String(column.key).length > 0) {
    return String(column.key);
  }
  return `__group__${parentPath}/${index}`;
}

/** 收集可参与增强的叶子列，继承分组固定属性并排除业务隐藏列。 */
export function collectColumnMeta<RecordType>(
  columns: readonly TableColumn<RecordType>[],
): ColumnMeta<RecordType>[] {
  const result: ColumnMeta<RecordType>[] = [];

  const visit = (
    items: readonly TableColumn<RecordType>[],
    parentPath: readonly number[],
    parentKey: TableColumnKey | null,
    inheritedFixed?: TableLeafColumn<RecordType>['fixed'],
  ) => {
    items.forEach((column, index) => {
      // 业务侧隐藏的列不参与列状态管理，分组隐藏同样向下生效。
      if (column.hidden) return;
      const fixed = column.fixed ?? inheritedFixed;
      if (isColumnGroup(column)) {
        const groupKey = resolveGroupKey(
          column,
          parentPath.length ? `/${parentPath.join('/')}` : '',
          index,
        );
        visit(column.children, [...parentPath, index], groupKey, fixed);
        return;
      }
      result.push({
        key: column.key,
        column: { ...column, fixed },
        groupPath: parentPath.join('.'),
        hideable: column.hideable !== false,
        resizable: column.resizable !== false,
        defaultParentKey: parentKey,
      });
    });
  };
  visit(columns, [], null);
  return result;
}

/** 收集原始列定义中所有未隐藏分组列的 key，用于校验状态里的 parentKey。 */
export function collectColumnGroupKeys<RecordType>(
  columns: readonly TableColumn<RecordType>[],
): Set<TableColumnKey> {
  const keys = new Set<TableColumnKey>();

  const visit = (
    items: readonly TableColumn<RecordType>[],
    parentPath: string,
  ) => {
    items.forEach((column, index) => {
      if (column.hidden || !isColumnGroup(column)) return;
      const groupKey = resolveGroupKey(column, parentPath, index);
      keys.add(groupKey);
      visit(column.children, `${parentPath}/${index}`);
    });
  };

  visit(columns, '');
  return keys;
}

/**
 * 状态输入边界：剔除失效键、重复项与无效宽度/父分组，并补齐新增列。
 * 保持第 3 参数可选，以兼容旧 Table 的 2 参调用。
 */
export function normalizeColumnState<RecordType>(
  meta: readonly ColumnMeta<RecordType>[],
  state?: TableColumnState,
  validGroupKeys?: ReadonlySet<TableColumnKey>,
): TableColumnStateItem[] {
  const remainingColumns = new Map<TableColumnKey, ColumnMeta<RecordType>>();
  for (const column of meta) {
    remainingColumns.set(column.key, column);
  }

  const normalized: TableColumnStateItem[] = [];
  state?.forEach((item) => {
    const columnMeta = remainingColumns.get(item.key);
    if (!columnMeta) return;
    remainingColumns.delete(item.key);
    const width =
      typeof item.width === 'number' &&
      Number.isFinite(item.width) &&
      item.width >= 0
        ? item.width
        : undefined;
    // parentKey 允许为 null（顶层）或存在于当前分组集合中的 key。
    const hasValidParentKey =
      item.parentKey === null ||
      (typeof item.parentKey === 'string' &&
        (!validGroupKeys || validGroupKeys.has(item.parentKey)));
    normalized.push({
      key: item.key,
      visible: columnMeta.hideable ? item.visible !== false : true,
      ...(width === undefined ? {} : { width }),
      ...(hasValidParentKey ? { parentKey: item.parentKey } : {}),
    });
  });

  for (const key of remainingColumns.keys()) {
    normalized.push({ key, visible: true });
  }

  return normalized;
}

interface GroupDefinition<RecordType> {
  key: TableColumnKey;
  column: TableColumnGroup<RecordType>;
  defaultParentKey: TableColumnKey | null;
  fixed?: ColumnType<RecordType>['fixed'];
  lockPosition: boolean;
  childGroupKeys: TableColumnKey[];
}

interface LeafDefinition<RecordType> {
  key: TableColumnKey;
  column: TableLeafColumn<RecordType>;
  defaultParentKey: TableColumnKey | null;
  ownFixed?: ColumnType<RecordType>['fixed'];
}

interface BuiltNode<RecordType> {
  key: TableColumnKey;
  type: 'leaf' | 'group';
  order: number;
  parentKey: TableColumnKey | null;
  defaultParentKey: TableColumnKey | null;
  depth: number;
  fixed: boolean;
  positionLocked: boolean;
  children?: BuiltNode<RecordType>[];
  sourceColumn: TableColumn<RecordType>;
  antdColumn: ColumnsType<RecordType>[number];
  leafKeys: TableColumnKey[];
  descendantKeys: TableColumnKey[];
}

/** 最终生效且按从左到右视觉顺序排列的可见叶子列描述（供汇总栏精确对齐）。 */
export interface VisibleLeafColumn<RecordType = Record<string, unknown>> {
  key: TableColumnKey;
  column: TableLeafColumn<RecordType>;
  fixed: boolean;
}

/**
 * 按列状态重建 Antd 渲染列树，并同步产出列拖拽树索引与可见叶子列顺序：
 * 1. 支持叶子列通过 `state[i].parentKey` 动态移入其他分组或提升至顶层；
 * 2. 支持父分组按可见子列最小 order 自动排序（配合块移动即可实现父分组互换）；
 * 3. 为表头分组单元格和叶子单元格注入 `columnInteraction`，为非固定表体单元格注入 `columnDragKey`；
 * 4. 产出最终视觉顺序的 `visibleLeafColumns`，供汇总栏自动对齐列序、显隐与固定态。
 */
export function buildProcessedColumns<RecordType>(
  columns: readonly TableColumn<RecordType>[],
  state: TableColumnState,
  screens?: Partial<Record<Breakpoint, boolean>>,
): {
  antdColumns: ColumnsType<RecordType>;
  dragTree: ColumnDragTree<RecordType>;
  visibleLeafColumns: VisibleLeafColumn<RecordType>[];
} {
  const byKey = new Map(
    state.map((item, order) => [item.key, { ...item, order }]),
  );

  // 第一遍：从原始 columns 收集未隐藏的分组定义与叶子定义。
  const groupDefs = new Map<TableColumnKey, GroupDefinition<RecordType>>();
  const leafDefs = new Map<TableColumnKey, LeafDefinition<RecordType>>();
  const rootGroupKeys: TableColumnKey[] = [];

  const collectDefs = (
    items: readonly TableColumn<RecordType>[],
    parentPath: string,
    parentKey: TableColumnKey | null,
    inheritedFixed?: ColumnType<RecordType>['fixed'],
    parentLocked = false,
  ) => {
    items.forEach((column, index) => {
      if (column.hidden) return;
      const fixed = column.fixed ?? inheritedFixed;
      if (isColumnGroup(column)) {
        const groupKey = resolveGroupKey(column, parentPath, index);
        const lockPosition = parentLocked || column.lockPosition === true;
        groupDefs.set(groupKey, {
          key: groupKey,
          column,
          defaultParentKey: parentKey,
          fixed,
          lockPosition,
          childGroupKeys: [],
        });
        if (parentKey === null) {
          rootGroupKeys.push(groupKey);
        } else {
          groupDefs.get(parentKey)?.childGroupKeys.push(groupKey);
        }
        collectDefs(
          column.children,
          `${parentPath}/${index}`,
          groupKey,
          fixed,
          lockPosition,
        );
        return;
      }
      leafDefs.set(column.key, {
        key: column.key,
        column,
        defaultParentKey: parentKey,
        ownFixed: column.fixed,
      });
    });
  };
  collectDefs(columns, '', null);

  // 先按保存的布局挂载叶子列，再从实际所在的分组继承位置锁。
  const leavesByParent = new Map<
    TableColumnKey | null,
    LeafDefinition<RecordType>[]
  >();
  leafDefs.forEach((leaf) => {
    const item = byKey.get(leaf.key);
    if (!item || item.visible === false) return;
    let effectiveParent = leaf.defaultParentKey;
    if (item.parentKey === null) effectiveParent = null;
    else if (item.parentKey !== undefined && groupDefs.has(item.parentKey)) {
      effectiveParent = item.parentKey;
    }
    const bucket = leavesByParent.get(effectiveParent);
    if (bucket) bucket.push(leaf);
    else leavesByParent.set(effectiveParent, [leaf]);
  });

  // 按列状态组装可见节点，每个分组的位置取决于其最靠前的子列。
  const buildLevel = (
    parentKey: TableColumnKey | null,
    childGroupKeys: readonly TableColumnKey[],
    depth: number,
  ): BuiltNode<RecordType>[] => {
    const built: BuiltNode<RecordType>[] = [];

    childGroupKeys.forEach((groupKey) => {
      const groupDef = groupDefs.get(groupKey)!;
      const children = buildLevel(groupKey, groupDef.childGroupKeys, depth + 1);
      if (!children.length) return;
      const { onHeaderCell, ...restGroup } = groupDef.column;
      delete restGroup.lockPosition;
      const interaction: HeaderCellInteraction = {
        key: groupKey,
        type: 'group',
        parentKey,
        fixed: Boolean(groupDef.fixed),
        resizable: false,
      };
      built.push({
        key: groupKey,
        type: 'group',
        order: children[0].order,
        parentKey,
        defaultParentKey: groupDef.defaultParentKey,
        depth,
        fixed: Boolean(groupDef.fixed),
        positionLocked: Boolean(groupDef.fixed || groupDef.lockPosition),
        children,
        sourceColumn: groupDef.column,
        antdColumn: {
          ...restGroup,
          key: groupKey,
          fixed: groupDef.fixed,
          children: children.map((child) => child.antdColumn),
          onHeaderCell: (antdColumn) => ({
            ...onHeaderCell?.(antdColumn),
            columnInteraction: interaction,
          }),
        },
        leafKeys: children.flatMap((child) => child.leafKeys),
        descendantKeys: [
          groupKey,
          ...children.flatMap((child) => child.descendantKeys),
        ],
      });
    });

    const parent = parentKey === null ? undefined : groupDefs.get(parentKey);
    (leavesByParent.get(parentKey) ?? []).forEach((leaf) => {
      const item = byKey.get(leaf.key)!;
      const fixed = leaf.ownFixed ?? parent?.fixed;
      const positionLocked = Boolean(
        fixed || parent?.lockPosition || leaf.column.lockPosition,
      );
      const { resizable, onHeaderCell, onCell, ...restLeaf } = leaf.column;
      delete restLeaf.hideable;
      delete restLeaf.lockPosition;
      delete restLeaf.summary;
      const interaction: HeaderCellInteraction = {
        key: leaf.key,
        type: 'leaf',
        parentKey,
        fixed: Boolean(fixed),
        resizable: resizable !== false,
        minWidth: leaf.column.minWidth,
      };
      built.push({
        key: leaf.key,
        type: 'leaf',
        order: item.order,
        parentKey,
        defaultParentKey: leaf.defaultParentKey,
        depth,
        fixed: Boolean(fixed),
        positionLocked,
        sourceColumn: leaf.column,
        antdColumn: {
          ...restLeaf,
          fixed,
          width: item.width ?? leaf.column.width,
          onHeaderCell: (antdColumn) => ({
            ...onHeaderCell?.(antdColumn),
            columnInteraction: interaction,
          }),
          onCell: (record, rowIndex) => ({
            ...onCell?.(record, rowIndex),
            columnDragKey: positionLocked ? undefined : leaf.key,
          }),
        },
        leafKeys: [leaf.key],
        descendantKeys: [leaf.key],
      });
    });

    return built.sort((left, right) => left.order - right.order);
  };

  // Antd 只按断点筛选最终的顶层列，跨组移动后也以当前层级为准。
  const rootNodes = buildLevel(null, rootGroupKeys, 1).filter(
    ({ antdColumn }) => {
      if (!screens || !antdColumn.responsive) return true;
      const visible = antdColumn.responsive.some((point) => screens[point]);
      // 本次渲染已完成筛选，避免 Antd 使用另一份断点快照再次过滤。
      delete antdColumn.responsive;
      return visible;
    },
  );
  const nodes = new Map<TableColumnKey, InternalColumnDragNode<RecordType>>();
  const sortableKeys: TableColumnKey[] = [];
  const visibleLeafColumns: VisibleLeafColumn<RecordType>[] = [];
  let lockedLeafCount = 0;

  // 按显示顺序记录落点两侧的锁定列数，拖动时即可直接判断是否跨过锁定列。
  const indexLevel = (siblings: BuiltNode<RecordType>[]) => {
    const siblingKeys = siblings.map((entry) => entry.key);
    let leafSegment = 0;
    let siblingSegment = 0;

    siblings.forEach((entry) => {
      const locksBefore = lockedLeafCount;
      if (entry.children) {
        indexLevel(entry.children);
      } else {
        if (entry.positionLocked) lockedLeafCount += 1;
        visibleLeafColumns.push({
          key: entry.key,
          column: entry.sourceColumn as TableLeafColumn<RecordType>,
          fixed: entry.fixed,
        });
      }
      nodes.set(entry.key, {
        key: entry.key,
        type: entry.type,
        parentKey: entry.parentKey,
        defaultParentKey: entry.defaultParentKey,
        depth: entry.depth,
        fixed: entry.fixed,
        positionLocked: entry.positionLocked,
        locksBefore,
        locksAfter: lockedLeafCount,
        column: entry.sourceColumn,
        leafSegment,
        siblingSegment,
        leafKeys: entry.leafKeys,
        descendantKeys: entry.descendantKeys,
        siblingKeys,
      });

      if (!entry.fixed) {
        sortableKeys.push(entry.key);
      }

      if (entry.positionLocked) siblingSegment += 1;
      if (entry.positionLocked || entry.type === 'group') leafSegment += 1;
    });
  };
  indexLevel(rootNodes);

  return {
    antdColumns: rootNodes.map((node) => node.antdColumn),
    dragTree: {
      nodes,
      sortableKeys,
      visibleLeafColumns,
    },
    visibleLeafColumns,
  };
}

/** 按列状态构造 Antd 列树；分组跟随排在最前面的可见子列。 */
export function processColumns<RecordType>(
  columns: readonly TableColumn<RecordType>[],
  state: TableColumnState,
): ColumnsType<RecordType> {
  return buildProcessedColumns(columns, state).antdColumns;
}
