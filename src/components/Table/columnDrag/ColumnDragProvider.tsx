import type { ClientRect, CollisionDetection, Modifier } from '@dnd-kit/core';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useDndContext,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { getEventCoordinates } from '@dnd-kit/utilities';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { lockBodyInteraction } from '../../../utils/bodyInteractionLock';
import { useStyles } from '../style';
import type {
  ColumnDropPlacement,
  TableColumnKey,
  TableColumnState,
} from '../types/type';
import type { ColumnDragTree } from '../util/columns';
import {
  computeColumnDragMotions,
  EMPTY_MOTION_MAP,
  type ColumnDragMotion,
} from './motion';
import {
  getSameLevelSegmentSiblings,
  hasAnyValidDropPlacement,
  isSameLevelSwap,
  resolveDropIntent,
  toPublicDragNode,
  type NormalizedColumnDragOptions,
  type ResolvedColumnDrop,
} from './rules';
import { applyColumnDrop } from './state';

/** 非 tree 模式下仅水平换位，将浮层锁定在表头水平导轨上。 */
const restrictToHorizontalAxis: Modifier = ({ transform }) => ({
  ...transform,
  y: 0,
});
const HORIZONTAL_MODIFIERS: Modifier[] = [restrictToHorizontalAxis];

/** 跨分组或移入分组（inside）时的视觉落点指示器。 */
export interface ColumnDropIndicator {
  key: TableColumnKey;
  placement: ColumnDropPlacement;
}

/** 列拖拽运行时上下文（供表头 Hook 读取树索引、规则与落点提示）。 */
export interface ColumnDragRuntimeValue<RecordType = Record<string, unknown>> {
  tree: ColumnDragTree<RecordType>;
  options: NormalizedColumnDragOptions<RecordType>;
  dropIndicator: ColumnDropIndicator | null;
  consumeClick: () => boolean;
}

const EMPTY_TREE: ColumnDragTree<unknown> = {
  nodes: new Map(),
  sortableKeys: [],
  visibleLeafColumns: [],
};

const DEFAULT_OPTIONS: NormalizedColumnDragOptions<unknown> = {
  enabled: false,
  mode: 'same-group',
  maxDepth: Number.POSITIVE_INFINITY,
  allowEmptyGroup: false,
};

export const ColumnDragRuntimeContext = createContext<
  ColumnDragRuntimeValue<unknown>
>({
  tree: EMPTY_TREE,
  options: DEFAULT_OPTIONS,
  dropIndicator: null,
  consumeClick: () => false,
});

const ColumnMotionContext =
  createContext<ReadonlyMap<TableColumnKey, ColumnDragMotion>>(
    EMPTY_MOTION_MAP,
  );

/** 读取指定列在拖拽期间的实时换位偏移；非拖拽期返回 null，避免冗余样式。 */
export function useColumnDragMotion(
  columnKey?: TableColumnKey,
): ColumnDragMotion | null {
  const motions = useContext(ColumnMotionContext);
  if (columnKey === undefined) return null;
  return motions.get(columnKey) ?? null;
}

/**
 * 位于 DndContext 内部的桥接层：
 * 1. 把实时测得的 `droppableRects` 同步给外层事件回调，用于精确计算三段热区；
 * 2. 结合当前落点意图计算整列/整组换位偏移，驱动 HeaderCell 与 BodyCell 同步滑动。
 */
function ColumnMotionStage<RecordType>({
  sourceKey,
  intent,
  rtl,
  tree,
  droppableRectsRef,
  children,
}: {
  sourceKey: TableColumnKey | null;
  intent: ResolvedColumnDrop<RecordType> | null;
  rtl: boolean;
  tree: ColumnDragTree<RecordType>;
  droppableRectsRef: React.MutableRefObject<Map<string | number, ClientRect>>;
  children: React.ReactNode;
}) {
  const { droppableRects } = useDndContext();
  droppableRectsRef.current = droppableRects;

  const motions = useMemo(
    () =>
      computeColumnDragMotions({
        sourceKey,
        intent,
        rtl,
        tree,
        droppableRects,
      }),
    [intent, droppableRects, rtl, sourceKey, tree],
  );

  return (
    <ColumnMotionContext.Provider value={motions}>
      {children}
    </ColumnMotionContext.Provider>
  );
}

