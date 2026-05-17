import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const selectVariants = cva(
  "flex h-9 w-full items-center justify-between whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & VariantProps<typeof selectVariants>) {
  return (
    <select
      className={cn(selectVariants({ variant: props.variant }), className)}
      {...props}
    />
  )
}

export { Select, selectVariants }