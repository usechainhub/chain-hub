"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface CollapsibleContextValue {
  open: boolean;
  setOpen(open: boolean): void;
  disabled?: boolean;
  panelId: string;
}

const CollapsibleContext = React.createContext<CollapsibleContextValue | null>(null);

function Collapsible({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  disabled,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
}) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const panelId = React.useId();
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );
  const value = React.useMemo(
    () => ({ open, setOpen, disabled, panelId }),
    [open, setOpen, disabled, panelId],
  );
  return (
    <CollapsibleContext.Provider value={value}>
      <div data-open={open || undefined} data-slot="collapsible" {...props}>
        {children}
      </div>
    </CollapsibleContext.Provider>
  );
}

function CollapsibleTrigger({
  children,
  onClick,
  ...props
}: React.ComponentProps<"button">) {
  const ctx = React.useContext(CollapsibleContext);
  return (
    <button
      aria-controls={ctx?.open ? ctx.panelId : undefined}
      aria-expanded={ctx?.open}
      data-slot="collapsible-trigger"
      disabled={props.disabled ?? ctx?.disabled}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !ctx?.disabled) ctx?.setOpen(!ctx.open);
      }}
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}

function CollapsibleContent({
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const ctx = React.useContext(CollapsibleContext);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = React.useState(0);
  const open = ctx?.open ?? false;
  const [present, setPresent] = React.useState(open);
  const [phase, setPhase] = React.useState<"starting" | "settled" | "ending">(
    open ? "settled" : "starting",
  );

  React.useLayoutEffect(() => {
    if (open && !present) {
      setPresent(true);
      setPhase("starting");
    } else if (!open && present && phase !== "ending") {
      setPhase("ending");
    }
  }, [open, present, phase]);

  React.useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el || !present) return;
    setHeight(el.scrollHeight);
    if (phase === "starting") {
      const frame = requestAnimationFrame(() =>
        requestAnimationFrame(() => setPhase("settled")),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [present, phase]);

  React.useEffect(() => {
    const el = panelRef.current;
    if (phase !== "ending" || !el) return;
    const finish = () => {
      setPresent(false);
      setPhase("starting");
    };
    const timer = setTimeout(finish, 300);
    const onEnd = (event: TransitionEvent) => {
      if (event.target === el) {
        clearTimeout(timer);
        finish();
      }
    };
    el.addEventListener("transitionend", onEnd);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("transitionend", onEnd);
    };
  }, [phase]);

  if (!ctx || !present) return null;
  return (
    <div
      data-ending-style={phase === "ending" ? "" : undefined}
      data-open={open || undefined}
      data-slot="collapsible-content"
      data-starting-style={phase === "starting" ? "" : undefined}
      id={ctx.panelId}
      ref={panelRef}
      className={cn(
        "h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0",
        className,
      )}
      style={
        {
          "--collapsible-panel-height": `${height}px`,
          ...style,
        } as React.CSSProperties
      }
      {...props}
    >
      {children}
    </div>
  );
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
