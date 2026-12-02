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
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { getEventCoordinates } from '@dnd-kit/utilities';
import type { ElementType, ReactNode } from 'react';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { lockBodyInteraction } from '../../../utils/bodyInteractionLock';
import { useStyles } from '../style';
import type { RowDropPlacement, TableRowKey } from '../types/type';
import { readRowDisplayLabel, useTreeRowFlip } from './flip';
import {
  hasAnyValidRowDrop,
  resolveRowDropIntent,
  toPublicRowNode,
  type NormalizedRowDragOptions,
  type ResolvedRowDrop,
} from './rules';
import { applyRowDrop, type RowDragTree } from './tree';

/** 行拖拽始终沿垂直方向移动，锁定水平位移避免表格横向抖动。 */
const restrictToVerticalAxis: Modifier = ({ transform }) => ({
  ...transform,
  x: 0,
});
const VERTICAL_MODIFIERS: Modifier[] = [restrictToVerticalAxis];

const EMPTY_SETTLED_IDS: ReadonlySet<string> = new Set();
const NOOP_REGISTER_ROW = () => undefined;

/** 树形模式下的目标行放置提示（含层级缩进深度与相邻微距让开信息）。 */
export interface RowDropIndicator {
  id: string;
  placement: RowDropPlacement;
  /** 落点对应的树层级深度（1 起），用于绘制对齐目标层级的缩进引导线与圆点。 */
  depth: number;
  /** 插入缝隙紧邻的另一行（用于 ±2px 微距让开，强化撑开缝隙的手感）。 */
  adjacentGap?: {
    id: string;
    direction: 'up' | 'down';
  };
}

/** 挂在 Table 外层的行拖拽静态配置上下文（不含 DndContext，避免遮蔽表头列拖拽的 DndContext）。 */
export interface RowDragConfigContextValue<
  RecordType = Record<string, unknown>,
> {
  bodyWrapper: ElementType;
  bodyRow: ElementType;
  dataSource: readonly RecordType[];
  getRowKey: (record: RecordType, index?: number) => TableRowKey | null;
  tree: RowDragTree<RecordType>;
  options: NormalizedRowDragOptions<RecordType>;
  /** 树形缩进像素步长（与 Antd `expandable.indentSize` 对齐，默认 15）。 */
  indentSize: number;
  expandedIdSet: ReadonlySet<string>;
  expandRow: (key: TableRowKey, record: RecordType) => void;
}

/** 位于 tbody 内部的行拖拽运行时上下文（供 BodyRow 读取落点提示、落位确认与拖动子树状态）。 */
export interface RowDragRuntimeValue<RecordType = Record<string, unknown>> {
  bodyRow: ElementType;
  tree: RowDragTree<RecordType>;
  options: NormalizedRowDragOptions<RecordType>;
  indentSize: number;
  activeSourceId: string | null;
  dropIndicator: RowDropIndicator | null;
  settledRowIds: ReadonlySet<string>;
  registerRowElement: (id: string, element: HTMLElement | null) => void;
}

const EMPTY_TREE: RowDragTree<unknown> = {
  nodes: new Map(),
  visibleIds: [],
  expandableKeys: [],
};

const DEFAULT_OPTIONS: NormalizedRowDragOptions<unknown> = {
  enabled: false,
  mode: 'flat',
  childrenKey: 'children',
  maxDepth: Number.POSITIVE_INFINITY,
  autoExpandDelay: 500,
};

const RowDragConfigContext =
  createContext<RowDragConfigContextValue<unknown> | null>(null);

export const RowDragRuntimeContext = createContext<
  RowDragRuntimeValue<unknown>
>({
  bodyRow: 'tr',
  tree: EMPTY_TREE,
  options: DEFAULT_OPTIONS,
  indentSize: 15,
  activeSourceId: null,
  dropIndicator: null,
  settledRowIds: EMPTY_SETTLED_IDS,
  registerRowElement: NOOP_REGISTER_ROW,
});

