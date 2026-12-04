import type { TableProps as AntdTableProps } from 'antd';
import type { TableRef as AntdTableRef } from 'antd/es/table';
import type React from 'react';
import type { TableColumn, TableLeafColumnBase } from './column';

export type TableRef = AntdTableRef;

export type TableColumnKey = string;

export type TableRowKey = React.Key;

/** 内置汇总数值聚合方式。 */
export type SummaryAggregator = 'sum' | 'avg' | 'count' | 'min' | 'max';

/** 树形数据前端聚合时的统计口径：仅顶层行 / 仅叶子行 / 全部节点。 */
export type SummaryTreeScope = 'top' | 'leaf' | 'all';

/** 汇总单元格自定义渲染与格式化上下文。 */
export interface SummaryCellRenderContext<
  RecordType = Record<string, unknown>,
> {
  /** Antd `summary(pageData)` 传入的当前页数据。 */
  pageData: readonly RecordType[];
  /** 按生效 `treeScope` 展平后的待聚合记录集合（平铺数据等同 `pageData`）。 */
  records: readonly RecordType[];
  /** 表格完整 `dataSource` 引用。 */
  dataSource: readonly RecordType[];
  /** 当前叶子列定义。 */
  column: TableLeafColumnBase<RecordType>;
  /** 当前叶子列 key。 */
  columnKey: TableColumnKey;
  /** 所属汇总行 key（单行模式默认为 `'summary'`）。 */
  rowKey: React.Key;
  /** 所属汇总行下标（0 起）。 */
  rowIndex: number;
}

/** 列级汇总配置对象：支持内置聚合 + 自定义格式化、空值兜底与列级树形口径覆盖。 */
export interface ColumnSummaryConfig<RecordType = Record<string, unknown>> {
  /** 内置聚合算法。 */
  type: SummaryAggregator;
  /** 自定义数值格式化（如千分位、保留小数、追加单位）。 */
  format?: (
    value: number,
    context: SummaryCellRenderContext<RecordType>,
  ) => React.ReactNode;
  /** 无有效可聚合数值时的占位内容，默认 `'-'`。 */
  emptyText?: React.ReactNode;
  /** 覆盖表级/行级 `treeScope`，按列单独指定树形聚合口径。 */
  treeScope?: SummaryTreeScope;
}

/**
 * 叶子列 `summary` 声明：
 * - `'sum' | 'avg' | 'count' | 'min' | 'max'`：按 `dataIndex` 自动聚合；
 * - `ColumnSummaryConfig`：带格式化/精度/口径的对象配置；
 * - `(context) => ReactNode`：自定义计算与渲染；
 * - 静态 `ReactNode`（如 `'合计'`）：直接展示汇总标签。
 */
export type ColumnSummaryOption<RecordType = Record<string, unknown>> =
  | SummaryAggregator
  | ColumnSummaryConfig<RecordType>
  | ((context: SummaryCellRenderContext<RecordType>) => React.ReactNode)
  | React.ReactNode;

/** 单条汇总行配置（支持多行小计/总计与后端返回汇总对象）。 */
export interface SummaryRowConfig<RecordType = Record<string, unknown>> {
  /** 汇总行唯一 key。 */
  key: React.Key;
  /** 行标题（默认渲染在首个可见数据列，除非该列显式提供了 `values` 或 `renderCell`）。 */
  label?: React.ReactNode;
  /**
   * 单元格取值来源：
   * - `'auto'`：复用各叶子列上的 `column.summary` 规则自动计算；
   * - `'values'`：仅从 `values` 映射读取（典型用于后端全量总计）；
   * 默认：传入了 `values` 时按 `'values'`，否则按 `'auto'`。
   */
  mode?: 'auto' | 'values';
  /** 按列 `key` 或 `dataIndex` 提供的静态汇总值（如后端返回的总计数据对象）。 */
  values?: Partial<Record<TableColumnKey, React.ReactNode>> &
    Record<string, React.ReactNode>;
  /** 覆盖该行对某列的渲染；返回 `undefined` 时继续回退默认解析逻辑。 */
  renderCell?: (
    context: SummaryCellRenderContext<RecordType>,
  ) => React.ReactNode;
  /** 行级覆盖树形聚合口径。 */
  treeScope?: SummaryTreeScope;
  /** 自定义汇总行类名。 */
  className?: string;
}

