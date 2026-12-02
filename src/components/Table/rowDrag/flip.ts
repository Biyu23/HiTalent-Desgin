import type { RefObject } from 'react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** FLIP 位移归位时长（毫秒）。 */
const FLIP_DURATION_MS = 240;
/** 展开新出现子行的入场时长（毫秒）。 */
const ENTER_DURATION_MS = 200;
/** 落位高亮渐隐清理时长（需略大于样式中 keyframes 时长）。 */
const SETTLED_HIGHLIGHT_MS = 720;
/** 单行最大 FLIP 偏移像素，避免超长列表跨越过大产生跳跃感。 */
const MAX_FLIP_DISTANCE = 600;
/** 平滑减速曲线（Material / Linear 风格快速起势 + 顺滑停稳）。 */
const FLIP_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const EMPTY_SETTLED_IDS: ReadonlySet<string> = new Set();

export interface RowFlipSnapshotOptions {
  /** 本次被移动的节点集合（含子树后代），飞行时抬高层级以免被让位行遮挡。 */
  movedIds?: ReadonlySet<string>;
  /** 落位后触发柔和闪亮确认的行集合。 */
  highlightIds?: ReadonlySet<string>;
}

interface PendingFlipSnapshot extends RowFlipSnapshotOptions {
  beforeTops: Map<string, number>;
}

interface ActiveRowAnimation {
  animation: Animation;
  restore?: () => void;
}

