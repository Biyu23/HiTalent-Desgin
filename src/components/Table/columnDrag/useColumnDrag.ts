import { useSortable } from '@dnd-kit/sortable';
import React, { useCallback, useContext, useRef } from 'react';
import type { ColumnDropPlacement, TableColumnKey } from '../types/type';
import {
  ColumnDragRuntimeContext,
  useColumnDragMotion,
} from './ColumnDragProvider';
import { canStartColumnDrag } from './rules';

/** 表头内原生交互控件选择器：点击或拖动这些控件时不触发列拖拽。 */
const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="checkbox"], [role="switch"]';

interface UseColumnDragOptions {
  columnKey: TableColumnKey;
  fixed: boolean;
}

/**
 * 表头单元格列拖拽绑定（同时支持叶子列与父分组列）：
 * - 是否可拖由 `canStartColumnDrag`（硬约束 + mode + 自定义 canDrag）决定；
 * - 即使节点不可拖（如自定义禁用分组自身拖动），只要处于非固定区仍作为 droppable 注册，
 *   以便在 tree 模式下接受其他叶子列的 `inside` 移入；
 * - 通过隐藏标记 span 回溯 parentElement 挂载 ref，兼容无 forwardRef 的自定义 header.cell。
 */
export function useColumnDrag({ columnKey, fixed }: UseColumnDragOptions) {
  const { tree, options, dropIndicator, consumeClick } = useContext(
    ColumnDragRuntimeContext,
  );
  const node = tree.nodes.get(columnKey);
  const canDrag = canStartColumnDrag(node, options);
  const canReceiveDrop = options.enabled && !fixed && node !== undefined;
  const motion = useColumnDragMotion(
    canReceiveDrop && !node.positionLocked ? columnKey : undefined,
  );

  const cellRef = useRef<HTMLElement | null>(null);
  const getLabel = useCallback(
    () => cellRef.current?.textContent?.trim() || columnKey,
    [columnKey],
  );
  const getDirection = useCallback(
    () =>
      cellRef.current ? getComputedStyle(cellRef.current).direction : 'ltr',
    [],
  );

  const sortable = useSortable({
    id: columnKey,
    disabled: {
      draggable: !canDrag,
      droppable: !canReceiveDrop,
    },
    animateLayoutChanges: () => false,
    data: {
      getLabel,
      getDirection,
    },
  });

  const cellMarkerRef = useCallback(
    (marker: HTMLSpanElement | null) => {
      const cell = marker?.parentElement ?? null;
      cellRef.current = cell;
      sortable.setNodeRef(cell);
    },
    [sortable.setNodeRef],
  );

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLTableCellElement>) => {
      if (!canDrag || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      const interactive = target?.closest(INTERACTIVE_SELECTOR);
      if (interactive && interactive !== event.currentTarget) return;
      sortable.listeners?.onPointerDown?.(event);
    },
    [canDrag, sortable.listeners],
  );

  const onKeyDown = useCallback(
    (
      event: React.KeyboardEvent<HTMLTableCellElement>,
      hasCellKeyDown: boolean,
    ) => {
      if (!canDrag) return;
      // 可排序表头的 Enter 仍交由 Antd 触发排序；拖拽中或使用 Space 时交给 dnd-kit。
      if (hasCellKeyDown && !sortable.isDragging && event.key === 'Enter') {
        return;
      }
      sortable.listeners?.onKeyDown?.(event);
    },
    [canDrag, sortable.isDragging, sortable.listeners],
  );

  const dropPlacement: ColumnDropPlacement | null =
    dropIndicator?.key === columnKey ? dropIndicator.placement : null;

  return {
    canDrag,
    canReceiveDrop,
    cellMarkerRef,
    motion,
    dropPlacement,
    ariaAttributes: canDrag
      ? {
          'aria-roledescription': sortable.attributes['aria-roledescription'],
          'aria-describedby': sortable.attributes['aria-describedby'],
          'aria-pressed': sortable.attributes['aria-pressed'],
        }
      : undefined,
    onPointerDown,
    onKeyDown,
    consumeClick,
  };
}
