import type { SetStateAction } from 'react';
import { useCallback, useRef, useState } from 'react';

export interface UseControllableValueOptions<T> {
  /**
   * 默认值（非受控且 props 未提供 defaultValuePropName 时生效）
   */
  defaultValue?: T;
  /**
   * 默认值的属性名
   * @default 'defaultValue'
   */
  defaultValuePropName?: string;
  /**
   * 值的属性名
   * @default 'value'
   */
  valuePropName?: string;
  /**
   * 修改值时触发的回调函数属性名
   * @default 'onChange'
   */
  trigger?: string;
}

export type UseControllableValueProps = object;

export interface StandardControllableProps<T> {
  value: T;
  defaultValue?: T;
  onChange: (val: T) => void;
}

export type Options<T> = UseControllableValueOptions<T>;
export type Props = UseControllableValueProps;
export type StandardProps<T> = StandardControllableProps<T>;

const UNINITIALIZED = Symbol('useControllableValue.uninitialized');

function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

function isUpdater<T>(value: SetStateAction<T>): value is (prevState: T) => T {
  return typeof value === 'function';
}

/**
 * 同时支持受控与非受控的状态管理 Hook（对齐 ahooks `useControllableValue` 行为）。
 *
 * - 当 `props` 自身存在 `valuePropName` 属性（含显式传入 `undefined`）时为受控模式；
 * - 否则为非受控模式，初始值优先取 `props[defaultValuePropName]`，其次取 `options.defaultValue`；
 * - 返回的 `setState` 引用在组件生命周期内保持稳定，始终读取最新受控状态并触发最新 `props[trigger]`。
 */
export function useControllableValue<T>(
  props: StandardControllableProps<T>,
): [T, (v: SetStateAction<T>) => void];
export function useControllableValue<T = unknown>(
  props?: UseControllableValueProps,
  options?: UseControllableValueOptions<T>,
): [T, (v: SetStateAction<T>, ...args: unknown[]) => void];
export function useControllableValue<T = unknown>(
  defaultProps?: UseControllableValueProps,
  options: UseControllableValueOptions<T> = {},
): [T, (v: SetStateAction<T>, ...args: unknown[]) => void] {
  const props = (defaultProps ?? {}) as Record<string, unknown>;
  const {
    defaultValue,
    defaultValuePropName = 'defaultValue',
    valuePropName = 'value',
    trigger = 'onChange',
  } = options;

  const isControlled = hasOwn(props, valuePropName);
  const value = props[valuePropName] as T;

  const stateRef = useRef<T | typeof UNINITIALIZED>(UNINITIALIZED);
  if (stateRef.current === UNINITIALIZED) {
    if (isControlled) {
      stateRef.current = value;
    } else if (hasOwn(props, defaultValuePropName)) {
      stateRef.current = props[defaultValuePropName] as T;
    } else {
      stateRef.current = defaultValue as T;
    }
  }

  if (isControlled) {
    stateRef.current = value;
  }

  const [, forceUpdate] = useState({});
  const update = useCallback(() => forceUpdate({}), []);

  const setStateImpl = (v: SetStateAction<T>, ...args: unknown[]) => {
    const nextValue = isUpdater(v) ? v(stateRef.current as T) : v;

    if (!isControlled) {
      stateRef.current = nextValue;
      update();
    }

    const triggerFn = props[trigger];
    if (typeof triggerFn === 'function') {
      (triggerFn as (val: T, ...rest: unknown[]) => void)(nextValue, ...args);
    }
  };

  const setStateRef = useRef(setStateImpl);
  setStateRef.current = setStateImpl;

  const setState = useCallback((v: SetStateAction<T>, ...args: unknown[]) => {
    setStateRef.current(v, ...args);
  }, []);

  return [stateRef.current as T, setState];
}

export default useControllableValue;
