import { Table as AntdTable } from 'antd';
import type { AlignType } from 'rc-table/lib/interface';
import React from 'react';
import { useColumnDragMotion } from '../columnDrag';
import { useStyles } from '../style';
import type { SummaryTreeScope, TableColumnKey } from '../types/type';
import type { VisibleLeafColumn } from '../util/columns';
import { collectRecordsByScope, resolveSummaryCellContent } from './aggregate';
import type {
  AuxColumnOffsets,
  NormalizedSummaryConfig,
} from './resolveSummary';

interface SummaryDataCellProps {
  index: number;
  columnKey: TableColumnKey;
  align?: AlignType;
  fixed: boolean;
  children: React.ReactNode;
}

/**
 * 业务数据列对应的汇总单元格：
 * - 继承列对齐方式 `align` 与 `rc-table` 自动计算的固定列 sticky 位置；
 * - 订阅 `ColumnMotionContext`，列拖拽换位时内层内容与表头/表体同步水平滑动，不破坏固定列 sticky。
 */
function SummaryDataCell({
  index,
  columnKey,
  align,
  fixed,
  children,
}: SummaryDataCellProps) {
  const { styles, cx } = useStyles();
  const motion = useColumnDragMotion(fixed ? undefined : columnKey);

  return (
    <AntdTable.Summary.Cell
      index={index}
      align={align}
      className={cx(
        styles.summaryCell,
        motion &&
          (motion.dragging ? styles.draggingColumn : styles.shiftingColumn),
      )}
    >
      <div
        className={cx(styles.summaryCellContent, motion && styles.columnMoving)}
        style={
          motion ? { transform: `translate3d(${motion.x}px, 0, 0)` } : undefined
        }
      >
        {children}
      </div>
    </AntdTable.Summary.Cell>
  );
}

export interface TableSummaryRowsProps<RecordType = Record<string, unknown>> {
  config: NormalizedSummaryConfig<RecordType>;
  visibleLeafColumns: readonly VisibleLeafColumn<RecordType>[];
  offsets: AuxColumnOffsets;
  pageData: readonly RecordType[];
  dataSource: readonly RecordType[];
}

/**
 * 渲染声明式汇总行集合（必须作为 `<AntdTable.Summary>` 的直接子内容使用，
 * 以保留 `rc-table` 对根元素 `type === AntdTable.Summary` 的固定吸顶/吸底识别）。
 */
export function TableSummaryRows<RecordType>({
  config,
  visibleLeafColumns,
  offsets,
  pageData,
  dataSource,
}: TableSummaryRowsProps<RecordType>) {
  const { styles, cx } = useStyles();

  // 按 treeScope 懒缓存一次展平结果，避免同一次渲染中每列重复递归遍历整棵树。
  const scopedCache = new Map<SummaryTreeScope, RecordType[]>();
  const getScopedRecords = (scope: SummaryTreeScope): readonly RecordType[] => {
    const cached = scopedCache.get(scope);
    if (cached) return cached;
    const computed = collectRecordsByScope(pageData, scope, config.childrenKey);
    scopedCache.set(scope, computed);
    return computed;
  };

  return (
    <>
      {config.rows.map((row, rowIndex) => (
        <AntdTable.Summary.Row
          key={row.key}
          className={cx(styles.summaryRow, row.className)}
        >
          {Array.from({ length: offsets.leading }, (_, slotIdx) => (
            <AntdTable.Summary.Cell
              key={`__lead_${slotIdx}`}
              index={slotIdx}
              className={styles.summaryCell}
            />
          ))}

          {visibleLeafColumns.map((item, colIndex) => (
            <SummaryDataCell
              key={item.key}
              index={offsets.leading + colIndex}
              columnKey={item.key}
              align={item.column.align}
              fixed={item.fixed}
            >
              {resolveSummaryCellContent({
                row,
                rowIndex,
                column: item.column,
                colIndex,
                pageData,
                dataSource,
                defaultTreeScope: config.treeScope,
                childrenKey: config.childrenKey,
                getScopedRecords,
              })}
            </SummaryDataCell>
          ))}

          {Array.from({ length: offsets.trailing }, (_, slotIdx) => (
            <AntdTable.Summary.Cell
              key={`__trail_${slotIdx}`}
              index={offsets.leading + visibleLeafColumns.length + slotIdx}
              className={styles.summaryCell}
            />
          ))}
        </AntdTable.Summary.Row>
      ))}
    </>
  );
}
