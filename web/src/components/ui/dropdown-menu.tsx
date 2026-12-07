"use client"

import * as React from "react"

import {
  computeFloatingPlacement,
  resolveFloatingAnchor,
  type FloatingAlign,
  type FloatingPlacement,
  type FloatingSide,
} from "@/lib/floating"
import { mergeProps, useRender } from "@/lib/use-render"
import { cn } from "@/lib/utils"
import { ChevronRightIcon, CheckIcon } from "lucide-react"

/* ---------------------------------------------------------------- Context */

interface ItemRecord {
  id: string
  text: string
  disabled?: boolean
  element?: HTMLElement | null
}

interface MenuContextValue {
  open: boolean
  setOpen(open: boolean): void
  triggerRef: React.RefObject<HTMLElement | null>
  popupId: string
  items: ItemRecord[]
  registerItem(record: ItemRecord): () => void
  activeId: string | null
  setActiveId(id: string | null): void
  closeAll(): void
  isSubmenu: boolean
  parentMenu?: MenuContextValue
  /** The item id this submenu's trigger occupies in the parent menu. */
  triggerItemId?: string
  setTriggerItemId(id: string): void
  rtl: boolean
  /**
   * Pointer-grace ("safe triangle") state shared by a menu tree: while the
   * pointer travels inside the triangle between its last position and the
   * open submenu's near edge, sibling items must not steal the highlight.
   */
  grace: React.MutableRefObject<{
    sub: { popupId: string; rtl: boolean } | null
    last: { x: number; y: number } | null
  }>
  /** True while (x,y) is inside the grace triangle; also records the point. */
  checkPointerGrace(x: number, y: number): boolean
}

const MenuContext = React.createContext<MenuContextValue | null>(null)

const RadioGroupContext = React.createContext<{
  value: unknown
  setValue(value: unknown): void
} | null>(null)

function useMenuRoot(
  openProp: boolean | undefined,
  defaultOpen: boolean,
  onOpenChange: ((open: boolean) => void) | undefined,
) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  return [open, setOpen] as const
}

