import type { ElementType, ReactNode } from 'react';
import React, { createContext, useContext, useMemo } from 'react';
import { ColumnDragProvider, normalizeColumnDragOptions } from '../columnDrag';
import type { ColumnDragOptions, TableColumnState } from '../types/type';
import type { ColumnDragTree } from '../util/columns';

export interface HeaderContextValue {
  headerCell?: ElementType;
  columnDrag: boolean;
  columnResize: boolean;
  previewColumnWidth: (key: string, width: number) => void;
  cancelColumnWidthPreview: () => void;
  setColumnWidth: (key: string, width: number) => void;
}

const HeaderContext = createContext<HeaderContextValue | null>(null);

export function useHeaderContext(): HeaderContextValue {
  const context = useContext(HeaderContext);
  if (!context) {
    throw new Error('useHeaderContext must be used within HeaderProvider');
  }
  return context;
}

export interface HeaderProviderProps<RecordType = Record<string, unknown>> {
  headerCell?: ElementType;
  columnDrag: boolean | ColumnDragOptions<RecordType>;
  columnResize: boolean;
  previewColumnWidth: (key: string, width: number) => void;
  cancelColumnWidthPreview: () => void;
  setColumnWidth: (key: string, width: number) => void;
  dragTree: ColumnDragTree<RecordType>;
  getCommittedState: () => TableColumnState;
  onCommitState: (next: TableColumnState) => void;
  children: ReactNode;
}

/** 表头交互上下文：统一收口列宽调整、列拖拽（含分组/树规则）与自定义表头单元格，与行拖拽解耦。 */
export function HeaderProvider<RecordType>({
  headerCell,
  columnDrag,
  columnResize,
  previewColumnWidth,
  cancelColumnWidthPreview,
  setColumnWidth,
  dragTree,
  getCommittedState,
  onCommitState,
  children,
}: HeaderProviderProps<RecordType>) {
  const dragOptions = useMemo(
    () => normalizeColumnDragOptions(columnDrag),
    [columnDrag],
  );

  const value = useMemo<HeaderContextValue>(
    () => ({
      headerCell,
      columnDrag: dragOptions.enabled,
      columnResize,
      previewColumnWidth,
      cancelColumnWidthPreview,
      setColumnWidth,
    }),
    [
      headerCell,
      dragOptions.enabled,
      columnResize,
      previewColumnWidth,
      cancelColumnWidthPreview,
      setColumnWidth,
    ],
  );

  return (
    <HeaderContext.Provider value={value}>
      <ColumnDragProvider
        tree={dragTree}
        options={dragOptions}
        getCommittedState={getCommittedState}
        onCommitState={onCommitState}
      >
        {children}
      </ColumnDragProvider>
    </HeaderContext.Provider>
  );
}

export default HeaderContext;
