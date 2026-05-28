import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const selectVariants = cva(
  "flex h-10 w-full items-center justify-between whitespace-nowrap rounded border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm transition-all duration-200 placeholder:text-gray-400 focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-200 disabled:cursor-not-allowed disabled:opacity-50",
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