function MenuRootInner({
  open,
  setOpen,
  isSubmenu,
  children,
}: {
  open: boolean
  setOpen(open: boolean): void
  isSubmenu: boolean
  children?: React.ReactNode
}) {
  const parentMenu = React.useContext(MenuContext)
  const triggerRef = React.useRef<HTMLElement | null>(null)
  const popupId = React.useId()
  const itemsRef = React.useRef<ItemRecord[]>([])
  const [items, setItems] = React.useState<ItemRecord[]>([])
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [triggerItemId, setTriggerItemId] = React.useState<string>()

  const registerItem = React.useCallback((record: ItemRecord) => {
    itemsRef.current = [...itemsRef.current, record]
    setItems(itemsRef.current)
    return () => {
      itemsRef.current = itemsRef.current.filter((i) => i.id !== record.id)
      setItems(itemsRef.current)
    }
  }, [])

  const closeAll = React.useCallback(() => {
    let m: MenuContextValue | undefined = parentMenu ?? undefined
    setOpen(false)
    while (m) {
      m.setOpen(false)
      m = m.parentMenu
    }
    // Refocus the root trigger after the whole tree closes.
    let root: MenuContextValue | null = null
    m = parentMenu ?? undefined
    while (m) {
      root = m
      m = m.parentMenu
    }
    const t = root?.triggerRef.current
    if (t) requestAnimationFrame(() => t.focus())
  }, [parentMenu, setOpen])

  const rtl =
    typeof document !== "undefined" &&
    document.documentElement.dir === "rtl"

  const grace = React.useRef<{
    sub: { popupId: string; rtl: boolean } | null
    last: { x: number; y: number } | null
  }>({ sub: null, last: null })

  const checkPointerGrace = React.useCallback(
    (x: number, y: number): boolean => {
      const { sub, last } = grace.current
      grace.current.last = { x, y }
      if (!sub || !last) return false
      const popup = document.getElementById(sub.popupId)
      if (!popup) return false
      const rect = popup.getBoundingClientRect()
      const edgeX = sub.rtl ? rect.right : rect.left
      // Pointer must still be on the parent side of the near edge.
      if (sub.rtl ? x < edgeX : x > edgeX) return false
      // Point-in-triangle: (last) — (edgeX,top) — (edgeX,bottom).
      const cross = (
        ax: number,
        ay: number,
        bx: number,
        by: number,
      ) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax))
      const d1 = cross(last.x, last.y, edgeX, rect.top)
      const d2 = cross(edgeX, rect.top, edgeX, rect.bottom)
      const d3 = cross(edgeX, rect.bottom, last.x, last.y)
      const hasNeg = d1 < 0 || d2 < 0 || d3 < 0
      const hasPos = d1 > 0 || d2 > 0 || d3 > 0
      return !(hasNeg && hasPos)
    },
    [],
  )

  // Expose this submenu's popup to the parent's grace check while open.
  React.useEffect(() => {
    if (!isSubmenu || !parentMenu) return
    if (open) {
      parentMenu.grace.current.sub = { popupId, rtl }
      return () => {
        if (parentMenu.grace.current.sub?.popupId === popupId) {
          parentMenu.grace.current.sub = null
        }
      }
    }
    if (parentMenu.grace.current.sub?.popupId === popupId) {
      parentMenu.grace.current.sub = null
    }
  }, [isSubmenu, parentMenu, open, popupId, rtl])

  const value = React.useMemo<MenuContextValue>(
    () => ({
      open,
      setOpen,
      triggerRef,
      popupId,
      items,
      registerItem,
      activeId,
      setActiveId,
      closeAll,
      isSubmenu,
      parentMenu: parentMenu ?? undefined,
      triggerItemId,
      setTriggerItemId,
      rtl,
      grace,
      checkPointerGrace,
    }),
    [
      open,
      setOpen,
      popupId,
      items,
      registerItem,
      activeId,
      closeAll,
      isSubmenu,
      parentMenu,
      triggerItemId,
      rtl,
      checkPointerGrace,
    ],
  )

  // Hover intent: when the parent menu highlights a different item, close this
  // submenu — but after a short grace period, and never while the pointer is
  // inside this submenu's popup (diagonal pointer travel stays open).
  React.useEffect(() => {
    if (!isSubmenu || !open || !parentMenu || !triggerItemId) return
    if (parentMenu.activeId === triggerItemId) return
    const timer = setTimeout(() => {
      if (document.getElementById(popupId)?.matches(":hover")) return
      setOpen(false)
    }, 250)
    return () => clearTimeout(timer)
  }, [isSubmenu, open, parentMenu, triggerItemId, popupId, setOpen])

  return (
    <MenuContext.Provider value={value}>{children}</MenuContext.Provider>
  )
}

function DropdownMenu({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  // Accepted for API parity — the owned menu is always modal-scoped to its popup.
  modal: _modal,
  children,
}: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  modal?: boolean
  children?: React.ReactNode
}) {
  const [open, setOpen] = useMenuRoot(openProp, defaultOpen, onOpenChange)
  return (
    <MenuRootInner open={open} setOpen={setOpen} isSubmenu={false}>
      {children}
    </MenuRootInner>
  )
}

function DropdownMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

/* ---------------------------------------------------------------- Trigger */

