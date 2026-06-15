import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface ToolWorkspaceProps {
  nav?: ReactNode
  panel: ReactNode
  result: ReactNode
  panelClassName?: string
  resultClassName?: string
  variant?: "light" | "dark"
}

function ToolWorkspace({ nav, panel, result, panelClassName, resultClassName, variant = "light" }: ToolWorkspaceProps) {
  const isDark = variant === "dark"

  return (
    <div className={cn("h-screen overflow-hidden pt-16 lg:flex", isDark ? "bg-[#16191d] text-white" : "bg-[var(--color-bg-subtle)]")}>
      {nav}
      <main className={cn("flex h-full min-w-0 flex-1 flex-col overflow-hidden lg:flex-row", isDark && "border-t border-white/10")}>
        <section
          className={cn(
            "flex min-h-0 border-b lg:h-full lg:w-[520px] lg:flex-shrink-0 lg:border-b-0 lg:border-r",
            isDark ? "border-white/10 bg-[#1a1d22]" : "border-[var(--color-border)] bg-white",
            panelClassName
          )}
        >
          {panel}
        </section>
        <section className={cn("min-h-0 flex-1 overflow-hidden", isDark ? "bg-[#181b20]" : "", resultClassName)}>{result}</section>
      </main>
    </div>
  )
}

interface ToolPanelProps {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  variant?: "light" | "dark"
}

function ToolPanel({ title, description, children, footer, variant = "light" }: ToolPanelProps) {
  const isDark = variant === "dark"

  return (
    <div className="flex min-h-0 w-full flex-col">
      <header className={cn("border-b px-6 py-5", isDark ? "border-white/10" : "border-[var(--color-border)]")}>
        <h1 className={cn("text-xl font-semibold", isDark ? "text-white" : "text-[var(--color-text)]")}>{title}</h1>
        {description && <p className={cn("mt-1 text-sm", isDark ? "text-white/50" : "text-[var(--color-text-secondary)]")}>{description}</p>}
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">{children}</div>
      {footer && <footer className={cn("border-t px-6 py-5", isDark ? "border-white/10 bg-[#15181d]" : "border-[var(--color-border)]")}>{footer}</footer>}
    </div>
  )
}

interface ResultCanvasProps {
  title: string
  description?: string
  children: ReactNode
  variant?: "light" | "dark"
  actions?: ReactNode
}

function ResultCanvas({ title, description, children, variant = "light", actions }: ResultCanvasProps) {
  const isDark = variant === "dark"

  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5 lg:px-8 lg:py-7">
      <header className="mb-5 flex flex-shrink-0 items-start justify-between gap-4">
        <div>
          <h2 className={cn("text-xl font-semibold", isDark ? "text-white" : "text-[var(--color-text)]")}>{title}</h2>
          {description && <p className={cn("mt-1 text-sm", isDark ? "text-white/50" : "text-[var(--color-text-secondary)]")}>{description}</p>}
        </div>
        {actions}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="max-w-[1120px]">{children}</div>
      </div>
    </div>
  )
}

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description?: string
  variant?: "light" | "dark"
}

function EmptyState({ icon, title, description, variant = "light" }: EmptyStateProps) {
  const isDark = variant === "dark"

  return (
    <div className="flex h-full min-h-[320px] items-center justify-center text-center">
      <div className="max-w-sm">
        <div
          className={cn(
            "mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full text-2xl shadow-sm",
            isDark ? "bg-white/8 text-white ring-1 ring-white/10" : "bg-white text-[var(--color-accent)] ring-1 ring-[var(--color-border)]"
          )}
        >
          {icon}
        </div>
        <p className={cn("text-base font-medium", isDark ? "text-white" : "text-[var(--color-text)]")}>{title}</p>
        {description && <p className={cn("mt-2 text-sm leading-6", isDark ? "text-white/50" : "text-[var(--color-text-secondary)]")}>{description}</p>}
      </div>
    </div>
  )
}

export { EmptyState, ResultCanvas, ToolPanel, ToolWorkspace }
