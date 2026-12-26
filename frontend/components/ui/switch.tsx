"use client";
import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export const Switch = React.forwardRef<React.ElementRef<typeof SwitchPrimitive.Root>, React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>>(
  ({ className, ...props }, ref) => (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn("inline-flex h-5 w-9 shrink-0 items-center border border-ink-600 bg-ink-800 transition-colors data-[state=checked]:border-signal data-[state=checked]:bg-signal/20", className)}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block h-3 w-3 translate-x-1 bg-steel-400 transition-transform data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-signal" />
    </SwitchPrimitive.Root>
  ),
);
Switch.displayName = "Switch";