export interface ColumnDragProviderProps<RecordType = Record<string, unknown>> {
  children: React.ReactNode;
  tree: ColumnDragTree<RecordType>;
  options: NormalizedColumnDragOptions<RecordType>;
  getCommittedState: () => TableColumnState;
  onCommitState: (next: TableColumnState) => void;
}

/**
 * 列拖拽编排层：
 * - 统一管理 DndContext、SortableContext、碰撞过滤与三段热区落点解析；
 * - 同级换位（含父分组整组换位）走实时水平滑动动画；
 * - 跨分组插入与移入分组（inside）走边线 / 分组框高亮提示；
 * - 拖拽结束抑制松手后的误触排序点击，取消（Esc）立即恢复原状。
 */
export function ColumnDragProvider<RecordType>({
  children,
  tree,
  options,
  getCommittedState,
  onCommitState,
}: ColumnDragProviderProps<RecordType>) {
  const { styles } = useStyles();
  const [activeKey, setActiveKey] = useState<TableColumnKey | null>(null);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [dropIntent, setDropIntent] =
    useState<ResolvedColumnDrop<RecordType> | null>(null);

  const droppableRectsRef = useRef<Map<string | number, ClientRect>>(new Map());
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const rtlRef = useRef(false);
  const suppressClickRef = useRef(false);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const releaseBodyRef = useRef<(() => void) | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  /**
   * 碰撞检测两阶段策略：
   * 1. 先按 `hasAnyValidDropPlacement` 筛出满足硬约束 / mode / canDrop 的合法目标（保留源节点自身）；
   * 2. 若指针正直接悬停在某个表头格内：仅返回其中合法的目标；若正悬停在被规则禁止的表头上，
   *    直接返回空数组，防止回退吸附到旁边的其他列造成误换位；
   * 3. 仅当指针垂直偏离整个表头区域（不在任何表头格内）时，回退到同级兄弟的 `closestCenter`。
   */
  const collisionDetection = useCallback<CollisionDetection>(
    (args) => {
      const source = tree.nodes.get(String(args.active.id));
      if (!source) return [];

      const eligibleIds = new Set<TableColumnKey>([source.key]);
      const eligibleDroppables = args.droppableContainers.filter(
        (container) => {
          const targetKey = String(container.id);
          if (targetKey === source.key) return true;
          const target = tree.nodes.get(targetKey);
          const valid =
            target !== undefined &&
            hasAnyValidDropPlacement(source, target, tree, options);
          if (valid) eligibleIds.add(targetKey);
          return valid;
        },
      );

      if (!eligibleDroppables.length) return [];

      if (args.pointerCoordinates) {
        const rawHits = pointerWithin(args);
        if (rawHits.length) {
          return rawHits.filter((hit) => eligibleIds.has(String(hit.id)));
        }
      }

      // 指针偏离表头垂直区域时，优先在同级连续兄弟间做中心点回退，保持顺滑水平换位。
      const sameLevelSet = new Set(getSameLevelSegmentSiblings(source, tree));
      const sameLevelDroppables = eligibleDroppables.filter((container) =>
        sameLevelSet.has(String(container.id)),
      );
      return closestCenter({
        ...args,
        droppableContainers: sameLevelDroppables.length
          ? sameLevelDroppables
          : eligibleDroppables,
      });
    },
    [options, tree],
  );

  /** 仅在 source / target / placement 实际变化时更新状态，避免普通 mousemove 反复重渲染。 */
  const updateDropIntent = useCallback(
    (
      sourceId: TableColumnKey,
      overId: TableColumnKey | null,
      pointerX: number | null,
    ): ResolvedColumnDrop<RecordType> | null => {
      const source = tree.nodes.get(sourceId);
      const target = overId ? tree.nodes.get(overId) : undefined;
      const targetRect = overId
        ? droppableRectsRef.current.get(overId)
        : undefined;

      const next =
        source && target && targetRect
          ? resolveDropIntent({
              source,
              target,
              targetRect,
              pointerX,
              rtl: rtlRef.current,
              tree,
              options,
            })
          : null;

      setDropIntent((current) => {
        if (
          current?.source.key === next?.source.key &&
          current?.target.key === next?.target.key &&
          current?.placement === next?.placement
        ) {
          return current;
        }
        return next;
      });
      return next;
    },
    [options, tree],
  );

  const clearDragSession = useCallback(() => {
    releaseBodyRef.current?.();
    releaseBodyRef.current = null;
    pointerStartRef.current = null;
    setActiveKey(null);
    setActiveLabel(null);
    setDropIntent(null);
    clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      suppressClickRef.current = false;
    });
  }, []);

  useEffect(
    () => () => {
      releaseBodyRef.current?.();
      clearTimeout(clickTimerRef.current);
    },
    [],
  );

  const consumeClick = useCallback(() => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    clearTimeout(clickTimerRef.current);
    return true;
  }, []);

  // 同级换位直接通过列滑动表达落点；跨组插入与 inside 移入则显示边线或分组高亮框。
  const dropIndicator = useMemo<ColumnDropIndicator | null>(() => {
    if (!dropIntent) return null;
    if (
      isSameLevelSwap(
        dropIntent.source,
        dropIntent.target,
        dropIntent.placement,
      )
    ) {
      return null;
    }
    return {
      key: dropIntent.target.key,
      placement: dropIntent.placement,
    };
  }, [dropIntent]);

  const runtimeValue = useMemo(
    () =>
      ({
        tree,
        options,
        dropIndicator,
        consumeClick,
      } as ColumnDragRuntimeValue<unknown>),
    [consumeClick, dropIndicator, options, tree],
  );

  const sortableItems = useMemo(
    () => [...tree.sortableKeys],
    [tree.sortableKeys],
  );

  return (
    <ColumnDragRuntimeContext.Provider value={runtimeValue}>
      <DndContext
        sensors={sensors}
        modifiers={options.mode === 'tree' ? undefined : HORIZONTAL_MODIFIERS}
        collisionDetection={collisionDetection}
        onDragStart={({ active, activatorEvent }) => {
          clearTimeout(clickTimerRef.current);
          suppressClickRef.current = true;
          releaseBodyRef.current?.();
          releaseBodyRef.current = lockBodyInteraction('grabbing');
          pointerStartRef.current = getEventCoordinates(activatorEvent);
          const getDirection = active.data.current?.getDirection as
            | (() => string)
            | undefined;
          rtlRef.current = getDirection?.() === 'rtl';
          const getLabel = active.data.current?.getLabel as
            | (() => string)
            | undefined;
          const key = String(active.id);
          setActiveKey(key);
          setActiveLabel(getLabel?.() || key);
          setDropIntent(null);
        }}
        onDragMove={({ active, over, delta }) => {
          const pointerX = pointerStartRef.current
            ? pointerStartRef.current.x + delta.x
            : null;
          updateDropIntent(
            String(active.id),
            over ? String(over.id) : null,
            pointerX,
          );
        }}
        onDragOver={({ active, over, delta }) => {
          const pointerX = pointerStartRef.current
            ? pointerStartRef.current.x + delta.x
            : null;
          updateDropIntent(
            String(active.id),
            over ? String(over.id) : null,
            pointerX,
          );
        }}
        onDragEnd={({ active, over, delta }) => {
          const pointerX = pointerStartRef.current
            ? pointerStartRef.current.x + delta.x
            : null;
          // 以松手瞬间的实时落点为准；若当前处于禁止区域（返回 null），不得回退提交上一帧意图。
          const finalIntent = updateDropIntent(
            String(active.id),
            over ? String(over.id) : null,
            pointerX,
          );

          if (finalIntent) {
            const committed = getCommittedState();
            const nextState = applyColumnDrop(
              committed,
              tree,
              finalIntent.source.key,
              finalIntent.target.key,
              finalIntent.placement,
            );
            if (nextState !== committed) {
              onCommitState(nextState);
              options.onDragEnd?.({
                source: toPublicDragNode(finalIntent.source),
                target: toPublicDragNode(finalIntent.target),
                placement: finalIntent.placement,
              });
            }
          }
          clearDragSession();
        }}
        onDragCancel={clearDragSession}
      >
        <SortableContext
          items={sortableItems}
          strategy={horizontalListSortingStrategy}
        >
          <ColumnMotionStage
            sourceKey={activeKey}
            intent={dropIntent}
            rtl={rtlRef.current}
            tree={tree}
            droppableRectsRef={droppableRectsRef}
          >
            {children}
          </ColumnMotionStage>
        </SortableContext>
        <DragOverlay dropAnimation={null}>
          {activeLabel ? (
            <div className={styles.dragOverlay}>{activeLabel}</div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </ColumnDragRuntimeContext.Provider>
  );
}
