"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

interface SheetContextValue {
  open: boolean
  setOpen(open: boolean): void
  popupId: string
  titleId?: string
  descriptionId?: string
  setTitleId(id: string | undefined): void
  setDescriptionId(id: string | undefined): void
}

const SheetContext = React.createContext<SheetContextValue | null>(null)

function Sheet({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children?: React.ReactNode
}) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const popupId = React.useId()
  const [titleId, setTitleId] = React.useState<string>()
  const [descriptionId, setDescriptionId] = React.useState<string>()
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  const value = React.useMemo<SheetContextValue>(
    () => ({
      open,
      setOpen,
      popupId,
      titleId,
      descriptionId,
      setTitleId,
      setDescriptionId,
    }),
    [open, setOpen, popupId, titleId, descriptionId],
  )
  return (
    <SheetContext.Provider value={value}>{children}</SheetContext.Provider>
  )
}

function SheetTrigger({
  onClick,
  ...props
}: React.ComponentProps<"button">) {
  const ctx = React.useContext(SheetContext)
  return (
    <button
      aria-controls={ctx?.open ? ctx.popupId : undefined}
      aria-expanded={ctx?.open}
      data-slot="sheet-trigger"
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) ctx?.setOpen(true)
      }}
      type="button"
      {...props}
    />
  )
}

function SheetClose({
  onClick,
  ...props
}: React.ComponentProps<"button">) {
  const ctx = React.useContext(SheetContext)
  return (
    <button
      data-slot="sheet-close"
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) ctx?.setOpen(false)
      }}
      type="button"
      {...props}
    />
  )
}

function SheetOverlay({
  className,
  onClick,
  ...props
}: React.ComponentProps<"div">) {
  const ctx = React.useContext(SheetContext)
  return (
    <div
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-overlay transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-sm",
        className
      )}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) ctx?.setOpen(false)
      }}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: React.ComponentProps<"div"> & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  const ctx = React.useContext(SheetContext)
  const dialogRef = React.useRef<HTMLDialogElement | null>(null)
  const open = ctx?.open ?? false
  const [present, setPresent] = React.useState(open)
  const [phase, setPhase] = React.useState<"starting" | "settled" | "ending">(
    open ? "settled" : "starting",
  )
  const preOpenFocus = React.useRef<Element | null>(null)

  React.useLayoutEffect(() => {
    if (open && !present) {
      preOpenFocus.current = document.activeElement
      setPresent(true)
      setPhase("starting")
    } else if (!open && present && phase !== "ending") {
      setPhase("ending")
    }
  }, [open, present, phase])

  React.useEffect(() => {
    const el = dialogRef.current
    if (el && present && open && !el.open) el.showModal()
  }, [present, open])

  React.useLayoutEffect(() => {
    if (phase !== "starting" || !present) return
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => setPhase("settled")),
    )
    return () => cancelAnimationFrame(frame)
  }, [phase, present])

  React.useEffect(() => {
    const el = dialogRef.current
    if (phase !== "ending" || !el) return
    const finish = () => {
      el.close()
      setPresent(false)
      setPhase("starting")
      ;(preOpenFocus.current as HTMLElement | null)?.focus?.()
    }
    const timer = setTimeout(finish, 300)
    const onEnd = (event: TransitionEvent) => {
      if (
        event.target === el ||
        (event.target as HTMLElement).dataset?.slot === "sheet-content"
      ) {
        clearTimeout(timer)
        finish()
      }
    }
    el.addEventListener("transitionend", onEnd)
    return () => {
      clearTimeout(timer)
      el.removeEventListener("transitionend", onEnd)
    }
  }, [phase])

  React.useEffect(() => {
    const el = dialogRef.current
    if (!el || !present) return
    const onCancel = (event: Event) => {
      event.preventDefault()
      ctx?.setOpen(false)
    }
    el.addEventListener("cancel", onCancel)
    return () => el.removeEventListener("cancel", onCancel)
  }, [present, ctx])

  if (!ctx || !present) return null

  return (
    <dialog
      aria-describedby={ctx.descriptionId}
      aria-labelledby={ctx.titleId}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none border-none bg-transparent p-0"
      data-slot="sheet-core"
      id={ctx.popupId}
      ref={dialogRef}
    >
      <SheetOverlay
        data-ending-style={phase === "ending" ? "" : undefined}
        data-starting-style={phase === "starting" ? "" : undefined}
      />
      <div
        data-slot="sheet-content"
        data-side={side}
        data-ending-style={phase === "ending" ? "" : undefined}
        data-starting-style={phase === "starting" ? "" : undefined}
        className={cn(
          "ca-sheet",
          side === "right" ? "ca-sheet--end" : side === "left" ? "ca-sheet--start" : side === "bottom" ? "ca-sheet--bottom" : "",
          "fixed z-50 flex flex-col bg-popover bg-clip-padding text-sm text-popover-foreground shadow-xl transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <Button
            aria-label="Close"
            className="absolute top-4 right-4 bg-secondary"
            data-slot="sheet-close"
            onClick={() => ctx.setOpen(false)}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </Button>
        )}
      </div>
    </dialog>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-6", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-6", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  id: idProp,
  ...props
}: React.ComponentProps<"h2">) {
  const ctx = React.useContext(SheetContext)
  const generatedId = React.useId()
  const id = idProp ?? generatedId
  const setTitleId = ctx?.setTitleId
  // Layout effect: aria-labelledby must be on the <dialog> before it opens.
  React.useLayoutEffect(() => {
    setTitleId?.(id)
    return () => setTitleId?.(undefined)
  }, [setTitleId, id])
  return (
    <h2
      data-slot="sheet-title"
      id={id}
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  id: idProp,
  ...props
}: React.ComponentProps<"p">) {
  const ctx = React.useContext(SheetContext)
  const generatedId = React.useId()
  const id = idProp ?? generatedId
  const setDescriptionId = ctx?.setDescriptionId
  React.useLayoutEffect(() => {
    setDescriptionId?.(id)
    return () => setDescriptionId?.(undefined)
  }, [setDescriptionId, id])
  return (
    <p
      data-slot="sheet-description"
      id={id}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
