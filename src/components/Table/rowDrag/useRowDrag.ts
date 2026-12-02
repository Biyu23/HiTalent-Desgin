import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import React, { useCallback, useContext, useEffect } from 'react';
import type { RowDropPlacement, TableRowKey } from '../types/type';
import { RowDragRuntimeContext } from './RowDragProvider';
import { canStartRowDrag } from './rules';
import { toRowId } from './tree';

/** 行内交互元素选择器：点击或操作这些控件时不拦截原生行为，不发起行拖拽。 */
const ROW_INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="checkbox"], [role="switch"], .ant-checkbox-wrapper, .ant-radio-wrapper, .ant-table-row-expand-icon';

/** 首列内容基础左侧留白，用于对齐缩进插入线起点。 */
const BASE_DROP_INDENT_PX = 12;

export type TreeRowGapDirection = 'up' | 'down' | null;

/**
 * 表体行拖拽绑定 Hook（无手柄，整行移入按可拖性显示 move / not-allowed）：
 * - `flat` 模式：复用 @dnd-kit/sortable 的垂直实时换位 transform + transition（对齐 Antd 5x 官方体验）；
 * - `tree` 模式：整棵被拖子树淡化占位，目标行与紧邻行展示层级缩进线/移入高亮与 ±2px 缝隙微张，
 *   并通过注册真实行节点驱动松手后的 FLIP 平滑移位与落位闪亮确认。
 */
export function useRowDrag(rowKey?: TableRowKey) {
  const {
    bodyRow,
    tree,
    options,
    indentSize,
    activeSourceId,
    dropIndicator,
    settledRowIds,
    registerRowElement,
  } = useContext(RowDragRuntimeContext);

  const rowId = rowKey === undefined ? undefined : toRowId(rowKey);
  const node = rowId === undefined ? undefined : tree.nodes.get(rowId);
  const canDrag = canStartRowDrag(node, options);
  const canReceiveDrop = options.enabled && node !== undefined;
  const isDragDisabled = options.enabled && node !== undefined && !canDrag;

  const sortable = useSortable({
    id: rowId ?? '__non_draggable_row__',
    disabled: {
      draggable: !canDrag,
      droppable: !canReceiveDrop,
    },
    animateLayoutChanges: () => false,
  });

  const setRowRef = useCallback(
    (element: HTMLElement | null) => {
      sortable.setNodeRef(element);
      if (rowId !== undefined) {
        registerRowElement(rowId, element);
      }
    },
    [registerRowElement, rowId, sortable.setNodeRef],
  );

  // 组件卸载或 rowKey 变更时清理行 DOM 引用，防止 FLIP 读取过期节点。
  useEffect(
    () => () => {
      if (rowId !== undefined) {
        registerRowElement(rowId, null);
      }
    },
    [registerRowElement, rowId],
  );

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLTableRowElement>) => {
      if (!canDrag || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      const interactive = target?.closest(ROW_INTERACTIVE_SELECTOR);
      if (interactive && interactive !== event.currentTarget) return;
      sortable.listeners?.onPointerDown?.(event);
    },
    [canDrag, sortable.listeners],
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTableRowElement>) => {
      if (!canDrag || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      const interactive = target?.closest(ROW_INTERACTIVE_SELECTOR);
      if (interactive && interactive !== event.currentTarget) return;
      sortable.listeners?.onKeyDown?.(event);
    },
    [canDrag, sortable.listeners],
  );

  const activeSource =
    activeSourceId === null ? undefined : tree.nodes.get(activeSourceId);
  const isTreeMode = options.enabled && options.mode === 'tree';
  const isTreeDragActive = isTreeMode && activeSourceId !== null;
  const isFlatMode = options.enabled && options.mode === 'flat';
  const isInDraggingSubtree = Boolean(
    isTreeMode &&
      rowId &&
      activeSource &&
      activeSource.descendantIds.has(rowId),
  );
  const dropPlacement: RowDropPlacement | null =
    dropIndicator && rowId && dropIndicator.id === rowId
      ? dropIndicator.placement
      : null;

  // 树形 before/after 时让插入线两侧行微距让开 ±2px，提供撑开缝隙的手感而不破坏碰撞热区。
  let treeGapDirection: TreeRowGapDirection = null;
  if (isTreeMode && dropIndicator && rowId) {
    if (dropIndicator.id === rowId) {
      if (dropIndicator.placement === 'before') treeGapDirection = 'down';
      else if (dropIndicator.placement === 'after') treeGapDirection = 'up';
    } else if (dropIndicator.adjacentGap?.id === rowId) {
      treeGapDirection = dropIndicator.adjacentGap.direction;
    }
  }

  const dropIndentPx =
    isTreeMode &&
    dropIndicator &&
    (dropPlacement === 'before' || dropPlacement === 'after')
      ? Math.max(0, dropIndicator.depth - 1) * indentSize + BASE_DROP_INDENT_PX
      : undefined;

  const isSettled = Boolean(isTreeMode && rowId && settledRowIds.has(rowId));

  // flat 模式使用 @dnd-kit/sortable 垂直实时换位；tree 模式注入插入线缩进变量，由样式类与 FLIP 承接动效。
  let motionStyle: React.CSSProperties | undefined;
  if (isFlatMode) {
    motionStyle = {
      transform: CSS.Translate.toString(sortable.transform),
      transition: sortable.transition,
      ...(sortable.isDragging ? { position: 'relative', zIndex: 9999 } : {}),
    };
  } else if (dropIndentPx !== undefined) {
    motionStyle = {
      '--htd-row-drop-indent': `${dropIndentPx}px`,
    } as React.CSSProperties;
  }

  return {
    bodyRow,
    enabled: options.enabled,
    mode: options.mode,
    canDrag,
    isDragDisabled,
    isDragging: sortable.isDragging,
    isTreeDragActive,
    isInDraggingSubtree,
    dropPlacement,
    treeGapDirection,
    isSettled,
    setRowRef,
    motionStyle,
    ariaAttributes: canDrag
      ? {
          'aria-roledescription': sortable.attributes['aria-roledescription'],
          'aria-describedby': sortable.attributes['aria-describedby'],
          'aria-pressed': sortable.attributes['aria-pressed'],
        }
      : undefined,
    onPointerDown,
    onKeyDown,
  };
}
