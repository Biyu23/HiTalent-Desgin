import type { ClientRect } from '@dnd-kit/core';
import type {
  ColumnDragMode,
  ColumnDragNode,
  ColumnDragOptions,
  ColumnDropContext,
  ColumnDropPlacement,
  TableColumnKey,
} from '../types/type';
import type { ColumnDragTree, InternalColumnDragNode } from '../util/columns';

/** 归一化后的列拖拽配置（补齐所有默认值，便于各子模块统一消费）。 */
export interface NormalizedColumnDragOptions<
  RecordType = Record<string, unknown>,
> {
  enabled: boolean;
  mode: ColumnDragMode;
  maxDepth: number;
  allowEmptyGroup: boolean;
  canDrag?: (node: ColumnDragNode<RecordType>) => boolean;
  canDrop?: (context: ColumnDropContext<RecordType>) => boolean;
  onDragEnd?: (context: ColumnDropContext<RecordType>) => void;
}

/** 当前鼠标解析出的有效落点意图。 */
export interface ResolvedColumnDrop<RecordType = Record<string, unknown>> {
  source: InternalColumnDragNode<RecordType>;
  target: InternalColumnDragNode<RecordType>;
  placement: ColumnDropPlacement;
}

/** 支持 inside 移入分组时的左右边界热区占比（左 25% before / 中 50% inside / 右 25% after）。 */
const INSIDE_EDGE_RATIO = 0.25;

/** 将 boolean | ColumnDragOptions 归一化为内部配置。 */
export function normalizeColumnDragOptions<RecordType>(
  option?: boolean | ColumnDragOptions<RecordType>,
): NormalizedColumnDragOptions<RecordType> {
  if (!option) {
    return {
      enabled: false,
      mode: 'same-group',
      maxDepth: Number.POSITIVE_INFINITY,
      allowEmptyGroup: false,
    };
  }
  if (option === true) {
    return {
      enabled: true,
      mode: 'same-group',
      maxDepth: Number.POSITIVE_INFINITY,
      allowEmptyGroup: false,
    };
  }
  return {
    enabled: true,
    mode: option.mode ?? 'same-group',
    maxDepth:
      typeof option.maxDepth === 'number' && option.maxDepth >= 1
        ? option.maxDepth
        : Number.POSITIVE_INFINITY,
    allowEmptyGroup: option.allowEmptyGroup === true,
    canDrag: option.canDrag,
    canDrop: option.canDrop,
    onDragEnd: option.onDragEnd,
  };
}

/** 剥离内部索引字段，构造交给业务钩子（canDrag / canDrop / onDragEnd）的干净节点对象。 */
export function toPublicDragNode<RecordType>(
  node: InternalColumnDragNode<RecordType>,
): ColumnDragNode<RecordType> {
  return {
    key: node.key,
    type: node.type,
    parentKey: node.parentKey,
    depth: node.depth,
    fixed: node.fixed,
    column: node.column,
  };
}

/**
 * 判断某个表头节点是否允许发起拖拽：
 * 1. 内置约束：启用拖拽后，只有不含锁定叶子列的节点可以整块移动；
 * 2. 预设 mode：`same-group` 模式仅叶子列可拖，`sibling` / `tree` 模式允许父分组列一起拖；
 * 3. 业务钩子：`options.canDrag` 最终裁决。
 */
export function canStartColumnDrag<RecordType>(
  node: InternalColumnDragNode<RecordType> | undefined,
  options: NormalizedColumnDragOptions<RecordType>,
): boolean {
  if (!options.enabled || !node) return false;
  if (node.positionLocked || node.locksBefore !== node.locksAfter) return false;
  if (options.mode === 'same-group' && node.type !== 'leaf') return false;
  if (options.canDrag && !options.canDrag(toPublicDragNode(node))) return false;
  return true;
}

/**
 * 判断 `source` 能否以指定 `placement` 落到 `target`：
 * 按「内置硬约束 → 预设 mode 规则 → 业务 canDrop」三层依次校验。
 */
