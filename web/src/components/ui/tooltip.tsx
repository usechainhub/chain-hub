"use client"

import * as React from "react"

import {
  computeFloatingPlacement,
  resolveFloatingAnchor,
  type FloatingAlign,
  type FloatingAnchor,
  type FloatingPlacement,
  type FloatingSide,
} from "@/lib/floating"
import { mergeProps, useRender } from "@/lib/use-render"
import { cn } from "@/lib/utils"

interface TooltipContextValue {
  open: boolean
  setOpen(open: boolean): void
  instant: boolean
  setInstant(instant: boolean): void
  triggerRef: React.RefObject<HTMLElement | null>
  requestClose(delay: number): void
  delay: number
  showTimer: React.MutableRefObject<ReturnType<typeof setTimeout> | null>
  hideTimer: React.MutableRefObject<ReturnType<typeof setTimeout> | null>
}

const TooltipContext = React.createContext<TooltipContextValue | null>(null)

const ProviderContext = React.createContext<{ delay: number }>({ delay: 0 })

function TooltipProvider({
  delay = 0,
  children,
  ...props
}: React.ComponentProps<"div"> & { delay?: number }) {
  const value = React.useMemo(() => ({ delay }), [delay])
  return (
    <ProviderContext.Provider value={value}>
      <div data-slot="tooltip-provider" {...props}>
        {children}
      </div>
    </ProviderContext.Provider>
  )
}

function Tooltip({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  delay: delayProp,
  children,
}: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  delay?: number
  children?: React.ReactNode
}) {
  const providerDelay = React.useContext(ProviderContext).delay
  const delay = delayProp ?? providerDelay
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const [instant, setInstant] = React.useState(false)
  const triggerRef = React.useRef<HTMLElement | null>(null)
  const showTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const hideTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )

  const requestClose = React.useCallback(
    (closeDelay: number) => {
      if (showTimer.current) clearTimeout(showTimer.current)
      hideTimer.current = setTimeout(() => {
        setInstant(false)
        setOpen(false)
      }, closeDelay)
    },
    [setOpen],
  )

  const value = React.useMemo<TooltipContextValue>(
    () => ({
      open,
      setOpen,
      instant,
      setInstant,
      triggerRef,
      requestClose,
      delay,
      showTimer,
      hideTimer,
    }),
    [open, setOpen, instant, requestClose, delay],
  )
  return (
    <TooltipContext.Provider value={value}>
      {children}
    </TooltipContext.Provider>
  )
}

function TooltipTrigger({
  render,
  ...props
}: useRender.ComponentProps<"button">) {
  const ctx = React.useContext(TooltipContext)

  const scheduleOpen = (warm: boolean) => {
    if (!ctx) return
    if (ctx.hideTimer.current) clearTimeout(ctx.hideTimer.current)
    if (warm || ctx.delay === 0) {
      ctx.setInstant(warm)
      ctx.setOpen(true)
      return
    }
    if (ctx.showTimer.current) clearTimeout(ctx.showTimer.current)
    ctx.showTimer.current = setTimeout(() => ctx.setOpen(true), ctx.delay)
  }

  const defaultProps = {
    "data-slot": "tooltip-trigger",
    type: render ? undefined : "button",
    onFocus: () => scheduleOpen(false),
    onBlur: () => ctx?.requestClose(0),
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch") return
      scheduleOpen(ctx?.open ?? false)
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "touch") return
      ctx?.requestClose(0)
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === "Escape") ctx?.requestClose(0)
    },
  }

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
    ref: (el: HTMLElement | null) => {
      if (ctx?.triggerRef) ctx.triggerRef.current = el
    },
  })
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  anchor,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  side?: FloatingSide
  sideOffset?: number
  align?: FloatingAlign
  alignOffset?: number
  anchor?: FloatingAnchor
}) {
  const ctx = React.useContext(TooltipContext)
  const positionerRef = React.useRef<HTMLDivElement | null>(null)
  const [placement, setPlacement] = React.useState<FloatingPlacement | null>(null)
  const open = ctx?.open ?? false

  React.useLayoutEffect(() => {
    if (!open) {
      setPlacement(null)
      return
    }
    const anchorElement = resolveFloatingAnchor(anchor, ctx?.triggerRef.current ?? null)
    const popup = positionerRef.current?.firstElementChild as HTMLElement | null
    if (!anchorElement || !popup) return
    setPlacement(
      computeFloatingPlacement(anchorElement, popup, side, align, sideOffset, alignOffset),
    )
  }, [open, ctx?.triggerRef, anchor, side, align, sideOffset, alignOffset])

  React.useEffect(() => {
    if (!open) return
    const hide = () => ctx?.requestClose(0)
    window.addEventListener("resize", hide)
    window.addEventListener("scroll", hide, true)
    return () => {
      window.removeEventListener("resize", hide)
      window.removeEventListener("scroll", hide, true)
    }
  }, [open, ctx])

  if (!ctx || !open) return null

  return (
    <div
      className="fixed isolate z-50"
      data-align={align}
      data-side={placement?.side ?? side}
      data-slot="tooltip-positioner"
      ref={positionerRef}
      style={{
        left: placement?.left ?? 0,
        top: placement?.top ?? 0,
        visibility: placement ? undefined : "hidden",
      }}
    >
      <div
        data-slot="tooltip-content"
        data-side={placement?.side ?? side}
        data-state="delayed-open"
        data-open
        data-instant={ctx.instant || undefined}
        className={cn(
          "ca-tooltip__popup rounded-xl inline-flex items-center gap-1.5 has-data-[slot=kbd]:pr-1.5 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-lg data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-instant:transition-none",
          className
        )}
        style={{ transformOrigin: placement?.transformOrigin }}
        {...props}
      >
        {children}
        <span className="ca-tooltip__arrow" data-side={placement?.side ?? side} />
      </div>
    </div>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
