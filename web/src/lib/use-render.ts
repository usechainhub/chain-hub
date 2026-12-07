"use client";

/**
 * VENDORED COPY — canonical source: packages/ui/src/lib/use-render.ts
 * This file is duplicated into packages/sitekit/lib and
 * apps/chain-hub/app/web/src/lib on purpose: both kits stay self-contained
 * and may not depend on @silvfox/ui. Apply fixes to all three copies.
 */
import * as React from "react";

/**
 * Owned replacement for `@base-ui/react/merge-props` and
 * `@base-ui/react/use-render` — same semantics, no dependency:
 *
 * - `mergeProps` merges prop objects like `Object.assign` (rightmost wins),
 *   except `className` (concatenated right-first), `style` (merged) and event
 *   handlers (chained right-to-left; a later handler can stop earlier ones via
 *   `event.preventBaseUIHandler()` on synthetic events). `ref` is not merged —
 *   the rightmost one wins. A props argument may be a function receiving the
 *   props merged so far; it owns its own chaining.
 * - `useRender` renders an element: the `render` prop is a React element to
 *   clone (its props win) or a callback `(props, state) => element`. `state`
 *   becomes `data-*` attributes; `ref` accepts a ref or ref array merged with
 *   the props' and render element's refs. `enabled: false` renders `null`.
 */

const EMPTY_PROPS = {};

type PropsGetter = (mergedProps: Record<string, unknown>) => Record<string, unknown>;
type PropsLike = object | PropsGetter | null | undefined;

export function mergeProps<_TagName extends React.ElementType>(
  ...args: PropsLike[]
): Record<string, unknown>;
export function mergeProps(...args: PropsLike[]): Record<string, unknown>;
export function mergeProps(...args: PropsLike[]): Record<string, unknown> {
  const [a, b, c, d, e, ...rest] = args;
  if (rest.length > 0) {
    throw new Error("mergeProps accepts at most five prop sets");
  }
  if (!c && !d && !e && !a) {
    return createInitialMergedProps(b);
  }
  let merged = createInitialMergedProps(a);
  for (const input of [b, c, d, e]) {
    merged = mergeInto(merged, input);
  }
  return merged;
}

export function mergePropsN(props: PropsLike[]): Record<string, unknown> {
  if (props.length === 0) return EMPTY_PROPS;
  let merged = createInitialMergedProps(props[0]);
  for (let i = 1; i < props.length; i += 1) {
    merged = mergeInto(merged, props[i]);
  }
  return merged;
}

function createInitialMergedProps(input: PropsLike): Record<string, unknown> {
  if (typeof input === "function") return { ...input(EMPTY_PROPS) };
  const copied = { ...((input ?? {}) as Record<string, unknown>) };
  for (const key in copied) {
    const value = copied[key];
    if (isEventHandler(key, value)) {
      copied[key] = wrapEventHandler(value);
    }
  }
  return copied;
}

function mergeInto(merged: Record<string, unknown>, input: PropsLike): Record<string, unknown> {
  if (input == null) return merged;
  if (typeof input === "function") return input(merged);
  const source = input as Record<string, unknown>;
  for (const key in source) {
    const external = source[key];
    switch (key) {
      case "style":
        merged[key] = { ...(merged.style as object | undefined), ...(external as object | undefined) };
        break;
      case "className":
        merged[key] = mergeClassNames(merged.className, external);
        break;
      default:
        merged[key] = isEventHandler(key, external)
          ? mergeEventHandlers(merged[key] as EventHandler | undefined, external)
          : external;
    }
  }
  return merged;
}

type EventHandler = (...args: unknown[]) => unknown;

function isEventHandler(key: string, value: unknown): value is EventHandler | undefined {
  return (
    key.charCodeAt(0) === 111 /* o */ &&
    key.charCodeAt(1) === 110 /* n */ &&
    key.charCodeAt(2) >= 65 /* A */ &&
    key.charCodeAt(2) <= 90 /* Z */ &&
    (typeof value === "function" || value === undefined)
  );
}