export interface RowDragProviderProps<RecordType = Record<string, unknown>>
  extends RowDragConfigContextValue<RecordType> {
  children: ReactNode;
}

/** 外层行拖拽配置 Provider：只透传配置与树索引，DndContext 延迟到 BodyWrapper(tbody) 内创建。 */
export function RowDragProvider<RecordType>({
  children,
  bodyWrapper,
  bodyRow,
  dataSource,
  getRowKey,
  tree,
  options,
  indentSize,
  expandedIdSet,
  expandRow,
}: RowDragProviderProps<RecordType>) {
  const value = useMemo(
    () =>
      ({
        bodyWrapper,
        bodyRow,
        dataSource,
        getRowKey,
        tree,
        options,
        indentSize,
        expandedIdSet,
        expandRow,
      } as RowDragConfigContextValue<unknown>),
    [
      bodyRow,
      bodyWrapper,
      dataSource,
      expandRow,
      expandedIdSet,
      getRowKey,
      indentSize,
      options,
      tree,
    ],
  );

  return (
    <RowDragConfigContext.Provider value={value}>
      {children}
    </RowDragConfigContext.Provider>
  );
}

/** 位于 DndContext 内部，实时同步最新的 droppableRects 供热区计算读取。 */
function RowRectSync({
  rectsRef,
  children,
}: {
  rectsRef: React.MutableRefObject<Map<string | number, ClientRect>>;
  children: ReactNode;
}) {
  const { droppableRects } = useDndContext();
  rectsRef.current = droppableRects;
  return <>{children}</>;
}

interface ActiveOverlayInfo {
  label: string;
  descendantCount: number;
}

/**
 * 表体容器适配器（挂到 Antd `components.body.wrapper`）：
 * - 在 `tbody` 边界内独立建立行拖拽 `DndContext`，与外层表头列拖拽的 `DndContext` 彻底隔离，
 *   避免表头列 key 与行 key 冲突或 Context 相互遮蔽；
 * - 通过 `accessibility.container` 与 `createPortal(DragOverlay, document.body)` 将所有 div 节点
 *   挂载到 `document.body`，保证 `<table>` 内仅包含合法的 `<tbody>` 子元素。
 */
