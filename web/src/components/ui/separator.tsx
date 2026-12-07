"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

function Separator({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<"div"> & {
  orientation?: "horizontal" | "vertical"
}) {
  return (
    <div
      aria-orientation={orientation}
      data-horizontal={orientation === "horizontal" ? "" : undefined}
      data-slot="separator"
      data-vertical={orientation === "vertical" ? "" : undefined}
      role="separator"
      className={cn(
        "ca-separator data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
        className
      )}
      {...props}
    />
  )
}

export { Separator }
