import { useCallback, useEffect, useRef, useState } from 'react';
import { unstable_batchedUpdates } from 'react-dom';
import { lockBodyInteraction } from '../utils';

export interface PointerPosition {
  clientX: number;
  clientY: number;
}

export interface PointerResizeConfig<Value> {
  cursor: string;
  disabled?: boolean;
  stopPropagation?: boolean;
  getInitialValue: (event: React.PointerEvent<HTMLElement>) => Value;
  getNextValue: (
    initialValue: Value,
    start: PointerPosition,
    current: PointerPosition,
  ) => Value;
  onStart?: (value: Value) => void;
  onMove: (value: Value) => void;
  onCommit?: (value: Value) => void;
  onCancel?: () => void;
}

export interface PointerResizeResult {
  resizing: boolean;
  onPointerDown: React.PointerEventHandler<HTMLElement>;
  cancel: () => void;
}

interface ActiveResize<Value> {
  pointerId: number;
  target: HTMLElement;
  initialValue: Value;
  latestValue: Value;
  start: PointerPosition;
  releaseBody: () => void;
}

interface PointerListeners {
  move: (event: PointerEvent) => void;
  up: (event: PointerEvent) => void;
  cancel: (event: PointerEvent) => void;
  blur: () => void;
}

export function usePointerResize<Value>(
  config: PointerResizeConfig<Value>,
): PointerResizeResult {
  const configRef = useRef(config);
  const activeRef = useRef<ActiveResize<Value>>();
  const frameRef = useRef<number>();
  const [resizing, setResizing] = useState(false);
  configRef.current = config;

  const flushFrame = useCallback(() => {
    frameRef.current = undefined;
    const active = activeRef.current;
    if (active) configRef.current.onMove(active.latestValue);
  }, []);

  const listenersRef = useRef<PointerListeners>();

  const finish = useCallback((commit: boolean) => {
    const active = activeRef.current;
    if (!active) return;
    activeRef.current = undefined;
    const listeners = listenersRef.current!;
    window.removeEventListener('pointermove', listeners.move);
    window.removeEventListener('pointerup', listeners.up);
    window.removeEventListener('pointercancel', listeners.cancel);
    window.removeEventListener('blur', listeners.blur);
    if (frameRef.current !== undefined) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = undefined;
      if (commit) configRef.current.onMove(active.latestValue);
    }
    if (active.target.hasPointerCapture(active.pointerId)) {
      active.target.releasePointerCapture(active.pointerId);
    }
    active.releaseBody();
    unstable_batchedUpdates(() => {
      setResizing(false);
      if (commit) configRef.current.onCommit?.(active.latestValue);
      else configRef.current.onCancel?.();
    });
  }, []);

  const cancel = useCallback(() => finish(false), [finish]);

  const onPointerDown = useCallback<React.PointerEventHandler<HTMLElement>>(
    (event) => {
      if (configRef.current.disabled || event.button !== 0) return;
      finish(false);
      const target = event.currentTarget;
      const initialValue = configRef.current.getInitialValue(event);
      const releaseBody = lockBodyInteraction(configRef.current.cursor);
      try {
        target.setPointerCapture(event.pointerId);
        activeRef.current = {
          pointerId: event.pointerId,
          target,
          initialValue,
          latestValue: initialValue,
          start: { clientX: event.clientX, clientY: event.clientY },
          releaseBody,
        };
        const listeners: PointerListeners = {
          move: (event) => {
            const active = activeRef.current;
            if (!active || event.pointerId !== active.pointerId) return;
            active.latestValue = configRef.current.getNextValue(
              active.initialValue,
              active.start,
              { clientX: event.clientX, clientY: event.clientY },
            );
            if (frameRef.current === undefined) {
              frameRef.current = requestAnimationFrame(flushFrame);
            }
          },
          up: (event) => {
            if (event.pointerId === activeRef.current?.pointerId) finish(true);
          },
          cancel: (event) => {
            if (event.pointerId === activeRef.current?.pointerId) cancel();
          },
          blur: cancel,
        };
        listenersRef.current = listeners;
        configRef.current.onStart?.(initialValue);
        window.addEventListener('pointermove', listeners.move);
        window.addEventListener('pointerup', listeners.up);
        window.addEventListener('pointercancel', listeners.cancel);
        window.addEventListener('blur', listeners.blur);
        setResizing(true);
        event.preventDefault();
        if (configRef.current.stopPropagation !== false) {
          event.stopPropagation();
        }
      } catch (error) {
        activeRef.current = undefined;
        if (target.hasPointerCapture(event.pointerId)) {
          target.releasePointerCapture(event.pointerId);
        }
        releaseBody();
        throw error;
      }
    },
    [cancel, finish, flushFrame],
  );

  useEffect(() => cancel, [cancel]);
  useEffect(() => {
    if (config.disabled) cancel();
  }, [cancel, config.disabled]);

  return { resizing, onPointerDown, cancel };
}
