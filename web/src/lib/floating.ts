/**
 * VENDORED COPY — canonical source: packages/ui/src/lib/floating.ts
 * This file is duplicated into packages/sitekit/lib and
 * apps/chain-hub/app/web/src/lib on purpose: both kits stay self-contained
 * and may not depend on @silvfox/ui. Apply fixes to all three copies.
 */
/**
 * Owned anchored-positioning math shared by tooltip, popover, menu and
 * select: side/align + offsets, viewport-margin clamping and a flip to
 * the roomier side when the preferred one does not fit. Replaces the
 * positioner Base UI provided.
 */

export type FloatingSide = "top" | "bottom" | "left" | "right";
export type FloatingAlign = "start" | "center" | "end";

export type FloatingAnchor =
  | HTMLElement
  | { current: HTMLElement | null }
  | null
  | undefined;

export const FLOATING_VIEWPORT_MARGIN_PX = 8;

export interface FloatingPlacement {
  left: number;
  top: number;
  side: FloatingSide;
  transformOrigin: string;
}

const OPPOSITE: Record<FloatingSide, FloatingSide> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

export function resolveFloatingAnchor(
  anchor: FloatingAnchor,
  fallback: HTMLElement | null,
): HTMLElement | null {
  if (anchor instanceof HTMLElement) return anchor;
  if (anchor && "current" in anchor) return anchor.current;
  return fallback;
}

export function computeFloatingPlacement(
  anchor: HTMLElement,
  tip: HTMLElement,
  side: FloatingSide,
  align: FloatingAlign,
  sideOffset: number,
  alignOffset = 0,
): FloatingPlacement {
  const rect = anchor.getBoundingClientRect();
  const tipRect = tip.getBoundingClientRect();
  const space: Record<FloatingSide, number> = {
    top: rect.top,
    bottom: window.innerHeight - rect.bottom,
    left: rect.left,
    right: window.innerWidth - rect.right,
  };
  const need =
    side === "top" || side === "bottom"
      ? tipRect.height + sideOffset
      : tipRect.width + sideOffset;

  let resolvedSide = side;
  if (
    space[side] - FLOATING_VIEWPORT_MARGIN_PX < need &&
    space[OPPOSITE[side]] > space[side]
  ) {
    resolvedSide = OPPOSITE[side];
  }

  let left = 0;
  let top = 0;
  if (resolvedSide === "top" || resolvedSide === "bottom") {
    left =
      (align === "start"
        ? rect.left
        : align === "end"
          ? rect.right - tipRect.width
          : rect.left + rect.width / 2 - tipRect.width / 2) + alignOffset;
    left = Math.max(
      FLOATING_VIEWPORT_MARGIN_PX,
      Math.min(
        left,
        window.innerWidth - tipRect.width - FLOATING_VIEWPORT_MARGIN_PX,
      ),
    );
    top =
      resolvedSide === "top"
        ? rect.top - tipRect.height - sideOffset
        : rect.bottom + sideOffset;
  } else {
    top =
      (align === "start"
        ? rect.top
        : align === "end"
          ? rect.bottom - tipRect.height
          : rect.top + rect.height / 2 - tipRect.height / 2) + alignOffset;
    top = Math.max(
      FLOATING_VIEWPORT_MARGIN_PX,
      Math.min(
        top,
        window.innerHeight - tipRect.height - FLOATING_VIEWPORT_MARGIN_PX,
      ),
    );
    left =
      resolvedSide === "left"
        ? rect.left - tipRect.width - sideOffset
        : rect.right + sideOffset;
  }

  const originX = Math.round(rect.left + rect.width / 2 - left);
  const originY =
    resolvedSide === "top"
      ? tipRect.height + sideOffset
      : resolvedSide === "bottom"
        ? -sideOffset
        : Math.round(rect.top + rect.height / 2 - top);
  const transformOrigin =
    resolvedSide === "left" || resolvedSide === "right"
      ? `${resolvedSide === "right" ? -sideOffset : tipRect.width + sideOffset}px ${originY}px`
      : `${originX}px ${originY}px`;

  return {
    left: Math.round(left),
    top: Math.round(top),
    side: resolvedSide,
    transformOrigin,
  };
}
