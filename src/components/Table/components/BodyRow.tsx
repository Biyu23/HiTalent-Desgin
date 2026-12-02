import React, { useContext } from 'react';
import { RowDragRuntimeContext, useRowDrag } from '../rowDrag';
import { useStyles } from '../style';
import type { TableRowKey } from '../types/type';

interface BodyRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  'data-row-key'?: TableRowKey;
}

/** 判断自定义行组件是否可安全接收 ref（原生标签、class 组件或 forwardRef 组件）。 */
function supportsRef(component: React.ElementType): boolean {
  if (typeof component === 'string') return true;
  if (typeof component === 'object' && component !== null) {
    return 'render' in component;
  }
  return Boolean(
    typeof component === 'function' && component.prototype?.isReactComponent,
  );
}

/** 可参与行拖拽的数据行渲染（与 Antd 测量行、空状态行隔离，避免无效注册）。 */
function SortableBodyRow({
  rowKey,
  className,
  style,
  onPointerDown,
  onKeyDown,
  ...rowProps
}: BodyRowProps & { rowKey: TableRowKey }) {
  const { styles, cx } = useStyles();
  const drag = useRowDrag(rowKey);
  const Row = drag.bodyRow;

  const mergedStyle: React.CSSProperties | undefined = drag.motionStyle
    ? { ...style, ...drag.motionStyle }
    : style;

  return (
    <Row
      {...rowProps}
      {...drag.ariaAttributes}
      ref={supportsRef(Row) ? drag.setRowRef : undefined}
      className={cx(
        className,
        drag.canDrag && styles.draggableRow,
        drag.isDragDisabled && styles.disabledDragRow,
        drag.isTreeDragActive && styles.treeRowInteractive,
        drag.mode === 'flat' && drag.isDragging && styles.flatDraggingRow,
        drag.isInDraggingSubtree && styles.treeDraggingRow,
        drag.treeGapDirection === 'up' && styles.rowGapUp,
        drag.treeGapDirection === 'down' && styles.rowGapDown,
        drag.dropPlacement === 'before' && styles.rowDropBefore,
        drag.dropPlacement === 'after' && styles.rowDropAfter,
        drag.dropPlacement === 'inside' && styles.rowDropInside,
        drag.isSettled && styles.rowDropSettled,
      )}
      style={mergedStyle}
      onPointerDown={(event: React.PointerEvent<HTMLTableRowElement>) => {
        onPointerDown?.(event);
        drag.onPointerDown(event);
      }}
      onKeyDown={(event: React.KeyboardEvent<HTMLTableRowElement>) => {
        onKeyDown?.(event);
        drag.onKeyDown(event);
      }}
    />
  );
}

/** 表体行适配器：无 `data-row-key` 的辅助行直接透传，业务数据行接入行拖拽能力。 */
export default function BodyRow(props: BodyRowProps) {
  const { bodyRow: Row } = useContext(RowDragRuntimeContext);
  const rowKey = props['data-row-key'];
  if (rowKey === undefined) return <Row {...props} />;
  return <SortableBodyRow {...props} rowKey={rowKey} />;
}