/** 表级声明式汇总栏配置（按可见叶子列自动对齐，兼容列拖拽、显隐、分组、选择列与固定列）。 */
export interface TableSummaryConfig<RecordType = Record<string, unknown>> {
  /** 汇总栏固定位置：`true` / `'bottom'` 吸底，`'top'` 吸顶，`false` 随表体滚动。默认 `false`。 */
  fixed?: boolean | 'top' | 'bottom';
  /** 树形数据前端聚合口径，默认 `'top'`（仅统计顶层行，避免父子重复累加）。 */
  treeScope?: SummaryTreeScope;
  /** 树形子节点字段名；缺省时依次读取 `expandable.childrenColumnName`、`'children'`。 */
  childrenKey?: string;
  /** 无数据时是否仍展示汇总栏，默认 `false`（空表隐藏）。 */
  showWhenEmpty?: boolean;
  /** 单行快捷模式下，当首列未配置 `column.summary` 时的默认汇总标签。 */
  label?: React.ReactNode;
  /** 多行汇总配置（如「本页小计」+「全部合计」）；缺省时按各列 `column.summary` 自动生成单行。 */
  rows?: readonly SummaryRowConfig<RecordType>[];
}

/** 行拖拽放置方位：目标行上方、下方，或移入目标行成为子行（tree 模式）。 */
export type RowDropPlacement = 'before' | 'after' | 'inside';

/**
 * 行拖拽模式：
 * - `flat`（默认）：平铺列表排序，仅调整顶层行顺序（实时垂直换位动画）；
 * - `tree`：树形拖拽，支持同级排序、跨父节点移动整棵子树及移入某行成为子行。
 */
export type RowDragMode = 'flat' | 'tree';

/** 参与行拖拽规则判定的节点描述（覆盖平铺行与树形节点）。 */
export interface RowDragNode<RecordType = Record<string, unknown>> {
  /** 行唯一标识（按 rowKey 解析）。 */
  key: TableRowKey;
  /** 原始行数据记录。 */
  record: RecordType;
  /** 当前父行 key；顶层行为 null。 */
  parentKey: TableRowKey | null;
  /** 所在层级深度（顶层为 1，二级子行为 2，以此类推）。 */
  depth: number;
  /** 在当前同级数组中的下标。 */
  index: number;
  /** 当前节点是否包含子行。 */
  hasChildren: boolean;
}

/** 行拖拽落点上下文，供 `canDrop` 规则判定使用。 */
export interface RowDropContext<RecordType = Record<string, unknown>> {
  source: RowDragNode<RecordType>;
  target: RowDragNode<RecordType>;
  placement: RowDropPlacement;
}

/** 行拖拽完成后的事件载荷；调用方可将 `nextDataSource` 直接写回状态。 */
export interface RowDragEndEvent<RecordType = Record<string, unknown>>
  extends RowDropContext<RecordType> {
  /** 不可变生成的新数据源（仅浅拷贝变动路径）。 */
  nextDataSource: RecordType[];
}

/** 行拖拽配置项：无拖动手柄，整行移入提示可拖与否，支持平铺与树形自定义规则。 */
export interface RowDragOptions<RecordType = Record<string, unknown>> {
  /** 拖拽模式，默认 `'flat'`。 */
  mode?: RowDragMode;
  /** 树形子节点字段名；缺省时依次读取 `expandable.childrenColumnName`、`'children'`。 */
  childrenKey?: string;
  /** 树形模式允许的最大层级深度（顶层为 1，会连同被拖子树高度一并校验）。 */
  maxDepth?: number;
  /** 树形模式下悬停于折叠父行上自动展开的延迟（毫秒），默认 `500`；传 `false` 关闭。 */
  autoExpandDelay?: number | false;
  /** 自定义某行是否允许拖动；返回 `false` 时移入显示 `not-allowed` 且禁止拖起。 */
  canDrag?: (node: RowDragNode<RecordType>) => boolean;
  /** 自定义落点判定：决定 `source` 能否以 `before` / `after` / `inside` 落到 `target`。 */
  canDrop?: (context: RowDropContext<RecordType>) => boolean;
  /** 有效落位后的回调（可与顶层 `onRowDragEnd` 配合或单独使用）。 */
  onDragEnd?: (event: RowDragEndEvent<RecordType>) => void;
}

/** 列拖拽放置方位：同级前/后换位，或移入目标分组成为子列。 */
export type ColumnDropPlacement = 'before' | 'after' | 'inside';

/**
 * 列拖拽预设模式：
 * - `same-group`（默认）：仅允许同一分组内连续的非固定叶子列互换；
 * - `sibling`：允许同级非固定叶子列与父分组各自整块互换；
 * - `tree`：支持父分组同级互换、叶子列跨分组移动以及拖入已有分组成为子列。
 */
export type ColumnDragMode = 'same-group' | 'sibling' | 'tree';

