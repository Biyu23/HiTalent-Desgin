import type {
  ColumnDropPlacement,
  TableColumnKey,
  TableColumnState,
  TableColumnStateItem,
} from '../types/type';
import type { ColumnDragTree } from '../util/columns';

/**
 * 归一化更新单个叶子列项的 `parentKey`：
 * 若目标父分组刚好等于该列在原始 `columns` 中的默认父分组，则省略 `parentKey` 保持状态精简。
 */
function withUpdatedParentKey(
  item: TableColumnStateItem,
  nextParentKey: TableColumnKey | null,
  defaultParentKey: TableColumnKey | null,
): TableColumnStateItem {
  if (nextParentKey === defaultParentKey) {
    if (item.parentKey === undefined) return item;
    const { parentKey: _omitted, ...rest } = item;
    void _omitted;
    return rest;
  }
  if (item.parentKey === nextParentKey) return item;
  return { ...item, parentKey: nextParentKey };
}

/**
 * 根据拖拽落点计算下一份 `TableColumnState`（纯函数，不修改原数组）：
 * 1. 同级叶子换位：移动单列；
 * 2. 父分组互换：把源父分组下全部可见叶子列作为连续块整体移动到目标块之前/之后；
 * 3. 叶子列移入其他分组（inside）或跨组插入（before / after）：同步更新 `parentKey` 并调整顺序；
 * 4. 若最终顺序与归属均无变化，返回原 `committedState` 引用，避免无效触发 `onColumnStateChange`。
 */
export function applyColumnDrop<RecordType>(
  committedState: TableColumnState,
  tree: ColumnDragTree<RecordType>,
  sourceKey: TableColumnKey,
  targetKey: TableColumnKey,
  placement: ColumnDropPlacement,
): TableColumnState {
  const source = tree.nodes.get(sourceKey);
  const target = tree.nodes.get(targetKey);
  if (!source || !target || source.key === target.key) {
    return committedState;
  }

  // 保存的列序可能交错排列多个分组，按当前实际显示顺序移动叶子列。
  const itemsByKey = new Map(committedState.map((item) => [item.key, item]));
  const displayState = tree.visibleLeafColumns.map(
    ({ key }) => itemsByKey.get(key)!,
  );

  const sourceLeafSet = new Set(source.leafKeys);
  const movingItems: TableColumnStateItem[] = [];
  const remaining: TableColumnStateItem[] = [];

  displayState.forEach((item) => {
    if (sourceLeafSet.has(item.key)) movingItems.push(item);
    else remaining.push(item);
  });

  if (!movingItems.length) return committedState;

  // 叶子列支持通过 parentKey 变更归属分组；父分组仅做整块换位，子列保持原归属。
  const nextMovingItems =
    source.type === 'leaf'
      ? movingItems.map((item) =>
          withUpdatedParentKey(
            item,
            placement === 'inside' ? target.key : target.parentKey,
            source.defaultParentKey,
          ),
        )
      : movingItems;

  // 在 remaining 中定位目标覆盖的叶子列范围，确定插入位置。
  const targetLeafSet = new Set(target.leafKeys);
  let firstTargetIndex = -1;
  let lastTargetIndex = -1;

  remaining.forEach((item, index) => {
    if (!targetLeafSet.has(item.key)) return;
    if (firstTargetIndex < 0) firstTargetIndex = index;
    lastTargetIndex = index;
  });

  let insertIndex: number;
  if (firstTargetIndex < 0) {
    // 极端场景（如 allowEmptyGroup=true 时把分组唯一子列拖出到其父分组前后）：保留在原位置。
    insertIndex = displayState.findIndex((item) => sourceLeafSet.has(item.key));
    if (insertIndex < 0) insertIndex = remaining.length;
  } else if (placement === 'before') {
    insertIndex = firstTargetIndex;
  } else {
    // after 或 inside 均插入到目标块末尾之后。
    insertIndex = lastTargetIndex + 1;
  }

  const next = [...remaining];
  next.splice(insertIndex, 0, ...nextMovingItems);

  // 未改变显示顺序或分组时，保留调用方的状态与引用。
  if (next.every((item, index) => item === displayState[index])) {
    return committedState;
  }
  // 只替换可见列的槽位。断点隐藏和用户隐藏的列都保留原位置、宽度与归属。
  let visibleIndex = 0;
  return committedState.map((item) => {
    if (!tree.nodes.has(item.key)) return item;
    return next[visibleIndex++];
  });
}