/** 检测用户系统是否偏好减少动态效果。 */
function prefersReducedMotion(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 从行 DOM 提取首个有可见文本的单元格内容，用于浮层标题与移入目标提示。 */
export function readRowDisplayLabel(
  element: HTMLElement | null | undefined,
  fallback: string,
): string {
  if (!element) return fallback;
  const cells = element.querySelectorAll('td');
  for (let i = 0; i < cells.length; i += 1) {
    const text = cells[i].textContent?.trim();
    if (text) return text;
  }
  return element.textContent?.trim() || fallback;
}

/**
 * 树形行拖拽 FLIP 移位与展开入场动画 Hook：
 * - 在提交新树或触发展开前通过 `captureSnapshot` 记录当前可见行纵向坐标（First）；
 * - React 提交新顺序/新层级后在 `useLayoutEffect` 中测量新坐标（Last），
 *   通过 Web Animations API 执行 `translate3d` 平滑归位（Invert -> Play），
 *   不污染 React 内联样式且自动兼容快速连拖中断；
 * - 对新展开露出的子行执行轻淡下滑入场，对落位行提供短暂柔和的高亮确认。
 */
export function useTreeRowFlip(params: {
  enabled: boolean;
  layoutSignature: string;
  rowElementsRef: RefObject<Map<string, HTMLElement>>;
}) {
  const { enabled, layoutSignature, rowElementsRef } = params;

  const [settledRowIds, setSettledRowIds] =
    useState<ReadonlySet<string>>(EMPTY_SETTLED_IDS);

  const pendingRef = useRef<PendingFlipSnapshot | null>(null);
  const pendingExpiryRef = useRef<ReturnType<typeof setTimeout>>();
  const settledTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const activeAnimationsRef = useRef<ActiveRowAnimation[]>([]);

  const stopActiveAnimations = useCallback(() => {
    const running = activeAnimationsRef.current;
    if (!running.length) return;
    activeAnimationsRef.current = [];
    running.forEach(({ animation, restore }) => {
      animation.onfinish = null;
      animation.oncancel = null;
      try {
        animation.cancel();
      } catch {
        // 忽略已卸载节点上的动画取消异常
      }
      restore?.();
    });
  }, []);

  const clearSettled = useCallback(() => {
    clearTimeout(settledTimerRef.current);
    settledTimerRef.current = undefined;
    setSettledRowIds((prev) => (prev.size ? EMPTY_SETTLED_IDS : prev));
  }, []);

  /** 在触发数据落位或父行展开前调用，记录变更前所有可见行的纵向位置。 */
  const captureSnapshot = useCallback(
    (options?: RowFlipSnapshotOptions) => {
      if (!enabled || prefersReducedMotion()) return;
      const elements = rowElementsRef.current;
      if (!elements || elements.size === 0) return;

      stopActiveAnimations();
      clearTimeout(pendingExpiryRef.current);

      const beforeTops = new Map<string, number>();
      elements.forEach((el, id) => {
        if (!el.isConnected) return;
        beforeTops.set(id, el.getBoundingClientRect().top);
      });

      if (!beforeTops.size) return;

      pendingRef.current = {
        beforeTops,
        movedIds: options?.movedIds,
        highlightIds: options?.highlightIds,
      };

      // 若外部受控拒绝更新导致布局签名未变化，及时丢弃过期快照。
      pendingExpiryRef.current = setTimeout(() => {
        pendingRef.current = null;
      }, 200);
    },
    [enabled, rowElementsRef, stopActiveAnimations],
  );

  useIsomorphicLayoutEffect(() => {
    const snapshot = pendingRef.current;
    if (!snapshot) return;
    pendingRef.current = null;
    clearTimeout(pendingExpiryRef.current);

    if (!enabled || prefersReducedMotion()) return;
    const elements = rowElementsRef.current;
    if (!elements || elements.size === 0) return;

    const nextRunning: ActiveRowAnimation[] = [];

    elements.forEach((el, id) => {
      if (!el.isConnected || typeof el.animate !== 'function') return;
      const afterTop = el.getBoundingClientRect().top;
      const beforeTop = snapshot.beforeTops.get(id);

      if (beforeTop !== undefined) {
        const rawDelta = beforeTop - afterTop;
        if (Math.abs(rawDelta) < 1) return;

        const deltaY = Math.max(
          -MAX_FLIP_DISTANCE,
          Math.min(MAX_FLIP_DISTANCE, rawDelta),
        );
        const isMoved = snapshot.movedIds?.has(id) ?? false;

        let restore: (() => void) | undefined;
        if (isMoved) {
          let restored = false;
          const prevPosition = el.style.position;
          const prevZIndex = el.style.zIndex;
          el.style.position = 'relative';
          el.style.zIndex = '5';
          restore = () => {
            if (restored) return;
            restored = true;
            el.style.position = prevPosition;
            el.style.zIndex = prevZIndex;
          };
        }

        const animation = el.animate(
          [
            { transform: `translate3d(0, ${deltaY}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: FLIP_DURATION_MS,
            easing: FLIP_EASING,
          },
        );
        const entry: ActiveRowAnimation = { animation, restore };
        const cleanup = () => {
          restore?.();
          const idx = activeAnimationsRef.current.indexOf(entry);
          if (idx >= 0) activeAnimationsRef.current.splice(idx, 1);
        };
        animation.onfinish = cleanup;
        animation.oncancel = cleanup;
        nextRunning.push(entry);
      } else {
        // 自动展开或落入折叠父行后新出现的子行：轻淡下滑入场。
        const animation = el.animate(
          [
            { opacity: 0, transform: 'translate3d(0, -10px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: ENTER_DURATION_MS,
            easing: FLIP_EASING,
          },
        );
        const entry: ActiveRowAnimation = { animation };
        const cleanup = () => {
          const idx = activeAnimationsRef.current.indexOf(entry);
          if (idx >= 0) activeAnimationsRef.current.splice(idx, 1);
        };
        animation.onfinish = cleanup;
        animation.oncancel = cleanup;
        nextRunning.push(entry);
      }
    });

    activeAnimationsRef.current = nextRunning;

    if (snapshot.highlightIds?.size) {
      clearTimeout(settledTimerRef.current);
      setSettledRowIds(new Set(snapshot.highlightIds));
      settledTimerRef.current = setTimeout(() => {
        settledTimerRef.current = undefined;
        setSettledRowIds(EMPTY_SETTLED_IDS);
      }, SETTLED_HIGHLIGHT_MS);
    }
  }, [enabled, layoutSignature, rowElementsRef]);

  useEffect(
    () => () => {
      clearTimeout(pendingExpiryRef.current);
      clearTimeout(settledTimerRef.current);
      stopActiveAnimations();
    },
    [stopActiveAnimations],
  );

  return {
    captureSnapshot,
    settledRowIds,
    clearSettled,
  };
}