function DropdownMenuTrigger({
  render,
  ...props
}: useRender.ComponentProps<"button">) {
  const ctx = React.useContext(MenuContext)
  const defaultProps = {
    "aria-controls": ctx?.open ? ctx.popupId : undefined,
    "aria-expanded": ctx?.open,
    "aria-haspopup": "menu" as const,
    "data-popup-open": ctx?.open || undefined,
    "data-slot": "dropdown-menu-trigger",
    type: render ? undefined : "button",
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      if (!event.defaultPrevented) ctx?.setOpen(!ctx.open)
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key === "ArrowDown") {
        event.preventDefault()
        ctx?.setOpen(true)
      } else if (event.key === "Escape" && ctx?.open) {
        event.preventDefault()
        ctx.setOpen(false)
      }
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

/* ---------------------------------------------------------------- Content */

function enabledItems(ctx: MenuContextValue): ItemRecord[] {
  return ctx.items.filter((i) => !i.disabled)
}

function moveActive(ctx: MenuContextValue, delta: number) {
  const list = enabledItems(ctx)
  if (list.length === 0) return
  const current = list.findIndex((i) => i.id === ctx.activeId)
  const next =
    current === -1
      ? delta === 1
        ? list[0]
        : list[list.length - 1]
      : list[(current + delta + list.length) % list.length]
  ctx.setActiveId(next.id)
  next.element?.focus()
}

function MenuContentInner({
  className,
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  children,
  onKeyDown,
  ...props
}: React.ComponentProps<"div"> & {
  align?: FloatingAlign
  alignOffset?: number
  side?: FloatingSide
  sideOffset?: number
}) {
  const ctx = React.useContext(MenuContext)
  const positionerRef = React.useRef<HTMLDivElement | null>(null)
  const popupRef = React.useRef<HTMLDivElement | null>(null)
  const [placement, setPlacement] = React.useState<FloatingPlacement | null>(null)
  const typeaheadBuffer = React.useRef("")
  const typeaheadTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const open = ctx?.open ?? false
  // Submenus open on the inline-end side — flip horizontally in RTL.
  const resolvedSide: FloatingSide =
    ctx?.isSubmenu && ctx.rtl
      ? side === "right"
        ? "left"
        : side === "left"
          ? "right"
          : side
      : side

  React.useLayoutEffect(() => {
    if (!open) {
      setPlacement(null)
      return
    }
    const anchor = resolveFloatingAnchor(undefined, ctx?.triggerRef.current ?? null)
    const popup = popupRef.current
    if (!anchor || !popup) return
    setPlacement(computeFloatingPlacement(anchor, popup, resolvedSide, align, sideOffset, alignOffset))
  }, [open, ctx?.triggerRef, resolvedSide, align, sideOffset, alignOffset])

  // Roving focus: highlight (and focus) the first enabled item on open.
  // Items mount (and register) when the popup opens, so re-run when the
  // context identity changes — the initial run may still see an empty list.
  React.useEffect(() => {
    if (!ctx) return
    if (!open) {
      if (ctx.activeId !== null) ctx.setActiveId(null)
      return
    }
    if (ctx.activeId !== null) return
    const first = enabledItems(ctx)[0]
    if (first) {
      ctx.setActiveId(first.id)
      requestAnimationFrame(() => first.element?.focus())
    }
  }, [open, ctx])

  // Outside dismissal — skip clicks inside any popup of this menu tree.
  React.useEffect(() => {
    if (!open || !ctx) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (ctx.triggerRef.current?.contains(target)) return
      // Any element marked as part of this menu tree counts as inside.
      if ((target as HTMLElement).closest?.("[data-menu-popup]")) return
      ctx.closeAll()
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [open, ctx])

  // Focus returns to the trigger on close — for submenus that is the
  // sub-trigger, for the root menu the dropdown trigger itself. Gated on the
  // open → closed transition: a mounted-but-closed submenu must not steal
  // focus back to its trigger on every context change.
  const wasOpen = React.useRef(false)
  React.useEffect(() => {
    if (open) {
      wasOpen.current = true
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    ctx?.triggerRef.current?.focus()
  }, [open, ctx])

  if (!ctx || !open) return null

  const anchorWidth = ctx.triggerRef.current?.getBoundingClientRect().width

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    // A submenu's popup is nested inside the parent popup's DOM — stop
    // handled keys from also reaching the parent's handler.
    if (ctx.isSubmenu) event.stopPropagation()
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault()
        moveActive(ctx, 1)
        break
      case "ArrowUp":
        event.preventDefault()
        moveActive(ctx, -1)
        break
      case "Home":
        event.preventDefault()
        {
          const first = enabledItems(ctx)[0]
          if (first) {
            ctx.setActiveId(first.id)
            first.element?.focus()
          }
        }
        break
      case "End":
        event.preventDefault()
        {
          const list = enabledItems(ctx)
          const last = list[list.length - 1]
          if (last) {
            ctx.setActiveId(last.id)
            last.element?.focus()
          }
        }
        break
      case "Escape":
        event.preventDefault()
        event.stopPropagation()
        ctx.setOpen(false)
        break
      case "ArrowLeft":
        if (ctx.isSubmenu && ctx.rtl === false) {
          event.preventDefault()
          event.stopPropagation()
          ctx.setOpen(false)
          ctx.triggerRef.current?.focus()
        } else if (ctx.isSubmenu && ctx.rtl) {
          // In RTL, ArrowLeft opens toward the submenu side.
        }
        break
      case "ArrowRight":
        if (ctx.isSubmenu && ctx.rtl) {
          event.preventDefault()
          event.stopPropagation()
          ctx.setOpen(false)
          ctx.triggerRef.current?.focus()
        }
        break
      case "Tab":
        ctx.closeAll()
        break
      default:
        if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
          if (typeaheadTimer.current) clearTimeout(typeaheadTimer.current)
          typeaheadTimer.current = setTimeout(() => {
            typeaheadBuffer.current = ""
          }, 700)
          typeaheadBuffer.current += event.key.toLowerCase()
          const match = enabledItems(ctx).find((i) =>
            i.text.toLowerCase().startsWith(typeaheadBuffer.current),
          )
          if (match) {
            ctx.setActiveId(match.id)
            match.element?.focus()
          }
        }
    }
  }

  return (
    <div
      className="fixed isolate z-50 outline-none"
      data-align={align}
      data-menu-positioner
      data-side={placement?.side ?? resolvedSide}
      ref={positionerRef}
      style={{
        left: placement?.left ?? 0,
        top: placement?.top ?? 0,
        visibility: placement ? undefined : "hidden",
        ["--anchor-width" as string]: anchorWidth ? `${anchorWidth}px` : undefined,
      }}
    >
      <div
        data-menu-popup
        data-slot="dropdown-menu-content"
        data-side={placement?.side ?? resolvedSide}
        data-open
        id={ctx.popupId}
        ref={popupRef}
        role="menu"
        className={cn("ca-dropdown__menu z-50 max-h-(--available-height) w-(--anchor-width) min-w-48 overflow-x-hidden rounded-3xl p-1.5 ring-1 ring-foreground/5 duration-100 outline-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:overflow-hidden data-closed:fade-out-0 data-closed:zoom-out-95", className )}
        style={{ transformOrigin: placement?.transformOrigin }}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          if (!e.defaultPrevented) handleKeyDown(e)
        }}
        onPointerMove={(e) => {
          // Keep the grace triangle's last point fresh over non-item areas.
          ctx.checkPointerGrace(e.clientX, e.clientY)
        }}
        {...props}
      >
        {children}
      </div>
    </div>
  )
}

