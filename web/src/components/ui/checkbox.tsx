"use client";

import * as React from "react";
import { Check, Minus } from "lucide-react";

import { cn } from "../../lib/utils";

export interface CheckboxProps
  extends Omit<
    React.ComponentPropsWithoutRef<"button">,
    "onChange" | "type" | "value" | "children"
  > {
  className?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (
    checked: boolean,
    event:
      | React.MouseEvent<HTMLButtonElement>
      | React.KeyboardEvent<HTMLButtonElement>,
  ) => void;
  disabled?: boolean;
  required?: boolean;
  readOnly?: boolean;
  name?: string;
  value?: string;
}

export function Checkbox({
  className,
  checked: checkedProp,
  defaultChecked = false,
  indeterminate = false,
  onCheckedChange,
  disabled,
  required,
  readOnly,
  name,
  value,
  onClick,
  ...props
}: CheckboxProps): React.ReactElement {
  const [uncontrolled, setUncontrolled] = React.useState(defaultChecked);
  const checked = checkedProp ?? uncontrolled;
  return (
    <button
      aria-checked={indeterminate ? "mixed" : checked}
      aria-disabled={disabled || undefined}
      className={cn(
        "ca-checkbox__control group size-4.5 rounded-[5px] hover:border-foreground/30 sm:size-4",
        className
      )}
      data-checked={checked || undefined}
      data-disabled={disabled || undefined}
      data-indeterminate={indeterminate || undefined}
      data-required={required || undefined}
      data-slot="checkbox"
      data-unchecked={!checked || undefined}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || disabled || readOnly) return;
        const next = !checked;
        if (checkedProp === undefined) setUncontrolled(next);
        onCheckedChange?.(next, event);
      }}
      role="checkbox"
      type="button"
      {...props}
    >
      {name ? (
        <input
          checked={checked}
          name={name}
          readOnly
          required={required}
          type="checkbox"
          value={value ?? "on"}
          style={{ display: "none" }}
        />
      ) : null}
      <span
        className="ca-checkbox__indicator"
        data-checked={checked && !indeterminate || undefined}
        data-indeterminate={indeterminate || undefined}
        data-slot="checkbox-indicator"
        data-unchecked={!checked || undefined}
      >
        {indeterminate ? (
          <Minus className="size-3 stroke-[3]" />
        ) : checked ? (
          <Check className="size-3 stroke-[3]" />
        ) : null}
      </span>
    </button>
  );
}
