import { Table as AntdTable, Grid } from 'antd';
import type { TableRef as AntdTableRef } from 'antd/es/table';
import clsx from 'clsx';
import React, {
  forwardRef,
  memo,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { usePrefixCls } from '../../configProvider/usePrefixCls';
import BodyCell, { BodyCellProvider } from './components/BodyCell';
import BodyRow from './components/BodyRow';
import HeaderCell from './components/HeaderCell';
import { HeaderProvider } from './context/HeaderContext';
import useColumnState from './hooks/useColumnState';
import {
  BodyWrapper,
  buildRowDragTree,
  collectExpandableRowKeys,
  createRowKeyGetter,
  normalizeRowDragOptions,
  RowDragProvider,
  useTreeExpandable,
} from './rowDrag';
import {
  computeAuxColumnOffsets,
  normalizeSummaryConfig,
  TableSummaryRows,
} from './summary';
import type { TableProps, TableRef } from './type';
import { buildProcessedColumns } from './util/columns';

const EMPTY_DATA_SOURCE: readonly never[] = [];

const TABLE_BODY_ELEMENTS = {
  wrapper: 'tbody',
  row: 'tr',
  cell: 'td',
} as const;

const VIRTUAL_BODY_ELEMENTS = {
  wrapper: 'div',
  row: 'div',
  cell: 'div',
} as const;

function InternalTable<RecordType = Record<string, unknown>>(
  props: TableProps<RecordType>,
  ref: React.Ref<TableRef>,
) {
  const {
    prefixCls: customPrefixCls,
    className,
    columnState,
    defaultColumnState,
    onColumnStateChange,
    columnResize = false,
    columnDrag = false,
    rowDrag = false,
    onRowDragEnd,
    summaryConfig,
    summary,
    rowSelection,
    components,
    columns,
    dataSource,
    rowKey,
    expandable,
    ...restProps
  } = props;

  const prefixCls = usePrefixCls('table', customPrefixCls);
  const tableRef = useRef<AntdTableRef>(null);

  const column = useColumnState({
    columns,
    value: columnState,
    defaultValue: defaultColumnState,
    onChange: onColumnStateChange,
  });

  const screens = Grid.useBreakpoint();
  // 表格、拖拽与汇总共用当前断点下的列序。
  const { antdColumns, dragTree, visibleLeafColumns } = useMemo(
    () => buildProcessedColumns(columns, column.columnState, screens),
    [columns, column.columnState, screens],
  );

  // 函数式表体已完全接管所有行渲染，内置行适配器无法介入，自动关闭行拖拽。
  const customBodyFunction = typeof components?.body === 'function';
  const defaultChildrenKey = expandable?.childrenColumnName ?? 'children';
  const rowDragOptions = useMemo(
    () =>
      normalizeRowDragOptions({
        rowDrag,
        disabledByCustomBody: customBodyFunction,
        defaultChildrenKey,
        onRowDragEnd,
      }),
    [customBodyFunction, defaultChildrenKey, onRowDragEnd, rowDrag],
  );

  const resolvedDataSource = dataSource ?? EMPTY_DATA_SOURCE;
  const getRowKey = useMemo(() => createRowKeyGetter(rowKey), [rowKey]);
  const expandableKeys = useMemo(
    () =>
      rowDragOptions.enabled && rowDragOptions.mode === 'tree'
        ? collectExpandableRowKeys(
            resolvedDataSource,
            getRowKey,
            rowDragOptions.childrenKey,
          )
        : [],
    [
      getRowKey,
      resolvedDataSource,
      rowDragOptions.childrenKey,
      rowDragOptions.enabled,
      rowDragOptions.mode,
    ],
  );

  const treeExpand = useTreeExpandable<RecordType>({
    treeMode: rowDragOptions.enabled && rowDragOptions.mode === 'tree',
    childrenKey: rowDragOptions.childrenKey,
    expandableKeys,
    expandable,
  });

  const rowDragTree = useMemo(
    () =>
      rowDragOptions.enabled
        ? buildRowDragTree({
            dataSource: resolvedDataSource,
            getRowKey,
            childrenKey: rowDragOptions.childrenKey,
            treeMode: rowDragOptions.mode === 'tree',
            expandedIdSet: treeExpand.expandedIdSet,
          })
        : { nodes: new Map(), visibleIds: [], expandableKeys: [] },
    [
      getRowKey,
      resolvedDataSource,
      rowDragOptions.childrenKey,
      rowDragOptions.enabled,
      rowDragOptions.mode,
      treeExpand.expandedIdSet,
    ],
  );

  const customBody =
    components?.body && typeof components.body === 'object'
      ? components.body
      : undefined;
  const defaultBody = restProps.virtual
    ? VIRTUAL_BODY_ELEMENTS
    : TABLE_BODY_ELEMENTS;
  const {
    wrapper: bodyWrapper = defaultBody.wrapper,
    row: bodyRow = defaultBody.row,
    cell: bodyCell = defaultBody.cell,
  } = customBody ?? {};

  const tableComponents = useMemo(
    () => ({
      ...components,
      header: { ...components?.header, cell: HeaderCell },
      body:
        typeof components?.body === 'function'
          ? components.body
          : {
              ...customBody,
              wrapper: BodyWrapper,
              row: BodyRow,
              cell: BodyCell,
            },
    }),
    [components, customBody],
  );

  const normalizedSummary = useMemo(
    () =>
      normalizeSummaryConfig({
        summaryConfig,
        visibleLeafColumns,
        hasNativeSummary: Boolean(summary),
        defaultChildrenKey,
      }),
    [defaultChildrenKey, summary, summaryConfig, visibleLeafColumns],
  );

  const summaryOffsets = useMemo(
    () =>
      computeAuxColumnOffsets({
        rowSelection,
        expandable: treeExpand.mergedExpandable,
      }),
    [rowSelection, treeExpand.mergedExpandable],
  );

  const resolvedSummary = useMemo(() => {
    if (summary) return summary;
    if (!normalizedSummary) return undefined;
    return (pageData: readonly RecordType[]) => {
      if (!pageData.length && !normalizedSummary.showWhenEmpty) {
        return null;
      }
      // 必须直接返回 <AntdTable.Summary> 作为根节点，以保留 rc-table 的 fixed 吸顶/吸底识别。
      return (
        <AntdTable.Summary fixed={normalizedSummary.fixed}>
          <TableSummaryRows
            config={normalizedSummary}
            visibleLeafColumns={visibleLeafColumns}
            offsets={summaryOffsets}
            pageData={pageData}
            dataSource={resolvedDataSource}
          />
        </AntdTable.Summary>
      );
    };
  }, [
    normalizedSummary,
    resolvedDataSource,
    summary,
    summaryOffsets,
    visibleLeafColumns,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      get nativeElement() {
        return tableRef.current?.nativeElement as HTMLDivElement;
      },
      scrollTo: (config) => tableRef.current?.scrollTo(config),
    }),
    [],
  );

  return (
    <div className={clsx(prefixCls, className)}>
      <HeaderProvider
        columnDrag={columnDrag}
        columnResize={columnResize}
        headerCell={components?.header?.cell}
        previewColumnWidth={column.previewColumnWidth}
        cancelColumnWidthPreview={column.cancelColumnWidthPreview}
        setColumnWidth={column.setColumnWidth}
        dragTree={dragTree}
        getCommittedState={column.getCommittedState}
        onCommitState={column.commitColumnState}
      >
        <RowDragProvider
          bodyWrapper={bodyWrapper}
          bodyRow={bodyRow}
          dataSource={resolvedDataSource}
          getRowKey={getRowKey}
          tree={rowDragTree}
          options={rowDragOptions}
          indentSize={expandable?.indentSize ?? 15}
          expandedIdSet={treeExpand.expandedIdSet}
          expandRow={treeExpand.expandRow}
        >
          <BodyCellProvider cell={bodyCell}>
            <AntdTable<RecordType>
              {...restProps}
              ref={tableRef}
              rowKey={rowKey}
              dataSource={dataSource}
              columns={antdColumns}
              rowSelection={rowSelection}
              components={tableComponents}
              tableLayout={columnResize ? 'fixed' : restProps.tableLayout}
              expandable={treeExpand.mergedExpandable}
              summary={resolvedSummary}
            />
          </BodyCellProvider>
        </RowDragProvider>
      </HeaderProvider>
    </div>
  );
}

const Table = forwardRef(InternalTable) as <
  RecordType = Record<string, unknown>,
>(
  props: TableProps<RecordType> & { ref?: React.Ref<TableRef> },
) => React.ReactElement;

export default memo(Table) as typeof Table;
export type {
  ColumnDragMode,
  ColumnDragNode,
  ColumnDragOptions,
  ColumnDropContext,
  ColumnDropPlacement,
  ColumnSummaryConfig,
  ColumnSummaryOption,
  RowDragEndEvent,
  RowDragMode,
  RowDragNode,
  RowDragOptions,
  RowDropContext,
  RowDropPlacement,
  SummaryAggregator,
  SummaryCellRenderContext,
  SummaryRowConfig,
  SummaryTreeScope,
  TableColumn,
  TableColumnGroup,
  TableColumnKey,
  TableColumnState,
  TableColumnStateItem,
  TableLeafColumn,
  TableProps,
  TableRef,
  TableRowKey,
  TableSummaryConfig,
} from './type';
