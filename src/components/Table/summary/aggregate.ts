import React from 'react';
import type { TableLeafColumn } from '../types/column';
import type {
  ColumnSummaryConfig,
  SummaryAggregator,
  SummaryCellRenderContext,
  SummaryRowConfig,
  SummaryTreeScope,
} from '../types/type';

const SUMMARY_AGGREGATORS = new Set<string>([
  'sum',
  'avg',
  'count',
  'min',
  'max',
]);

/** 判断是否为内置聚合关键字。 */
export function isSummaryAggregator(
  value: unknown,
): value is SummaryAggregator {
  return typeof value === 'string' && SUMMARY_AGGREGATORS.has(value);
}

/** 判断是否为列级聚合对象配置（安全排除 ReactElement 与数组）。 */
export function isColumnSummaryConfig<RecordType>(
  value: unknown,
): value is ColumnSummaryConfig<RecordType> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !React.isValidElement(value) &&
    'type' in value &&
    isSummaryAggregator((value as { type?: unknown }).type)
  );
}

/** 消除 JS 浮点加法尾数误差（如 `0.1 + 0.2 -> 0.3`）。 */
function normalizeFloat(value: number): number {
  return Number(value.toFixed(10));
}

/** Antd `dataIndex` 运行时允许的路径形态（避免对未实例化泛型展开 `rc-table` 递归 `DeepNamePath`）。 */
type SummaryDataIndex = string | number | readonly (string | number)[];

/** 读取 Antd `dataIndex` 对应的字段值，兼容字符串、数字与嵌套路径数组。 */
export function readDataIndexValue<RecordType>(
  record: RecordType,
  dataIndex: SummaryDataIndex | undefined,
): unknown {
  if (dataIndex === undefined || record === null || record === undefined) {
    return undefined;
  }
  const path: readonly (string | number)[] = Array.isArray(dataIndex)
    ? dataIndex
    : [dataIndex as string | number];
  let current: unknown = record;
  for (let i = 0; i < path.length; i += 1) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== 'object'
    ) {
      return undefined;
    }
    current = (current as Record<string | number, unknown>)[path[i]];
  }
  return current;
}

/** 提取有限数值；空值、布尔值、非数字字符串一律忽略不参与算术聚合。 */
function toFiniteNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function getChildrenArray<RecordType>(
  record: RecordType,
  childrenKey: string,
): readonly RecordType[] {
  if (!record || typeof record !== 'object') return [];
  const children = (record as Record<string, unknown>)[childrenKey];
  return Array.isArray(children) ? (children as readonly RecordType[]) : [];
}

/**
 * 按树形聚合口径收集待汇总记录：
 * - `top`：仅统计顶层节点（适合父行本身已是子行小计的报表，避免重复累加）；
 * - `leaf`：递归仅统计最末级叶子节点（适合明细挂在叶子上的树形账单）；
 * - `all`：递归统计所有层级节点。
 */
export function collectRecordsByScope<RecordType>(
  pageData: readonly RecordType[],
  treeScope: SummaryTreeScope,
  childrenKey: string,
): RecordType[] {
  if (treeScope === 'top') {
    return [...pageData];
  }

  const collected: RecordType[] = [];
  const visit = (items: readonly RecordType[]) => {
    items.forEach((item) => {
      const children = getChildrenArray(item, childrenKey);
      if (treeScope === 'all') {
        collected.push(item);
        if (children.length) visit(children);
        return;
      }
      // treeScope === 'leaf'
      if (children.length) visit(children);
      else collected.push(item);
    });
  };

  visit(pageData);
  return collected;
}

/** 执行内置数值聚合；无有效数值时返回 `null`。 */
export function computeSummaryAggregate<RecordType>(
  records: readonly RecordType[],
  dataIndex: SummaryDataIndex | undefined,
  type: SummaryAggregator,
): number | null {
  if (type === 'count') {
    if (dataIndex === undefined) return records.length;
    let count = 0;
    records.forEach((record) => {
      const val = readDataIndexValue(record, dataIndex);
      if (val !== null && val !== undefined && val !== '') {
        count += 1;
      }
    });
    return count;
  }

  const numbers: number[] = [];
  records.forEach((record) => {
    const num = toFiniteNumber(readDataIndexValue(record, dataIndex));
    if (num !== null) numbers.push(num);
  });

  if (!numbers.length) return null;

  switch (type) {
    case 'sum':
      return normalizeFloat(numbers.reduce((acc, n) => acc + n, 0));
    case 'avg':
      return normalizeFloat(
        numbers.reduce((acc, n) => acc + n, 0) / numbers.length,
      );
    case 'min':
      return Math.min(...numbers);
    case 'max':
      return Math.max(...numbers);
    default:
      return null;
  }
}

