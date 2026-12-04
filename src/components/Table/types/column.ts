import { ColumnGroupType, ColumnType } from 'antd/es/table';
import type { ColumnSummaryOption, TableColumnKey } from './type';

interface TableColumnBaseOptions {
  /** 唯一列标识，排序、显隐、宽度与汇总均以此关联。 */
  key: TableColumnKey;
  /** 是否允许通过列设置隐藏，默认允许；原生 hidden 仍优先。 */
  hideable?: boolean;
  /** 是否允许调整此列宽度。 */
  resizable?: boolean;
  /** 锁定此列在当前布局中的位置，禁止拖动或跨越该列。默认关闭。 */
  lockPosition?: boolean;
}

/** 不含 `summary` 的叶子列基础定义（供汇总上下文引用，避免类型循环递归）。 */
export type TableLeafColumnBase<RecordType = Record<string, unknown>> = Omit<
  ColumnType<RecordType>,
  'key'
> &
  TableColumnBaseOptions;

/** 保留 Antd 叶子列能力，并追加列设置、列宽调整与声明式汇总选项。 */
export type TableLeafColumn<RecordType = Record<string, unknown>> =
  TableLeafColumnBase<RecordType> & {
    /**
     * 声明式汇总配置（按列 key 自动对齐显隐、拖拽换序、分组跨移与偏移列）：
     * - `'sum' | 'avg' | 'count' | 'min' | 'max'`：按 `dataIndex` 自动聚合；
     * - `{ type, format, emptyText, treeScope }`：带格式化与口径的聚合配置；
     * - `(context) => ReactNode`：自定义汇总计算与渲染；
     * - 静态 `ReactNode`（如 `'合计'`）：直接展示汇总标签。
     */
    summary?: ColumnSummaryOption<RecordType>;
  };

/**
 * 分组列保留嵌套结构；固定属性可由父分组传给子列。
 * 若该分组需要参与父分组互换或跨组移入，建议提供稳定的 `key`。
 */
export type TableColumnGroup<RecordType = Record<string, unknown>> = Omit<
  ColumnGroupType<RecordType>,
  'children' | 'key'
> & {
  key?: TableColumnKey;
  /** 锁定此分组及其当前子列的位置，保留已保存的分组归属。默认关闭。 */
  lockPosition?: boolean;
  children: readonly TableColumn<RecordType>[];
};

export type TableColumn<RecordType = Record<string, unknown>> =
  | TableLeafColumn<RecordType>
  | TableColumnGroup<RecordType>;

export interface ColumnMeta<RecordType> {
  key: TableColumnKey;
  column: TableLeafColumn<RecordType>;
  groupPath: string;
  hideable: boolean;
  resizable: boolean;
  /** 原始列定义中的默认父分组 key；位于顶层时为 null。 */
  defaultParentKey?: TableColumnKey | null;
}

/** 表头单元格内部交互元数据（由 processColumns 注入，HeaderCell 消费后不透传到 DOM）。 */
export interface HeaderCellInteraction {
  key: TableColumnKey;
  type: 'leaf' | 'group';
  parentKey: TableColumnKey | null;
  fixed: boolean;
  resizable: boolean;
  minWidth?: number;
}
