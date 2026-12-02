import type { TableProps as AntdTableProps } from 'antd';
import { useCallback, useMemo, useRef } from 'react';
import { useMergeState } from '../../../hooks/useMergeState';
import type { TableRowKey } from '../types/type';
import { toRowId } from './tree';

interface UseTreeExpandableOptions<RecordType> {
  /** 仅在 tree 行拖拽模式下接管展开态以支持悬停自动展开与可见行追踪。 */
  treeMode: boolean;
  childrenKey: string;
  expandableKeys: readonly TableRowKey[];
  expandable?: AntdTableProps<RecordType>['expandable'];
}

/**
 * 统一管理树形行拖拽所需的展开状态（基于 Antd v5 `expandable` 规范）：
 * - 受控时仅通知外部回调不强改状态，非受控时本地维护展开列表；
 * - 暴露 `expandRow` 供悬停自动展开折叠父行、以及移入子行后自动展开父行使用。
 */
export function useTreeExpandable<RecordType>(
  options: UseTreeExpandableOptions<RecordType>,
) {
  const { treeMode, childrenKey, expandableKeys, expandable } = options;

  const controlledKeys = expandable?.expandedRowKeys;
  const defaultExpandedRowKeys = expandable?.defaultExpandedRowKeys;
  const defaultExpandAllRows = expandable?.defaultExpandAllRows;
  const userOnExpand = expandable?.onExpand;
  const userOnExpandedRowsChange = expandable?.onExpandedRowsChange;

  const [expandedKeys, setExpandedKeys] = useMergeState<readonly TableRowKey[]>(
    controlledKeys === undefined
      ? {
          defaultValue: () =>
            defaultExpandedRowKeys
              ? [...defaultExpandedRowKeys]
              : defaultExpandAllRows
              ? [...expandableKeys]
              : [],
        }
      : { value: controlledKeys },
  );

  const expandedKeysRef = useRef(expandedKeys);
  expandedKeysRef.current = expandedKeys;

  const expandedIdSet = useMemo(
    () => new Set(expandedKeys.map(toRowId)),
    [expandedKeys],
  );

  const handleExpand = useCallback(
    (expanded: boolean, record: RecordType, key: TableRowKey) => {
      const targetId = toRowId(key);
      const current = expandedKeysRef.current;
      const exists = current.some((item) => toRowId(item) === targetId);
      if (expanded && exists) return;
      if (!expanded && !exists) return;

      const next = expanded
        ? [...current, key]
        : current.filter((item) => toRowId(item) !== targetId);
      setExpandedKeys(next);
      userOnExpand?.(expanded, record);
      userOnExpandedRowsChange?.(next);
    },
    [setExpandedKeys, userOnExpand, userOnExpandedRowsChange],
  );

  /** 拖拽悬停或落入折叠父行时调用：确保该父行展开。 */
  const expandRow = useCallback(
    (key: TableRowKey, record: RecordType) => {
      handleExpand(true, record, key);
    },
    [handleExpand],
  );

  const mergedExpandable = useMemo<
    AntdTableProps<RecordType>['expandable']
  >(() => {
    if (!treeMode) return expandable;
    return {
      ...expandable,
      childrenColumnName: childrenKey,
      expandedRowKeys: expandedKeys,
      onExpand: (expanded, record) => {
        // 交由 onExpandedRowsChange 同步最新列表，这里先透传业务回调。
        userOnExpand?.(expanded, record);
      },
      onExpandedRowsChange: (keys) => {
        setExpandedKeys(keys);
        userOnExpandedRowsChange?.(keys);
      },
    };
  }, [
    childrenKey,
    expandable,
    expandedKeys,
    setExpandedKeys,
    treeMode,
    userOnExpand,
    userOnExpandedRowsChange,
  ]);

  return {
    expandedIdSet,
    expandRow,
    mergedExpandable,
  };
}
