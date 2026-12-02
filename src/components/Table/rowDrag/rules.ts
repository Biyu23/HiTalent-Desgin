import type { ClientRect } from '@dnd-kit/core';
import type {
  RowDragEndEvent,
  RowDragMode,
  RowDragNode,
  RowDragOptions,
  RowDropContext,
  RowDropPlacement,
} from '../types/type';
import type { InternalRowDragNode } from './tree';

/** 归一化后的行拖拽配置。 */
export interface NormalizedRowDragOptions<
  RecordType = Record<string, unknown>,
> {
  enabled: boolean;
  mode: RowDragMode;
  childrenKey: string;
  maxDepth: number;
  autoExpandDelay: number | false;
  canDrag?: (node: RowDragNode<RecordType>) => boolean;
  canDrop?: (context: RowDropContext<RecordType>) => boolean;
  onDragEnd?: (event: RowDragEndEvent<RecordType>) => void;
}

/** 当前悬停解析出的有效行落点意图。 */
export interface ResolvedRowDrop<RecordType = Record<string, unknown>> {
  source: InternalRowDragNode<RecordType>;
  target: InternalRowDragNode<RecordType>;
  placement: RowDropPlacement;
}

/** 树形模式下行的上下边界热区占比（上 25% before / 中 50% inside / 下 25% after）。 */
const TREE_EDGE_RATIO = 0.25;
const DEFAULT_AUTO_EXPAND_DELAY = 500;

/** 将 `rowDrag` 与顶层 `onRowDragEnd`、`childrenKey` 归一化为内部配置。 */
export function normalizeRowDragOptions<RecordType>(params: {
  rowDrag?: boolean | RowDragOptions<RecordType>;
  disabledByCustomBody: boolean;
  defaultChildrenKey: string;
  onRowDragEnd?: (event: RowDragEndEvent<RecordType>) => void;
}): NormalizedRowDragOptions<RecordType> {
  const { rowDrag, disabledByCustomBody, defaultChildrenKey, onRowDragEnd } =
    params;

  if (!rowDrag || disabledByCustomBody) {
    return {
      enabled: false,
      mode: 'flat',
      childrenKey: defaultChildrenKey,
      maxDepth: Number.POSITIVE_INFINITY,
      autoExpandDelay: DEFAULT_AUTO_EXPAND_DELAY,
    };
  }

  const config: RowDragOptions<RecordType> =
    typeof rowDrag === 'object' ? rowDrag : {};

  const mergedOnDragEnd =
    config.onDragEnd || onRowDragEnd
      ? (event: RowDragEndEvent<RecordType>) => {
          config.onDragEnd?.(event);
          onRowDragEnd?.(event);
        }
      : undefined;

  return {
    enabled: true,
    mode: config.mode ?? 'flat',
    childrenKey: config.childrenKey ?? defaultChildrenKey,
    maxDepth:
      typeof config.maxDepth === 'number' && config.maxDepth >= 1
        ? config.maxDepth
        : Number.POSITIVE_INFINITY,
    autoExpandDelay:
      config.autoExpandDelay === false
        ? false
        : typeof config.autoExpandDelay === 'number' &&
          config.autoExpandDelay >= 0
        ? config.autoExpandDelay
        : DEFAULT_AUTO_EXPAND_DELAY,
    canDrag: config.canDrag,
    canDrop: config.canDrop,
    onDragEnd: mergedOnDragEnd,
  };
}

/** 剥离内部索引字段，构造交给业务回调（canDrag / canDrop / onDragEnd）的节点快照。 */
export function toPublicRowNode<RecordType>(
  node: InternalRowDragNode<RecordType>,
): RowDragNode<RecordType> {
  return {
    key: node.key,
    record: node.record,
    parentKey: node.parentKey,
    depth: node.depth,
    index: node.index,
    hasChildren: node.hasChildren,
  };
}

/**
 * 判断某行是否允许发起拖拽：
 * - `flat` 模式仅顶层行（depth === 1）可拖；
 * - `tree` 模式允许任意层级行（连同其子树）拖动；
 * - 最终交由业务 `canDrag` 裁决；返回 `false` 时表体行移入显示 `not-allowed`。
 */
