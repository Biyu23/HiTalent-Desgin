import React, { useCallback, useEffect, useRef } from 'react';
import { usePointerResize } from '../../../hooks/usePointerResize';
import { useColumnDrag } from '../columnDrag';
import { useHeaderContext } from '../context/HeaderContext';
import { useStyles } from '../style';
import type { HeaderCellInteraction } from '../types/column';

interface HeaderCellProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  columnInteraction?: HeaderCellInteraction;
}

/** 拖动时实时预览列宽，松手提交正式状态，取消（Esc / 右键 / 失焦等）则恢复原宽。 */
function ResizeHandle({
  columnKey,
  minWidth = 88,
  onResizeFinish,
}: {
  columnKey: string;
  minWidth?: number;
  onResizeFinish: () => void;
}) {
  const { previewColumnWidth, cancelColumnWidthPreview, setColumnWidth } =
    useHeaderContext();
  const { styles, cx } = useStyles();
  const resize = usePointerResize({
    cursor: 'col-resize',
    getInitialValue: (event) => {
      const cell = event.currentTarget.parentElement!;
      return {
        width: Math.round(cell.getBoundingClientRect().width),
        offset: 0,
        rtl: getComputedStyle(cell).direction === 'rtl',
      };
    },
    getNextValue: (initial, start, current) => {
      const direction = initial.rtl ? -1 : 1;
      const width = Math.max(
        minWidth,
        Math.round(
          initial.width + (current.clientX - start.clientX) * direction,
        ),
      );
      return {
        width,
        offset: (width - initial.width) * direction,
        rtl: initial.rtl,
      };
    },
    onMove: ({ width }) => {
      previewColumnWidth(columnKey, width);
    },
    onCommit: ({ width, offset }) => {
      onResizeFinish();
      if (offset !== 0) setColumnWidth(columnKey, width);
      else cancelColumnWidthPreview();
    },
    onCancel: () => {
      onResizeFinish();
      cancelColumnWidthPreview();
    },
  });

  useEffect(() => {
    if (!resize.resizing) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        resize.cancel();
      }
    };
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      resize.cancel();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('contextmenu', handleContextMenu, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('contextmenu', handleContextMenu, true);
    };
  }, [resize.cancel, resize.resizing]);

  return (
    <span
      className={cx(styles.edge, resize.resizing && styles.activeEdge)}
      onPointerDown={resize.onPointerDown}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    />
  );
}

/** 具备列宽调整或列拖拽能力的表头单元格（覆盖叶子列与分组列）。 */
function InteractiveHeaderCell({
  columnInteraction,
  children,
  ...cellProps
}: HeaderCellProps & { columnInteraction: HeaderCellInteraction }) {
  const { headerCell: Cell = 'th', columnResize } = useHeaderContext();
  const { styles, cx } = useStyles();
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const markResizeFinished = useCallback(() => {
    suppressClickRef.current = true;
    clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => {
      suppressClickRef.current = false;
    });
  }, []);

  useEffect(
    () => () => {
      clearTimeout(suppressTimerRef.current);
    },
    [],
  );

  const { key, type, fixed, resizable, minWidth } = columnInteraction;
  // 父分组列的宽度由子列总宽决定，只有叶子列挂载列宽拖拽手柄。
  const canResize = columnResize && type === 'leaf' && resizable;
  const drag = useColumnDrag({ columnKey: key, fixed });

  return (
    <Cell
      {...cellProps}
      {...drag.ariaAttributes}
      tabIndex={cellProps.tabIndex ?? (drag.canDrag ? 0 : undefined)}
      className={cx(
        cellProps.className,
        canResize && styles.resizableHeader,
        drag.canDrag && styles.draggableHeader,
        drag.motion && styles.columnMoving,
        drag.motion &&
          (drag.motion.dragging
            ? styles.draggingColumn
            : styles.shiftingColumn),
        drag.dropPlacement === 'inside' && styles.dropInside,
        drag.dropPlacement === 'before' && styles.dropBefore,
        drag.dropPlacement === 'after' && styles.dropAfter,
      )}
      style={
        drag.motion
          ? {
              ...cellProps.style,
              transform: `translate3d(${drag.motion.x}px, 0, 0)`,
            }
          : cellProps.style
      }
      onPointerDown={(event: React.PointerEvent<HTMLTableCellElement>) => {
        cellProps.onPointerDown?.(event);
        drag.onPointerDown(event);
      }}
      onKeyDown={(event: React.KeyboardEvent<HTMLTableCellElement>) => {
        cellProps.onKeyDown?.(event);
        drag.onKeyDown(event, Boolean(cellProps.onKeyDown));
      }}
      onClickCapture={(event: React.MouseEvent<HTMLTableCellElement>) => {
        if (suppressClickRef.current || drag.consumeClick()) {
          suppressClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        cellProps.onClickCapture?.(event);
      }}
    >
      {drag.canReceiveDrop && <span ref={drag.cellMarkerRef} hidden />}
      {children}
      {canResize && (
        <ResizeHandle
          columnKey={key}
          minWidth={minWidth}
          onResizeFinish={markResizeFinished}
        />
      )}
    </Cell>
  );
}

export default function HeaderCell({
  columnInteraction,
  children,
  ...cellProps
}: HeaderCellProps) {
  const { headerCell: Cell = 'th' } = useHeaderContext();
  if (!columnInteraction) return <Cell {...cellProps}>{children}</Cell>;
  return (
    <InteractiveHeaderCell {...cellProps} columnInteraction={columnInteraction}>
      {children}
    </InteractiveHeaderCell>
  );
}
