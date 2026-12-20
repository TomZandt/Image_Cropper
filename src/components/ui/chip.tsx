import * as React from "react";
import { cn } from "@/lib/utils";

interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** A chip that is on: lime text and a 2px lime line at its foot, never a fill. */
  on?: boolean;
}

/** A small toggle. Hover is a lighter grey, never the accent, so it never reads as "on". */
export const Chip = React.forwardRef<HTMLButtonElement, ChipProps>(({ on, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-pressed={on}
    className={cn(
      "h-6 px-2.5 text-xs border-b-2 transition-colors disabled:opacity-40 disabled:pointer-events-none",
      on
        ? "bg-[#262626] text-lime border-lime"
        : "bg-raised text-paper/80 border-transparent hover:bg-[#2c2c2c] hover:text-white",
      className,
    )}
    {...props}
  />
));
Chip.displayName = "Chip";