export function canStartRowDrag<RecordType>(
  node: InternalRowDragNode<RecordType> | undefined,
  options: NormalizedRowDragOptions<RecordType>,
): boolean {
  if (!options.enabled || !node) return false;
  if (options.mode === 'flat' && node.depth !== 1) return false;
  if (options.canDrag && !options.canDrag(toPublicRowNode(node))) return false;
  return true;
}

/**
 * 判断 `source` 能否以指定 `placement` 落到 `target`：
 * 按「内置硬约束（防成环 / 模式约束 / 子树 maxDepth）→ 业务 canDrop」依次裁决。
 */
export function canDropRow<RecordType>(
  source: InternalRowDragNode<RecordType>,
  target: InternalRowDragNode<RecordType>,
  placement: RowDropPlacement,
  options: NormalizedRowDragOptions<RecordType>,
): boolean {
  // === 第一层：组件内置硬约束 ===
  if (source.id === target.id) return false;
  // 禁止把父节点拖到自身的任意后代节点上（防止树成环丢失整棵子树）。
  if (source.descendantIds.has(target.id)) return false;

  if (options.mode === 'flat') {
    if (placement === 'inside') return false;
    if (source.depth !== 1 || target.depth !== 1) return false;
  } else {
    // 校验整棵被拖子树落位后的最深层级是否超过 maxDepth。
    const nextSourceDepth =
      placement === 'inside' ? target.depth + 1 : target.depth;
    if (nextSourceDepth + source.subtreeHeight - 1 > options.maxDepth) {
      return false;
    }
  }

  // === 第二层：业务自定义 canDrop ===
  if (options.canDrop) {
    return Boolean(
      options.canDrop({
        source: toPublicRowNode(source),
        target: toPublicRowNode(target),
        placement,
      }),
    );
  }

  return true;
}

/** 判断目标行是否存在至少一种合法的放置方位（用于碰撞检测过滤禁止目标）。 */
export function hasAnyValidRowDrop<RecordType>(
  source: InternalRowDragNode<RecordType>,
  target: InternalRowDragNode<RecordType>,
  options: NormalizedRowDragOptions<RecordType>,
): boolean {
  return (
    canDropRow(source, target, 'before', options) ||
    canDropRow(source, target, 'after', options) ||
    canDropRow(source, target, 'inside', options)
  );
}

/**
 * 解析鼠标当前悬停在目标行上的具体落点意图：
 * - `flat` 模式：按相对下标方向决定 `after`（向下拖）/ `before`（向上拖），与垂直滑动换位一致；
 * - `tree` 模式：固定按上 25%（`before`）/ 中 50%（`inside`）/ 下 25%（`after`）三段热区判定，
 *   命中区域若被规则禁止则直接返回 `null`，不降级为其他方位。
 */
export function resolveRowDropIntent<RecordType>(params: {
  source: InternalRowDragNode<RecordType>;
  target: InternalRowDragNode<RecordType>;
  targetRect: ClientRect;
  pointerY: number | null;
  options: NormalizedRowDragOptions<RecordType>;
}): ResolvedRowDrop<RecordType> | null {
  const { source, target, targetRect, pointerY, options } = params;
  if (source.id === target.id) return null;

  const allowBefore = canDropRow(source, target, 'before', options);
  const allowAfter = canDropRow(source, target, 'after', options);
  const allowInside = canDropRow(source, target, 'inside', options);
  if (!allowBefore && !allowAfter && !allowInside) return null;

  if (options.mode === 'flat') {
    const preferred: RowDropPlacement =
      source.index < target.index ? 'after' : 'before';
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

  // tree 模式：严格三段热区判定（上 25% before / 中 50% inside / 下 25% after）。
  const rawRatio =
    pointerY !== null && targetRect.height > 0
      ? (pointerY - targetRect.top) / targetRect.height
      : 0.5;
  const ratio = Math.max(0, Math.min(1, rawRatio));

  if (ratio < TREE_EDGE_RATIO) {
    return allowBefore ? { source, target, placement: 'before' } : null;
  }
  if (ratio > 1 - TREE_EDGE_RATIO) {
    return allowAfter ? { source, target, placement: 'after' } : null;
  }
  return allowInside ? { source, target, placement: 'inside' } : null;
}