function DropdownMenuContent(
  props: React.ComponentProps<typeof MenuContentInner>,
) {
  return <MenuContentInner {...props} />
}

/* ----------------------------------------------------------------- Items */

function useRegisterMenuItem(
  disabled: boolean | undefined,
  ref: React.RefObject<HTMLElement | null>,
  menu?: MenuContextValue | null,
) {
  const own = React.useContext(MenuContext)
  const ctx = menu ?? own
  const id = React.useId()
  // Depend on the stable registerItem callback — depending on ctx loops:
  // registering mutates ctx.items, which recreates ctx.
  const registerItem = ctx?.registerItem
  React.useEffect(() => {
    if (!registerItem) return
    const text = ref.current?.textContent?.trim() ?? ""
    return registerItem({ id, text, disabled, element: ref.current })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerItem, id, disabled])
  return { ctx, id }
}

function useItemRef() {
  return React.useRef<HTMLElement | null>(null)
}

function menuItemHandlers(
  ctx: MenuContextValue | null,
  id: string,
  disabled: boolean | undefined,
  onClick?: React.MouseEventHandler,
  onPointerMove?: React.PointerEventHandler,
) {
  return {
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      onClick?.(event as never)
      if (event.defaultPrevented || disabled) return
      ctx?.closeAll()
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      onPointerMove?.(event as never)
      if (ctx?.checkPointerGrace(event.clientX, event.clientY)) return
      if (!disabled) ctx?.setActiveId(id)
    },
  }
}

