import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { unstable_batchedUpdates } from 'react-dom';
import { useMergeState } from '../../../hooks/useMergeState';
import type { TableColumn } from '../types/column';
import type { TableColumnState } from '../types/type';
import {
  collectColumnGroupKeys,
  collectColumnMeta,
  normalizeColumnState,
} from '../util/columns';

export interface UseColumnStateOptions<RecordType = Record<string, unknown>> {
  columns: readonly TableColumn<RecordType>[];
  value?: TableColumnState;
  defaultValue?: TableColumnState;
  onChange?: (state: TableColumnState) => void;
}

const useColumnState = <RecordType = Record<string, unknown>>(
  options: UseColumnStateOptions<RecordType>,
) => {
  const { columns, value, defaultValue, onChange } = options;
  const columnMeta = useMemo(() => collectColumnMeta(columns), [columns]);
  const validGroupKeys = useMemo(
    () => collectColumnGroupKeys(columns),
    [columns],
  );
  // useMergeState 按属性是否存在判断受控，非受控时省略 value。
  const [mergedState, setColumnState] = useMergeState<TableColumnState>(
    value === undefined
      ? { defaultValue: defaultValue ?? [], onChange }
      : { value, onChange },
  );
  const committedState = useMemo(
    () => normalizeColumnState(columnMeta, mergedState, validGroupKeys),
    [columnMeta, mergedState, validGroupKeys],
  );
  const [previewWidth, setPreviewWidth] = useState<{
    key: string;
    width: number;
  } | null>(null);

  const committedRef = useRef(committedState);
  committedRef.current = committedState;

  useEffect(() => {
    setPreviewWidth(null);
  }, [value]);

  // 拖动预览只驱动当前表格渲染，不提前触发 onChange；取消时清除即可回到原宽。
  const columnState = useMemo(() => {
    if (!previewWidth) return committedState;
    const index = committedState.findIndex(
      (item) => item.key === previewWidth.key,
    );
    if (index < 0 || committedState[index].width === previewWidth.width) {
      return committedState;
    }
    const next = [...committedState];
    next[index] = { ...next[index], width: previewWidth.width };
    return next;
  }, [committedState, previewWidth]);

  const previewColumnWidth = useCallback((key: string, width: number) => {
    setPreviewWidth((current) =>
      current?.key === key && current.width === width
        ? current
        : { key, width },
    );
  }, []);

  const cancelColumnWidthPreview = useCallback(() => {
    setPreviewWidth(null);
  }, []);

  const setColumnWidth = useCallback(
    (key: string, width: number) => {
      unstable_batchedUpdates(() => {
        setPreviewWidth(null);
        const index = committedRef.current.findIndex(
          (item) => item.key === key && item.width !== width,
        );
        if (index < 0) return;
        const next = [...committedRef.current];
        next[index] = { ...next[index], width };
        setColumnState(next);
      });
    },
    [setColumnState],
  );

  /** 直接提交下一份已计算好的列状态（用于整组换位或跨分组变更 parentKey）。 */
  const commitColumnState = useCallback(
    (next: TableColumnState) => {
      if (next === committedRef.current) return;
      setColumnState(next);
    },
    [setColumnState],
  );

  /** 读取当前最新已提交列状态，供拖拽事件回调保持引用稳定。 */
  const getCommittedState = useCallback(() => committedRef.current, []);

  const moveColumn = useCallback(
    (fromKey: string, toKey: string) => {
      if (fromKey === toKey) return;
      const fromIndex = committedRef.current.findIndex(
        (item) => item.key === fromKey,
      );
      const toIndex = committedRef.current.findIndex(
        (item) => item.key === toKey,
      );
      if (fromIndex < 0 || toIndex < 0) return;
      const next = [...committedRef.current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      setColumnState(next);
    },
    [setColumnState],
  );

  return {
    columnState,
    committedState,
    setColumnState,
    previewColumnWidth,
    cancelColumnWidthPreview,
    setColumnWidth,
    commitColumnState,
    getCommittedState,
    moveColumn,
  };
};

export type UseColumnStateReturn = ReturnType<typeof useColumnState>;
export default useColumnState;
