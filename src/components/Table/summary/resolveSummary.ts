import type { TableProps as AntdTableProps } from 'antd';
import type {
  SummaryRowConfig,
  SummaryTreeScope,
  TableSummaryConfig,
} from '../types/type';
import type { VisibleLeafColumn } from '../util/columns';

export interface NormalizedSummaryConfig<RecordType = Record<string, unknown>> {
  fixed: boolean | 'top' | 'bottom';
  treeScope: SummaryTreeScope;
  childrenKey: string;
  showWhenEmpty: boolean;
  rows: readonly SummaryRowConfig<RecordType>[];
}

export interface AuxColumnOffsets {
  /** 位于业务数据列左侧的 Antd 内置辅助列数量（如选择列、左侧展开列）。 */
  leading: number;
  /** 位于业务数据列右侧的 Antd 内置辅助列数量（如右固定展开列）。 */
  trailing: number;
}

/**
 * 计算 Antd 注入的辅助列占位偏移，确保汇总格 `index` 与表体列严格一一对应：
 * - `rowSelection` 在最左侧占 1 列；
 * - 独立展开列仅在配置了 `expandable.expandedRowRender` 且未设置 `showExpandColumn: false` 时占位
 *   （纯树形 `children` 展开图标内嵌在首列，不额外占位）。
 */
export function computeAuxColumnOffsets<RecordType>(params: {
  rowSelection?: AntdTableProps<RecordType>['rowSelection'];
  expandable?: AntdTableProps<RecordType>['expandable'];
}): AuxColumnOffsets {
  const { rowSelection, expandable } = params;
  let leading = 0;
  let trailing = 0;

  if (rowSelection) {
    leading += 1;
  }

  const hasStandaloneExpandColumn =
    Boolean(expandable?.expandedRowRender) &&
    expandable?.showExpandColumn !== false;

  if (hasStandaloneExpandColumn) {
    if (expandable?.fixed === 'right') {
      trailing += 1;
    } else {
      leading += 1;
    }
  }

  return { leading, trailing };
}

/**
 * 归一化表级 `summaryConfig` 与列级 `column.summary`：
 * - 显式传入原生 Antd `summary` 或 `summaryConfig={false}` 时返回 `null`；
 * - 未传 `summaryConfig` 时，只要任意可见叶子列声明了 `column.summary` 即自动启用单行汇总；
 * - 传入 `summaryConfig.rows` 时支持多行汇总（如本页小计 + 后端全量总计）。
 */
export function normalizeSummaryConfig<RecordType>(params: {
  summaryConfig?: boolean | TableSummaryConfig<RecordType>;
  visibleLeafColumns: readonly VisibleLeafColumn<RecordType>[];
  hasNativeSummary: boolean;
  defaultChildrenKey: string;
}): NormalizedSummaryConfig<RecordType> | null {
  const {
    summaryConfig,
    visibleLeafColumns,
    hasNativeSummary,
    defaultChildrenKey,
  } = params;

  if (
    hasNativeSummary ||
    summaryConfig === false ||
    !visibleLeafColumns.length
  ) {
    return null;
  }

  const hasColumnSummary = visibleLeafColumns.some(
    (item) => item.column.summary !== undefined,
  );

  if (summaryConfig === undefined && !hasColumnSummary) {
    return null;
  }

  const config: TableSummaryConfig<RecordType> =
    typeof summaryConfig === 'object' && summaryConfig !== null
      ? summaryConfig
      : {};

  const rows: readonly SummaryRowConfig<RecordType>[] =
    config.rows !== undefined
      ? config.rows
      : hasColumnSummary || config.label !== undefined
      ? [
          {
            key: '__default_summary__',
            label: config.label,
            mode: 'auto',
          },
        ]
      : [];

  if (!rows.length) {
    return null;
  }

  return {
    fixed: config.fixed ?? false,
    treeScope: config.treeScope ?? 'top',
    childrenKey: config.childrenKey ?? defaultChildrenKey,
    showWhenEmpty: config.showWhenEmpty ?? false,
    rows,
  };
}