/** 从静态汇总值映射表按列 `key` 或 `dataIndex` 查值（优先匹配 `column.key`）。 */
function lookupRowValue<RecordType>(
  values: SummaryRowConfig<RecordType>['values'],
  column: TableLeafColumn<RecordType>,
): { found: boolean; value: React.ReactNode } {
  if (!values) return { found: false, value: undefined };
  if (Object.prototype.hasOwnProperty.call(values, column.key)) {
    return { found: true, value: values[column.key] };
  }
  if (
    typeof column.dataIndex === 'string' ||
    typeof column.dataIndex === 'number'
  ) {
    const dataKey = String(column.dataIndex);
    if (Object.prototype.hasOwnProperty.call(values, dataKey)) {
      return { found: true, value: values[dataKey] };
    }
  }
  return { found: false, value: undefined };
}

/** 判断列级 `summary` 是否为动态计算（函数 / 聚合关键字 / 聚合对象）而非静态标签。 */
function isDynamicColumnSummary<RecordType>(option: unknown): boolean {
  return (
    typeof option === 'function' ||
    isSummaryAggregator(option) ||
    isColumnSummaryConfig<RecordType>(option)
  );
}

/** 判断是否为列级自定义汇总渲染函数（从 unknown 收窄，避免 React 17 ReactNode 中的 `{}` 触发类型窄化爆炸）。 */
function isSummaryRenderFn<RecordType>(
  value: unknown,
): value is (context: SummaryCellRenderContext<RecordType>) => React.ReactNode {
  return typeof value === 'function';
}

/** 解析单个汇总单元格的最终渲染内容。 */
export function resolveSummaryCellContent<RecordType>(params: {
  row: SummaryRowConfig<RecordType>;
  rowIndex: number;
  column: TableLeafColumn<RecordType>;
  colIndex: number;
  pageData: readonly RecordType[];
  dataSource: readonly RecordType[];
  defaultTreeScope: SummaryTreeScope;
  childrenKey: string;
  getScopedRecords: (scope: SummaryTreeScope) => readonly RecordType[];
}): React.ReactNode {
  const {
    row,
    rowIndex,
    column,
    colIndex,
    pageData,
    dataSource,
    defaultTreeScope,
    getScopedRecords,
  } = params;

  const rowScope = row.treeScope ?? defaultTreeScope;
  const option: unknown = column.summary;
  const cellScope = isColumnSummaryConfig<RecordType>(option)
    ? option.treeScope ?? rowScope
    : rowScope;

  const context: SummaryCellRenderContext<RecordType> = {
    pageData,
    records: getScopedRecords(cellScope),
    dataSource,
    column,
    columnKey: column.key,
    rowKey: row.key,
    rowIndex,
  };

  // 1. 行级自定义 renderCell 拥有最高优先级（返回 undefined 时继续走默认解析）。
  if (row.renderCell) {
    const custom = row.renderCell(context);
    if (custom !== undefined) return custom;
  }

  // 2. values 映射优先：支持后端返回总计对象或对特定列局部覆盖。
  const lookedUp = lookupRowValue(row.values, column);
  if (lookedUp.found) {
    return lookedUp.value;
  }

  const effectiveMode = row.mode ?? (row.values ? 'values' : 'auto');

  // 3. 仅取值模式（典型为后端全量汇总行）：首列无映射值时回退行标题，其余列留空。
  if (effectiveMode === 'values') {
    return colIndex === 0 ? row.label ?? null : null;
  }

  // 4. 自动模式：多行汇总中若首列配置了行标题（如「本页小计」），优先于列上的静态文案（如「合计」）。
  if (
    colIndex === 0 &&
    row.label !== undefined &&
    !isDynamicColumnSummary(option)
  ) {
    return row.label;
  }

  if (option === undefined) {
    return colIndex === 0 ? row.label ?? null : null;
  }

  if (isSummaryRenderFn<RecordType>(option)) {
    return option(context);
  }

  if (isSummaryAggregator(option)) {
    const result = computeSummaryAggregate(
      context.records,
      column.dataIndex as SummaryDataIndex | undefined,
      option,
    );
    return result === null ? '-' : result;
  }

  if (isColumnSummaryConfig<RecordType>(option)) {
    const result = computeSummaryAggregate(
      context.records,
      column.dataIndex as SummaryDataIndex | undefined,
      option.type,
    );
    if (result === null) {
      return option.emptyText ?? '-';
    }
    return option.format ? option.format(result, context) : result;
  }

  return column.summary as React.ReactNode;
}