function DropdownMenuGroup(props: React.ComponentProps<"div">) {
  return <div data-slot="dropdown-menu-group" role="group" {...props} />
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<"div"> & {
  inset?: boolean
}) {
  return (
    <div
      data-inset={inset}
      data-slot="dropdown-menu-label"
      className={cn(
        "ca-dropdown__label px-3 py-2.5 data-inset:ps-9.5",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  disabled,
  onClick,
  onPointerMove,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  inset?: boolean
  variant?: "default" | "destructive"
  disabled?: boolean
}) {
  const ref = useItemRef()
  const { ctx, id } = useRegisterMenuItem(disabled, ref)
  const handlers = menuItemHandlers(ctx, id, disabled, onClick, onPointerMove)
  return (
    <div
      aria-disabled={disabled || undefined}
      data-disabled={disabled || undefined}
      data-highlighted={ctx?.activeId === id || undefined}
      data-inset={inset}
      data-slot="dropdown-menu-item"
      data-variant={variant}
      ref={ref as React.Ref<HTMLDivElement>}
      role="menuitem"
      tabIndex={-1}
      className={cn(
        "ca-dropdown__item group/dropdown-menu-item gap-2.5 rounded-2xl px-3 py-2 text-sm font-medium outline-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-9.5 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive",
        className
      )}
      {...handlers}
      {...props}
    >
      {children}
    </div>
  )
}

/* --------------------------------------------------------------- Submenu */

function DropdownMenuSub({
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
  const [open, setOpen] = useMenuRoot(openProp, defaultOpen, onOpenChange)
  return (
    <MenuRootInner open={open} setOpen={setOpen} isSubmenu>
      {children}
    </MenuRootInner>
  )
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  disabled,
  onPointerEnter,
  onPointerLeave,
  onKeyDown,
  onClick,
  ref,
  ...props
}: React.ComponentProps<"div"> & {
  inset?: boolean
  disabled?: boolean
}) {
  const itemRef = useItemRef()
  const sub = React.useContext(MenuContext)
  const parent = sub?.parentMenu
  // The trigger lives in the PARENT menu's item list — roving focus,
  // typeahead and sibling-close logic all operate there.
  const { id } = useRegisterMenuItem(disabled, itemRef, parent)
  React.useEffect(() => {
    sub?.setTriggerItemId(id)
  }, [sub, id])
  const hoverTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  return (
    <div
      aria-expanded={sub?.open}
      aria-haspopup="menu"
      data-disabled={disabled || undefined}
      data-highlighted={parent?.activeId === id || undefined}
      data-inset={inset}
      data-open={sub?.open || undefined}
      data-popup-open={sub?.open || undefined}
      data-slot="dropdown-menu-sub-trigger"
      ref={(el: HTMLDivElement | null) => {
        itemRef.current = el
        if (sub?.triggerRef) sub.triggerRef.current = el
        if (typeof ref === "function") ref(el as never)
        else if (ref) (ref as React.MutableRefObject<HTMLElement | null>).current = el
      }}
      role="menuitem"
      tabIndex={-1}
      className={cn(
        "ca-dropdown__item gap-2 rounded-2xl px-3 py-2 text-sm font-medium outline-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-9.5 data-popup-open:bg-accent data-popup-open:text-accent-foreground data-open:bg-accent data-open:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      onClick={(event) => {
        onClick?.(event)
        if (!disabled && !event.defaultPrevented) {
          parent?.setActiveId(id)
          sub?.setOpen(true)
        }
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        const openKey = parent?.rtl ? "ArrowLeft" : "ArrowRight"
        if (!disabled && (event.key === openKey || event.key === "Enter" || event.key === " ")) {
          event.preventDefault()
          parent?.setActiveId(id)
          sub?.setOpen(true)
        }
      }}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        if (disabled) return
        if (parent?.checkPointerGrace(event.clientX, event.clientY)) return
        parent?.setActiveId(id)
        if (hoverTimer.current) clearTimeout(hoverTimer.current)
        hoverTimer.current = setTimeout(() => sub?.setOpen(true), 120)
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        if (hoverTimer.current) clearTimeout(hoverTimer.current)
      }}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto rtl:rotate-180" />
    </div>
  )
}

function DropdownMenuSubContent({
  align = "start",
  alignOffset = -3,
  side = "right",
  sideOffset = 0,
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      data-slot="dropdown-menu-sub-content"
      className={cn("ca-dropdown__menu w-auto min-w-36 rounded-3xl p-1.5 ring-1 ring-foreground/5 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95", className )}
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      {...props}
    />
  )
}

/* ------------------------------------------------- Checkbox / radio items */