function isSyntheticEvent(event: unknown): event is { nativeEvent: unknown } {
  return event != null && typeof event === "object" && "nativeEvent" in event;
}

interface PreventableEvent {
  preventBaseUIHandler?: () => void;
  baseUIHandlerPrevented?: boolean;
}

function makeEventPreventable(event: PreventableEvent): void {
  event.preventBaseUIHandler = () => {
    event.baseUIHandlerPrevented = true;
  };
}

function wrapEventHandler(handler: EventHandler | undefined): EventHandler | undefined {
  if (!handler) return handler;
  return (...args) => {
    const event = args[0];
    if (isSyntheticEvent(event)) makeEventPreventable(event as PreventableEvent);
    return handler(...args);
  };
}

function mergeEventHandlers(ours: EventHandler | undefined, theirs: EventHandler | undefined): EventHandler | undefined {
  if (!theirs) return ours;
  if (!ours) return wrapEventHandler(theirs);
  return (...args) => {
    const event = args[0] as PreventableEvent | undefined;
    if (isSyntheticEvent(event)) {
      makeEventPreventable(event as PreventableEvent);
      const result = theirs(...args);
      if (!event?.baseUIHandlerPrevented) ours(...args);
      return result;
    }
    const result = theirs(...args);
    ours(...args);
    return result;
  };
}

export function mergeClassNames(ours: unknown, theirs: unknown): unknown {
  if (theirs) return ours ? `${theirs} ${ours}` : theirs;
  return ours;
}

type AnyRef = React.Ref<unknown> | null | undefined;

function useMergedRefsN(refs: AnyRef[]): React.RefCallback<unknown> | null {
  const store = React.useRef<{
    callback: React.RefCallback<unknown> | null;
    cleanup: (() => void) | null;
    refs: AnyRef[];
  }>({ callback: null, cleanup: null, refs: [] }).current;

  const changed =
    store.refs.length !== refs.length || store.refs.some((ref, i) => ref !== refs[i]);
  if (!changed) return store.callback;

  store.refs = refs;
  if (refs.every((ref) => ref == null)) {
    store.callback = null;
    return store.callback;
  }
  store.callback = (instance) => {
    if (store.cleanup) {
      store.cleanup();
      store.cleanup = null;
    }
    if (instance == null) return;
    const cleanups: (((() => void) | void) | null)[] = refs.map((ref) => {
      if (ref == null) return null;
      if (typeof ref === "function") return ref(instance);
      (ref as React.MutableRefObject<unknown>).current = instance;
      return null;
    });
    store.cleanup = () => {
      refs.forEach((ref, i) => {
        if (ref == null) return;
        if (typeof ref === "function") {
          const cleanup = cleanups[i];
          if (typeof cleanup === "function") cleanup();
          else ref(null);
        } else {
          (ref as React.MutableRefObject<unknown>).current = null;
        }
      });
    };
  };
  return store.callback;
}

function getElementRef(element: unknown): AnyRef {
  if (!React.isValidElement(element)) return null;
  return (element.props as { ref?: AnyRef }).ref ?? null;
}

export type HTMLProps<T = HTMLElement> = React.HTMLAttributes<T> & { ref?: React.Ref<T> };

export function useRender<
  State extends Record<string, unknown> = Record<string, unknown>,
  RenderedElementType extends Element = Element,
  Enabled extends boolean | undefined = undefined,