export function BodyWrapper(
  props: React.HTMLAttributes<HTMLTableSectionElement>,
) {
  const config = useContext(RowDragConfigContext);
  const { styles, cx } = useStyles();

  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [overlayInfo, setOverlayInfo] = useState<ActiveOverlayInfo | null>(
    null,
  );
  const [dropIntent, setDropIntent] = useState<ResolvedRowDrop<unknown> | null>(
    null,
  );
  const [blockedTarget, setBlockedTarget] = useState(false);

  const rowElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const droppableRectsRef = useRef<Map<string | number, ClientRect>>(new Map());
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const releaseBodyRef = useRef<(() => void) | null>(null);
  const autoExpandTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const autoExpandTargetRef = useRef<string | null>(null);

  const registerRowElement = useCallback(
    (id: string, element: HTMLElement | null) => {
      if (element) rowElementsRef.current.set(id, element);
      else rowElementsRef.current.delete(id);
    },
    [],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const clearAutoExpand = useCallback(() => {
    clearTimeout(autoExpandTimerRef.current);
    autoExpandTimerRef.current = undefined;
    autoExpandTargetRef.current = null;
  }, []);

  const clearDragSession = useCallback(() => {
    clearAutoExpand();
    releaseBodyRef.current?.();
    releaseBodyRef.current = null;
    pointerStartRef.current = null;
    setActiveSourceId(null);
    setOverlayInfo(null);
    setDropIntent(null);
    setBlockedTarget(false);
  }, [clearAutoExpand]);

  useEffect(
    () => () => {
      clearAutoExpand();
      releaseBodyRef.current?.();
    },
    [clearAutoExpand],
  );

  // 动态关闭 rowDrag 时立刻清理进行中的拖拽会话。
  useEffect(() => {
    if (!config?.options.enabled) clearDragSession();
  }, [clearDragSession, config?.options.enabled]);

  const tree = config?.tree ?? EMPTY_TREE;
  const options = config?.options ?? DEFAULT_OPTIONS;
  const indentSize = config?.indentSize ?? 15;
  const expandedIdSet = config?.expandedIdSet;
  const expandRow = config?.expandRow;

  // 包含行顺序与层级深度的布局签名：既能捕捉顺序变化，也能捕捉同位跨层级缩进变化。
  const treeLayoutSignature = useMemo(
    () =>
      options.enabled && options.mode === 'tree'
        ? tree.visibleIds
            .map((id) => `${id}:${tree.nodes.get(id)?.depth ?? 0}`)
            .join('|')
        : '',
    [options.enabled, options.mode, tree],
  );

  const { captureSnapshot, settledRowIds, clearSettled } = useTreeRowFlip({
    enabled: options.enabled && options.mode === 'tree',
    layoutSignature: treeLayoutSignature,
    rowElementsRef,
  });

  /**
   * 碰撞检测策略：
   * 1. 先按 `hasAnyValidRowDrop` 过滤非法目标（含被拖节点自身后代与 canDrop 拦截目标）；
   * 2. 若指针正直接悬停在某一行内，仅返回其中的合法目标（悬停禁止行时直接返回空，不误吸附邻行）；
   * 3. 指针移出表体上下边界时再回退到合法目标的 `closestCenter`。
   */
  const collisionDetection = useCallback<CollisionDetection>(
    (args) => {
      const source = tree.nodes.get(String(args.active.id));
      if (!source) return [];

      const eligibleIds = new Set<string>([source.id]);
      const eligibleDroppables = args.droppableContainers.filter(
        (container) => {
          const targetId = String(container.id);
          if (targetId === source.id) return true;
          const target = tree.nodes.get(targetId);
          const valid =
            target !== undefined && hasAnyValidRowDrop(source, target, options);
          if (valid) eligibleIds.add(targetId);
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

      return closestCenter({
        ...args,
        droppableContainers: eligibleDroppables,
      });
    },
    [options, tree],
  );

  /** 树形模式下悬停于折叠父行时启动定时展开。 */
  const scheduleAutoExpand = useCallback(
    (sourceId: string, overId: string | null) => {
      if (
        options.mode !== 'tree' ||
        options.autoExpandDelay === false ||
        !overId ||
        !expandedIdSet ||
        !expandRow
      ) {
        clearAutoExpand();
        return;
      }
      const source = tree.nodes.get(sourceId);
      const target = tree.nodes.get(overId);
      if (
        !source ||
        !target ||
        source.descendantIds.has(target.id) ||
        !target.hasChildren ||
        expandedIdSet.has(target.id)
      ) {
        clearAutoExpand();
        return;
      }
      if (autoExpandTargetRef.current === target.id) return;
      clearAutoExpand();
      autoExpandTargetRef.current = target.id;
      autoExpandTimerRef.current = setTimeout(() => {
        autoExpandTargetRef.current = null;
        captureSnapshot();
        expandRow(target.key, target.record);
      }, options.autoExpandDelay);
    },
    [captureSnapshot, clearAutoExpand, expandRow, expandedIdSet, options, tree],
  );

  const updateDropIntent = useCallback(
    (
      sourceId: string,
      overId: string | null,
      pointerY: number | null,
    ): ResolvedRowDrop<unknown> | null => {
      const source = tree.nodes.get(sourceId);
      const target = overId ? tree.nodes.get(overId) : undefined;
      const targetRect = overId
        ? droppableRectsRef.current.get(overId)
        : undefined;

      const next =
        source && target && targetRect
          ? resolveRowDropIntent({
              source,
              target,
              targetRect,
              pointerY,
              options,
            })
          : null;

      // 树形模式下检测指针是否正落在禁止放置的目标行/区域上，供浮层展示禁行提示。
      let nextBlocked = false;
      if (options.mode === 'tree' && source && !next) {
        if (overId && overId !== sourceId) {
          nextBlocked = true;
        } else if (!overId && pointerY !== null) {
          droppableRectsRef.current.forEach((rect, id) => {
            if (nextBlocked) return;
            const rowId = String(id);
            if (
              rowId !== sourceId &&
              pointerY >= rect.top &&
              pointerY <= rect.bottom
            ) {
              nextBlocked = true;
            }
          });
        }
      }
      setBlockedTarget((prev) => (prev === nextBlocked ? prev : nextBlocked));

      setDropIntent((current) => {
        if (
          current?.source.id === next?.source.id &&
          current?.target.id === next?.target.id &&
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

  // 仅 tree 模式显示带缩进引导线/框与 ±2px 缝隙微张的放置提示；flat 模式采用实时垂直滑动换位。
  const dropIndicator = useMemo<RowDropIndicator | null>(() => {
    if (options.mode !== 'tree' || !dropIntent) return null;
    const { source, target, placement } = dropIntent;
    let adjacentGap: RowDropIndicator['adjacentGap'];

    if (placement === 'before' || placement === 'after') {
      const targetIndex = tree.visibleIds.indexOf(target.id);
      if (targetIndex >= 0) {
        if (placement === 'before' && targetIndex > 0) {
          const prevId = tree.visibleIds[targetIndex - 1];
          if (!source.descendantIds.has(prevId)) {
            adjacentGap = { id: prevId, direction: 'up' };
          }
        } else if (
          placement === 'after' &&
          targetIndex < tree.visibleIds.length - 1
        ) {
          const nextId = tree.visibleIds[targetIndex + 1];
          // 已展开父行与其首个子行之间不做视觉撕裂，仅对非子行邻居张开缝隙。
          if (
            !target.descendantIds.has(nextId) &&
            !source.descendantIds.has(nextId)
          ) {
            adjacentGap = { id: nextId, direction: 'down' };
          }
        }
      }
    }

    return {
      id: target.id,
      placement,
      depth: target.depth,
      adjacentGap,
    };
  }, [dropIntent, options.mode, tree.visibleIds]);

  const insideTargetLabel = useMemo(() => {
    if (options.mode !== 'tree' || dropIntent?.placement !== 'inside') {
      return null;
    }
    const targetId = dropIntent.target.id;
    return readRowDisplayLabel(rowElementsRef.current.get(targetId), targetId);
  }, [dropIntent, options.mode]);

  const runtimeValue = useMemo<RowDragRuntimeValue<unknown>>(
    () => ({
      bodyRow: config?.bodyRow ?? 'tr',
      tree,
      options,
      indentSize,
      activeSourceId,
      dropIndicator,
      settledRowIds,
      registerRowElement,
    }),
    [
      activeSourceId,
      config?.bodyRow,
      dropIndicator,
      indentSize,
      options,
      registerRowElement,
      settledRowIds,
      tree,
    ],
  );

  const Wrapper = config?.bodyWrapper ?? 'tbody';
  const sortableItems = useMemo(() => [...tree.visibleIds], [tree.visibleIds]);
  const portalContainer =
    typeof document !== 'undefined' ? document.body : null;

  return (
    <RowDragRuntimeContext.Provider value={runtimeValue}>
      <DndContext
        sensors={sensors}
        modifiers={VERTICAL_MODIFIERS}
        collisionDetection={collisionDetection}
        accessibility={{ container: portalContainer ?? undefined }}
        onDragStart={({ active, activatorEvent }) => {
          const id = String(active.id);
          clearSettled();
          pointerStartRef.current = getEventCoordinates(activatorEvent);
          releaseBodyRef.current?.();
          releaseBodyRef.current = lockBodyInteraction('grabbing');
          setActiveSourceId(id);
          setDropIntent(null);
          setBlockedTarget(false);
          if (options.mode === 'tree') {
            const node = tree.nodes.get(id);
            setOverlayInfo({
              label: readRowDisplayLabel(rowElementsRef.current.get(id), id),
              descendantCount: node?.descendantCount ?? 0,
            });
          }
        }}
        onDragMove={({ active, over, delta }) => {
          const sourceId = String(active.id);
          const overId = over ? String(over.id) : null;
          const pointerY = pointerStartRef.current
            ? pointerStartRef.current.y + delta.y
            : null;
          updateDropIntent(sourceId, overId, pointerY);
          scheduleAutoExpand(sourceId, overId);
        }}
        onDragOver={({ active, over, delta }) => {
          const sourceId = String(active.id);
          const overId = over ? String(over.id) : null;
          const pointerY = pointerStartRef.current
            ? pointerStartRef.current.y + delta.y
            : null;
          updateDropIntent(sourceId, overId, pointerY);
          scheduleAutoExpand(sourceId, overId);
        }}
        onDragEnd={({ active, over, delta }) => {
          const sourceId = String(active.id);
          const overId = over ? String(over.id) : null;
          const pointerY = pointerStartRef.current
            ? pointerStartRef.current.y + delta.y
            : null;
          const finalIntent = updateDropIntent(sourceId, overId, pointerY);

          if (finalIntent && config) {
            const { nextDataSource, changed } = applyRowDrop({
              dataSource: config.dataSource,
              tree: config.tree,
              sourceId: finalIntent.source.id,
              targetId: finalIntent.target.id,
              placement: finalIntent.placement,
              getRowKey: config.getRowKey,
              childrenKey: options.childrenKey,
            });
            if (changed) {
              // 树形模式在提交新树前记录所有可见行坐标，驱动松手后的 FLIP 平滑移入/移走与落位确认。
              if (options.mode === 'tree') {
                captureSnapshot({
                  movedIds: finalIntent.source.descendantIds,
                  highlightIds: finalIntent.source.descendantIds,
                });
              }
              // 移入折叠父行成为子行时自动展开父行，让用户立即看到落位结果。
              if (finalIntent.placement === 'inside') {
                config.expandRow(
                  finalIntent.target.key,
                  finalIntent.target.record,
                );
              }
              options.onDragEnd?.({
                source: toPublicRowNode(finalIntent.source),
                target: toPublicRowNode(finalIntent.target),
                placement: finalIntent.placement,
                nextDataSource,
              });
            }
          }
          clearDragSession();
        }}
        onDragCancel={clearDragSession}
      >
        <SortableContext
          items={sortableItems}
          strategy={verticalListSortingStrategy}
        >
          <RowRectSync rectsRef={droppableRectsRef}>
            <Wrapper {...props} />
          </RowRectSync>
        </SortableContext>
        {options.mode === 'tree' && portalContainer
          ? createPortal(
              <DragOverlay dropAnimation={null}>
                {overlayInfo ? (
                  <div
                    className={cx(
                      styles.rowDragOverlay,
                      insideTargetLabel && styles.rowDragOverlayInside,
                      blockedTarget && styles.rowDragOverlayBlocked,
                    )}
                  >
                    {blockedTarget ? (
                      <span
                        className={styles.rowDragOverlayBlockedIcon}
                        aria-hidden="true"
                      >
                        ⊘
                      </span>
                    ) : null}
                    <span className={styles.rowDragOverlayLabel}>
                      {overlayInfo.label}
                    </span>
                    {overlayInfo.descendantCount > 0 ? (
                      <span className={styles.rowDragOverlayBadge}>
                        +{overlayInfo.descendantCount}
                      </span>
                    ) : null}
                    {insideTargetLabel ? (
                      <span className={styles.rowDragOverlayAction}>
                        ↳ {insideTargetLabel}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </DragOverlay>,
              portalContainer,
            )
          : null}
      </DndContext>
    </RowDragRuntimeContext.Provider>
  );
}