export function canDropColumn<RecordType>(
  source: InternalColumnDragNode<RecordType>,
  target: InternalColumnDragNode<RecordType>,
  placement: ColumnDropPlacement,
  tree: ColumnDragTree<RecordType>,
  options: NormalizedColumnDragOptions<RecordType>,
): boolean {
  // === 第一层：组件内置硬约束（不可绕过，保证树结构与 Antd 渲染始终合法） ===
  if (source.key === target.key) return false;
  if (source.positionLocked || target.positionLocked) return false;
  if (source.locksBefore !== source.locksAfter) return false;
  // before 插在目标开头，after 和 inside 插在末尾，两侧经过的锁定列数必须相同。
  const locksAtDrop =
    placement === 'before' ? target.locksBefore : target.locksAfter;
  if (source.locksBefore !== locksAtDrop) return false;
  // 禁止把父分组拖到自身后代节点上，防止成环。
  if (source.descendantKeys.includes(target.key)) return false;

  if (placement === 'inside') {
    // Antd 叶子列无法携带子列；分组本身不在 TableColumnState 中维护独立 parentKey，
    // 因此 inside 仅支持把叶子列移入已有分组列。
    if (source.type !== 'leaf' || target.type !== 'group') return false;
    // 已经在该分组下的叶子列无需再次 inside 移入（可直接同组 before / after 换位）。
    if (source.parentKey === target.key) return false;
    // 嵌套深度限制：移入后叶子列位于 target.depth + 1 层。
    if (target.depth + 1 > options.maxDepth) return false;
  } else {
    // before / after 落点校验：
    if (source.type === 'group') {
      // 父分组仅允许在同级非固定兄弟间整块互换，不改变自身父分组归属。
      if (
        source.parentKey !== target.parentKey ||
        source.siblingSegment !== target.siblingSegment
      ) {
        return false;
      }
    } else if (target.depth > options.maxDepth) {
      return false;
    }
  }

  // 若发生跨分组移出，检查源分组是否会被拖空。
  const nextParentKey = placement === 'inside' ? target.key : target.parentKey;
  if (
    source.type === 'leaf' &&
    source.parentKey !== null &&
    source.parentKey !== nextParentKey &&
    !options.allowEmptyGroup
  ) {
    const parentGroup = tree.nodes.get(source.parentKey);
    if (parentGroup && parentGroup.leafKeys.length <= 1) {
      return false;
    }
  }

  // === 第二层：预设 mode 规则 ===
  if (options.mode === 'same-group') {
    if (placement === 'inside') return false;
    if (source.type !== 'leaf' || target.type !== 'leaf') return false;
    if (
      source.parentKey !== target.parentKey ||
      source.leafSegment !== target.leafSegment
    ) {
      return false;
    }
  } else if (options.mode === 'sibling') {
    if (placement === 'inside') return false;
    if (
      source.parentKey !== target.parentKey ||
      source.siblingSegment !== target.siblingSegment
    ) {
      return false;
    }
  }

  // === 第三层：业务自定义 canDrop 钩子 ===
  if (options.canDrop) {
    return Boolean(
      options.canDrop({
        source: toPublicDragNode(source),
        target: toPublicDragNode(target),
        placement,
      }),
    );
  }

  return true;
}

/** 判断目标节点是否存在至少一种合法的放置方位（用于碰撞检测提前过滤非法目标）。 */
export function hasAnyValidDropPlacement<RecordType>(
  source: InternalColumnDragNode<RecordType>,
  target: InternalColumnDragNode<RecordType>,
  tree: ColumnDragTree<RecordType>,
  options: NormalizedColumnDragOptions<RecordType>,
): boolean {
  return (
    canDropColumn(source, target, 'before', tree, options) ||
    canDropColumn(source, target, 'after', tree, options) ||
    canDropColumn(source, target, 'inside', tree, options)
  );
}

/** 判断落点是否为“同级水平换位”（决定使用整列/整组平滑滑动动画，还是边线/分组框高亮）。 */
export function isSameLevelSwap<RecordType>(
  source: InternalColumnDragNode<RecordType>,
  target: InternalColumnDragNode<RecordType>,
  placement: ColumnDropPlacement,
): boolean {
  if (placement === 'inside') return false;
  return (
    source.parentKey === target.parentKey &&
    source.siblingSegment === target.siblingSegment
  );
}