/** 参与列拖拽规则判定的节点描述（覆盖叶子列与父分组列）。 */
export interface ColumnDragNode<RecordType = Record<string, unknown>> {
  /** 节点唯一 key（分组未显式传 key 时会生成稳定的内部路径 key）。 */
  key: TableColumnKey;
  /** 节点类型：叶子列或分组列。 */
  type: 'leaf' | 'group';
  /** 当前所属父分组 key；顶层列为 null。 */
  parentKey: TableColumnKey | null;
  /** 所在层级深度（顶层为 1，一级分组下的子列为 2，以此类推）。 */
  depth: number;
  /** 是否处于固定列区域（含继承自父分组的 fixed）。 */
  fixed: boolean;
  /** 对应的原始列定义。 */
  column: TableColumn<RecordType>;
}

/** 自定义 `canDrop` 与 `onDragEnd` 收到的拖放上下文。 */
export interface ColumnDropContext<RecordType = Record<string, unknown>> {
  source: ColumnDragNode<RecordType>;
  target: ColumnDragNode<RecordType>;
  placement: ColumnDropPlacement;
}

/** 列拖拽配置项：通过“预设模式 + 原子钩子”自定义可拖范围与落点规则。 */
export interface ColumnDragOptions<RecordType = Record<string, unknown>> {
  /** 预设拖拽模式，默认 `'same-group'`。 */
  mode?: ColumnDragMode;
  /** 允许的最大表头嵌套层级（仅对会增加层级的移入/跨组操作生效）。 */
  maxDepth?: number;
  /** 是否允许移出某个分组的最后一列；默认 `false`，避免分组意外消失。 */
  allowEmptyGroup?: boolean;
  /** 自定义哪些节点允许发起拖拽，固定列和位置锁定的列优先遵循内置约束。 */
  canDrag?: (node: ColumnDragNode<RecordType>) => boolean;
  /**
   * 自定义落点判定：决定 `source` 能否以 `before` / `after` / `inside` 落到 `target`。
   * 返回 `false` 时不会触发换位/移入高亮，松手也不会提交。
   */
  canDrop?: (context: ColumnDropContext<RecordType>) => boolean;
  /** 拖拽成功落位提交后的通知回调。 */
  onDragEnd?: (context: ColumnDropContext<RecordType>) => void;
}

export interface TableColumnStateItem {
  key: TableColumnKey;
  /** 是否显示 */
  visible?: boolean;
  /** 列宽 */
  width?: number;
  /**
   * 动态归属的父分组 key（用于 `tree` 模式下跨分组移动）：
   * - `undefined`：沿用原始 `columns` 中的默认父分组；
   * - `null`：提升到顶层；
   * - `string`：归属到指定分组 key 下。
   */
  parentKey?: TableColumnKey | null;
}

export type TableColumnState = readonly TableColumnStateItem[];

export interface TableProps<RecordType = Record<string, unknown>>
  extends Omit<AntdTableProps<RecordType>, 'columns'> {
  /**
   * @description 自定义组件类名前缀
   */
  prefixCls?: string;
  /** 启用叶子列宽度调整。 */
  columnResize?: boolean;
  /** 启用列拖拽排序。单列或分组可设 `lockPosition: true` 锁定当前位置。 */
  columnDrag?: boolean | ColumnDragOptions<RecordType>;
  /** 启用行拖拽排序（无手柄，移入行显示可拖状态）；传对象可开启 `tree` 模式与自定义规则。 */
  rowDrag?: boolean | RowDragOptions<RecordType>;
  /** 行拖拽落位后的通知回调，返回不可变生成的 `nextDataSource`。 */
  onRowDragEnd?: (event: RowDragEndEvent<RecordType>) => void;
  /**
   * 声明式汇总栏配置（按可见叶子列自动对齐，无需手写 cell index）：
   * - 传 `false` 显式关闭（即便列上声明了 `summary`）；
   * - 传 `true` 或配置对象可定制吸底/吸顶、多行汇总、后端总计与树形统计口径；
   * - 缺省时若任意可见列声明了 `column.summary`，自动启用汇总栏；
   * - 若同时传入 Antd 原生 `summary` 回调，以原生 `summary` 优先。
   */
  summaryConfig?: boolean | TableSummaryConfig<RecordType>;
  /**
   * @description 受控列状态；值为 undefined 时使用内部状态。
   */
  columnState?: TableColumnState;
  /**
   * @description 非受控初始状态，同时作为重置列状态的恢复目标。
   */
  defaultColumnState?: TableColumnState;
  /**
   * @description 显隐、列宽、顺序或归属分组产生实际变化时通知。
   */
  onColumnStateChange?: (state: TableColumnState) => void;
  /**
   * @description 每个叶子列的 key 在整张表中必须唯一。
   */
  columns: readonly TableColumn<RecordType>[];
}
