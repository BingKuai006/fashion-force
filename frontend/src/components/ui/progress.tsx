import * as React from "react"
import { cn } from "@/lib/utils"

function Progress({ className, value, ...props }: React.HTMLAttributes<HTMLDivElement> & { value?: number }) {
  return (
    <div
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-[var(--color-accent-subtle)]", className)}
      {...props}
    >
      <div
        className="h-full bg-[var(--color-accent)] transition-all"
        style={{ width: `${value || 0}%` }}
      />
    </div>
  )
}

export { Progress }