/**
 * 根据指针水平坐标与目标矩形，解析本次悬停对应的唯一合法落点：
 * - 支持 `inside` 的分组目标：按左 25%（before）/ 中 50%（inside）/ 右 25%（after）三段热区判定；
 * - 同级非 `inside` 目标：按相对索引方向判定（向右拖为 after，向左拖为 before），匹配直观换位手感；
 * - 跨组非 `inside` 目标：按中线 50% 判定 before / after。
 */
export function resolveDropIntent<RecordType>(params: {
  source: InternalColumnDragNode<RecordType>;
  target: InternalColumnDragNode<RecordType>;
  targetRect: ClientRect;
  pointerX: number | null;
  rtl: boolean;
  tree: ColumnDragTree<RecordType>;
  options: NormalizedColumnDragOptions<RecordType>;
}): ResolvedColumnDrop<RecordType> | null {
  const { source, target, targetRect, pointerX, rtl, tree, options } = params;
  if (source.key === target.key) return null;

  const allowBefore = canDropColumn(source, target, 'before', tree, options);
  const allowAfter = canDropColumn(source, target, 'after', tree, options);
  const allowInside = canDropColumn(source, target, 'inside', tree, options);
  if (!allowBefore && !allowAfter && !allowInside) return null;

  const rawRatio =
    pointerX !== null && targetRect.width > 0
      ? (pointerX - targetRect.left) / targetRect.width
      : 0.5;
  const clamped = Math.max(0, Math.min(1, rawRatio));
  const logicalRatio = rtl ? 1 - clamped : clamped;

  // 情况 1：tree 模式下叶子列悬停在分组表头上 —— 固定按三段热区（左 25% before / 中 50% inside / 右 25% after）判定；
  // 若命中区域的方位被规则禁止（例如 canDrop 拦截了 inside），直接返回 null，不再降级成 before / after。
  if (
    options.mode === 'tree' &&
    source.type === 'leaf' &&
    target.type === 'group'
  ) {
    if (logicalRatio < INSIDE_EDGE_RATIO) {
      return allowBefore ? { source, target, placement: 'before' } : null;
    }
    if (logicalRatio > 1 - INSIDE_EDGE_RATIO) {
      return allowAfter ? { source, target, placement: 'after' } : null;
    }
    return allowInside ? { source, target, placement: 'inside' } : null;
  }

  // 情况 2：同级换位 —— 依据拖动方向直接决定落到目标前还是目标后，无左/右半区死区。
  if (isSameLevelSwap(source, target, 'before')) {
    const sourceIndex = source.siblingKeys.indexOf(source.key);
    const targetIndex = source.siblingKeys.indexOf(target.key);
    const preferred: ColumnDropPlacement =
      sourceIndex < targetIndex ? 'after' : 'before';
    if (preferred === 'after' && allowAfter) {
      return { source, target, placement: 'after' };
    }
    if (preferred === 'before' && allowBefore) {
      return { source, target, placement: 'before' };
    }
    if (allowBefore) return { source, target, placement: 'before' };
    if (allowAfter) return { source, target, placement: 'after' };
    return null;
  }

  // 情况 3：跨组插入到某个叶子列前/后 —— 按目标中线判定 before / after，命中被禁方位直接返回 null。
  if (logicalRatio < 0.5) {
    return allowBefore ? { source, target, placement: 'before' } : null;
  }
  return allowAfter ? { source, target, placement: 'after' } : null;
}

/** 收集与源节点同父级、同连续分段内的所有兄弟节点 key（用于碰撞回退与换位计算）。 */
export function getSameLevelSegmentSiblings<RecordType>(
  source: InternalColumnDragNode<RecordType>,
  tree: ColumnDragTree<RecordType>,
): TableColumnKey[] {
  return source.siblingKeys.filter((key) => {
    const sibling = tree.nodes.get(key);
    return (
      sibling !== undefined &&
      !sibling.positionLocked &&
      sibling.siblingSegment === source.siblingSegment
    );
  });
}
