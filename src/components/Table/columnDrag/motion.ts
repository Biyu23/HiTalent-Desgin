import type { ClientRect } from '@dnd-kit/core';
import { horizontalListSortingStrategy } from '@dnd-kit/sortable';
import type { TableColumnKey } from '../types/type';
import type { ColumnDragTree } from '../util/columns';
import {
  getSameLevelSegmentSiblings,
  isSameLevelSwap,
  type ResolvedColumnDrop,
} from './rules';

/** 单个列/表头单元格在拖拽期间的水平换位偏移状态。 */
export interface ColumnDragMotion {
  /** 相对初始位置的水平像素偏移量（传给 translate3d）。 */
  x: number;
  /** 是否属于当前正在被拖动的源列或其子列。 */
  dragging: boolean;
}

export const EMPTY_MOTION_MAP: ReadonlyMap<TableColumnKey, ColumnDragMotion> =
  new Map();

/**
 * 计算拖拽过程中的整列 / 整组水平换位偏移表：
 * - 当落点为「同级换位（含叶子列互换、父分组整组互换、父分组与同级叶子互换）」时，
 *   基于冻结的同级矩形列表调用 `horizontalListSortingStrategy`，并把偏移同步广播到
 *   每个兄弟节点自身及其全部后代（子表头 + 表体 td），实现整块无缝滑动；
 * - 当落点为「跨分组插入或移入分组（inside）」或尚未命中有效目标时，
 *   仅标记源节点（及其后代）处于淡化拖拽态（x = 0），其余列保持原地等待边线/框高亮提示。
 */
export function computeColumnDragMotions<RecordType>(params: {
  sourceKey: TableColumnKey | null;
  intent: ResolvedColumnDrop<RecordType> | null;
  rtl: boolean;
  tree: ColumnDragTree<RecordType>;
  droppableRects: Map<string | number, ClientRect>;
}): ReadonlyMap<TableColumnKey, ColumnDragMotion> {
  const { sourceKey, intent, rtl, tree, droppableRects } = params;
  if (!sourceKey) return EMPTY_MOTION_MAP;

  const source = tree.nodes.get(sourceKey);
  if (!source) return EMPTY_MOTION_MAP;

  const map = new Map<TableColumnKey, ColumnDragMotion>();

  // 仅当存在同级有效换位意图时计算水平让位偏移；其余场景（如 inside 移入分组）不滑动列。
  if (
    intent &&
    isSameLevelSwap(intent.source, intent.target, intent.placement)
  ) {
    const siblingKeys = getSameLevelSegmentSiblings(source, tree)
      .filter((key) => droppableRects.has(key))
      .sort(
        (left, right) =>
          droppableRects.get(left)!.left - droppableRects.get(right)!.left,
      );

    const activeIndex = siblingKeys.indexOf(source.key);
    const overIndex = siblingKeys.indexOf(intent.target.key);
    if (activeIndex >= 0 && overIndex >= 0) {
      // 将逻辑 before/after 换算为从左到右视觉索引，确保预览落位与松手提交严格一致（兼容 RTL）。
      const visualPlacement = rtl
        ? intent.placement === 'before'
          ? 'after'
          : 'before'
        : intent.placement;
      const destIndex =
        activeIndex < overIndex
          ? visualPlacement === 'before'
            ? overIndex - 1
            : overIndex
          : visualPlacement === 'after'
          ? overIndex + 1
          : overIndex;

      const rects = siblingKeys.map((key) => droppableRects.get(key)!);
      const activeNodeRect = rects[activeIndex];

      siblingKeys.forEach((siblingKey, index) => {
        const siblingNode = tree.nodes.get(siblingKey);
        if (!siblingNode) return;
        const transform = horizontalListSortingStrategy({
          rects,
          activeNodeRect,
          activeIndex,
          overIndex: destIndex,
          index,
        });
        const x = transform ? Math.round(transform.x) : 0;
        const dragging = index === activeIndex;
        // 关键：父分组偏移同时应用到父分组 th、所有子列 th 以及对应列的所有 td。
        siblingNode.descendantKeys.forEach((descendantKey) => {
          map.set(descendantKey, { x, dragging });
        });
      });

      return map;
    }
  }

  // 未触发同级换位（例如悬停在自身或准备 inside 移入其他分组）：仅淡化源列及后代。
  source.descendantKeys.forEach((descendantKey) => {
    map.set(descendantKey, { x: 0, dragging: true });
  });

  return map;
}
