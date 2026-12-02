import type { ElementType, ReactNode } from 'react';
import React, { createContext, useContext } from 'react';
import { useColumnDragMotion } from '../columnDrag';
import { useStyles } from '../style';

const BodyCellContext = createContext<ElementType>('td');

export function BodyCellProvider({
  cell,
  children,
}: {
  cell: ElementType;
  children: ReactNode;
}) {
  return (
    <BodyCellContext.Provider value={cell}>{children}</BodyCellContext.Provider>
  );
}

interface BodyCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  columnDragKey?: string;
}

/** 表体单元格适配：消费列拖拽实时换位偏移，保持与对应表头同步滑动。 */
export default function BodyCell({
  columnDragKey,
  className,
  style,
  ...cellProps
}: BodyCellProps) {
  const Cell = useContext(BodyCellContext);
  const { styles, cx } = useStyles();
  const motion = useColumnDragMotion(columnDragKey);

  return (
    <Cell
      {...cellProps}
      className={cx(
        className,
        motion && styles.columnMoving,
        motion &&
          (motion.dragging ? styles.draggingColumn : styles.shiftingColumn),
      )}
      style={
        motion
          ? {
              ...style,
              transform: `translate3d(${motion.x}px, 0, 0)`,
            }
          : style
      }
    />
  );
}