>(
  params: useRender.Parameters<State, RenderedElementType, Enabled>,
): useRender.ReturnValue<Enabled> {
  const {
    render,
    ref,
    state = {} as State,
    stateAttributesMapping,
    props,
    enabled = true,
    defaultTagName = "div",
  } = params;

  const stateProps = getStateAttributesProps(state, stateAttributesMapping);
  const resolvedProps =
    props == null
      ? {}
      : Array.isArray(props)
        ? mergePropsN(props as PropsLike[])
        : mergeProps(undefined, props as PropsLike);

  const outProps: Record<string, unknown> = { ...stateProps, ...resolvedProps };

  // Refs merge: props.ref wins nothing — all refs receive the instance.
  const elementRef = getElementRef(render);
  const allRefs = [
    outProps.ref as AnyRef,
    elementRef,
    ...(Array.isArray(ref) ? ref : [ref]),
  ];
  const mergedRef = useMergedRefsN(allRefs);

  if (!enabled) return null as useRender.ReturnValue<Enabled>;

  if (mergedRef) outProps.ref = mergedRef;
  else delete outProps.ref;

  if (render) {
    if (typeof render === "function") {
      return render(outProps as HTMLProps, state) as useRender.ReturnValue<Enabled>;
    }
    if (!React.isValidElement(render)) {
      throw new Error(
        "useRender: the `render` prop was provided an invalid React element. " +
          "Pass a valid element (`render={<Link />}`) or a callback.",
      );
    }
    const mergedProps = mergeProps(outProps, render.props as Record<string, unknown>);
    if (mergedRef) (mergedProps as { ref?: AnyRef }).ref = mergedRef;
    return React.cloneElement(render, mergedProps) as useRender.ReturnValue<Enabled>;
  }

  if (defaultTagName === "button") {
    return React.createElement("button", { type: "button", ...outProps }) as unknown as useRender.ReturnValue<Enabled>;
  }
  if (defaultTagName === "img") {
    return React.createElement("img", { alt: "", ...outProps }) as unknown as useRender.ReturnValue<Enabled>;
  }
  return React.createElement(defaultTagName, outProps) as unknown as useRender.ReturnValue<Enabled>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- merged declaration is the public type surface (`useRender.Parameters`, `useRender.State`), mirroring the @base-ui API this replaces
export namespace useRender {
  export type State = Record<string, unknown>;

  export type RenderProp<State = Record<string, unknown>> =
    | React.ReactElement
    | ((props: HTMLProps, state: State) => React.ReactElement | null);

  export type ComponentProps<
    ElementType extends React.ElementType,
    State = Record<string, unknown>,
    RenderFunctionProps = HTMLProps,
  > = React.ComponentPropsWithRef<ElementType> & {
    render?:
      | React.ReactElement
      | ((props: RenderFunctionProps, state: State) => React.ReactElement | null);
  };

  export type ElementProps<TagName extends keyof React.JSX.IntrinsicElements> =
    React.ComponentProps<TagName>;

  export interface Parameters<
    State = Record<string, unknown>,
    RenderedElementType extends Element = Element,
    Enabled extends boolean | undefined = undefined,
  > {
    render?: RenderProp<State>;
    ref?: React.Ref<RenderedElementType> | React.Ref<RenderedElementType>[];
    state?: State;
    stateAttributesMapping?: {
      [K in keyof State]?: (value: State[K]) => Record<string, string> | null;
    };
    props?: object | object[];
    enabled?: Enabled;
    defaultTagName?: keyof React.JSX.IntrinsicElements;
  }

  export type ReturnValue<Enabled extends boolean | undefined = undefined> =
    Enabled extends false ? null : React.ReactElement;
}

function getStateAttributesProps<State extends Record<string, unknown>>(
  state: State,
  customMapping?: {
    [K in keyof State]?: ((value: State[K]) => Record<string, string> | null) | undefined;
  },
): Record<string, string> {
  const props: Record<string, string> = {};
  for (const key in state) {
    const value = state[key];
    const mapping = customMapping?.[key];
    if (mapping) {
      const customProps = mapping(value);
      if (customProps != null) Object.assign(props, customProps);
      continue;
    }
    if (value === true) {
      props[`data-${key.toLowerCase()}`] = "";
    } else if (value) {
      props[`data-${key.toLowerCase()}`] = String(value);
    }
  }
  return props;
}