function DropdownMenuCheckboxItem({
  className,
  children,
  checked: checkedProp,
  defaultChecked = false,
  onCheckedChange,
  inset,
  disabled,
  onClick,
  onPointerMove,
  ...props
}: React.ComponentProps<"div"> & {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  inset?: boolean
  disabled?: boolean
}) {
  const ref = useItemRef()
  const { ctx, id } = useRegisterMenuItem(disabled, ref)
  const [uncontrolled, setUncontrolled] = React.useState(defaultChecked)
  const checked = checkedProp ?? uncontrolled
  return (
    <div
      aria-checked={checked}
      data-checked={checked || undefined}
      data-disabled={disabled || undefined}
      data-highlighted={ctx?.activeId === id || undefined}
      data-inset={inset}
      data-slot="dropdown-menu-checkbox-item"
      data-unchecked={!checked || undefined}
      ref={ref as React.Ref<HTMLDivElement>}
      role="menuitemcheckbox"
      tabIndex={-1}
      className={cn(
        "ca-dropdown__item gap-2.5 rounded-2xl py-2 pe-8 ps-3 text-sm font-medium outline-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:ps-9.5 data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented || disabled || !ctx) return
        const next = !checked
        if (checkedProp === undefined) setUncontrolled(next)
        onCheckedChange?.(next)
        ctx.closeAll()
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        if (ctx?.checkPointerGrace(event.clientX, event.clientY)) return
        if (!disabled) ctx?.setActiveId(id)
      }}
      {...props}
    >
      <span
        className="pointer-events-none absolute right-2 flex items-center justify-center"
        data-slot="dropdown-menu-checkbox-item-indicator"
      >
        {checked ? <CheckIcon /> : null}
      </span>
      {children}
    </div>
  )
}

function DropdownMenuRadioGroup({
  value: valueProp,
  defaultValue,
  onValueChange,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  value?: unknown
  defaultValue?: unknown
  onValueChange?: (value: unknown) => void
}) {
  const [uncontrolled, setUncontrolled] = React.useState<unknown>(defaultValue)
  const value = valueProp ?? uncontrolled
  const setValue = React.useCallback(
    (next: unknown) => {
      if (valueProp === undefined) setUncontrolled(next)
      onValueChange?.(next)
    },
    [valueProp, onValueChange],
  )
  const ctxValue = React.useMemo(() => ({ value, setValue }), [value, setValue])
  return (
    <RadioGroupContext.Provider value={ctxValue}>
      <div data-slot="dropdown-menu-radio-group" role="group" {...props}>
        {children}
      </div>
    </RadioGroupContext.Provider>
  )
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  value,
  disabled,
  onClick,
  onPointerMove,
  ...props
}: React.ComponentProps<"div"> & {
  inset?: boolean
  value?: unknown
  disabled?: boolean
}) {
  const ref = useItemRef()
  const { ctx, id } = useRegisterMenuItem(disabled, ref)
  const group = React.useContext(RadioGroupContext)
  const checked = group?.value === value
  return (
    <div
      aria-checked={checked}
      data-checked={checked || undefined}
      data-disabled={disabled || undefined}
      data-highlighted={ctx?.activeId === id || undefined}
      data-inset={inset}
      data-slot="dropdown-menu-radio-item"
      data-unchecked={!checked || undefined}
      ref={ref as React.Ref<HTMLDivElement>}
      role="menuitemradio"
      tabIndex={-1}
      className={cn(
        "ca-dropdown__item gap-2.5 rounded-2xl py-2 pe-8 ps-3 text-sm font-medium outline-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:ps-9.5 data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented || disabled || !ctx) return
        group?.setValue(value)
        ctx.closeAll()
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        if (ctx?.checkPointerGrace(event.clientX, event.clientY)) return
        if (!disabled) ctx?.setActiveId(id)
      }}
      {...props}
    >
      <span
        className="pointer-events-none absolute right-2 flex items-center justify-center"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        {checked ? <CheckIcon /> : null}
      </span>
      {children}
    </div>
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dropdown-menu-separator"
      role="separator"
      className={cn("-mx-1.5 my-1.5 h-px bg-border/50", className)}
      {...props}
    />
  )
}

function DropdownMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "ml-auto text-xs text-muted-foreground group-focus/dropdown-menu-item:text-accent-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
}
