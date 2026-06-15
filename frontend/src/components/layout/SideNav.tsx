import { useNavigate } from "react-router-dom"

export interface NavItem {
  id: string
  label: string
  icon: string
  /** 外部路由页面，不填则走内部状态切换 */
  path?: string
}

interface SideNavProps {
  items: NavItem[]
  activeId: string
  onChange: (id: string) => void
  variant?: "blue" | "purple" | "dark"
}

export default function SideNav({ items, activeId, onChange, variant = "blue" }: SideNavProps) {
  const navigate = useNavigate()

  const isPurple = variant === "purple"
  const isDark = variant === "dark"
  const activeClass = isDark
    ? "bg-white/8 text-white border-l-2 border-[var(--color-accent)] font-medium"
    : isPurple
    ? "bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border-r-3 border-[var(--color-accent)] font-medium"
    : "bg-blue-50 text-blue-600 border-r-2 border-blue-500"
  const idleClass = isDark
    ? "text-white/50 hover:bg-white/6 hover:text-white"
    : isPurple
    ? "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text)]"
    : "text-gray-600 hover:bg-gray-50"
  const rootClass = isDark
    ? "w-32 border-r border-white/10 bg-[#15181d] py-4"
    : isPurple
    ? "w-20 border-r border-[var(--color-border)] bg-white py-5"
    : "w-20 border-r border-gray-200 bg-white py-4"

  return (
    <div className={`${rootClass} flex flex-shrink-0 flex-col`}>
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => {
            onChange(item.id)
            if (item.path) {
              navigate(item.path)
            }
          }}
          className={`flex flex-col items-center ${isDark ? "mx-2 mb-2 rounded-md px-2 py-3" : isPurple ? "px-2 py-4" : "px-2 py-3"} text-xs transition-all duration-200 ${
            activeId === item.id ? activeClass : idleClass
          }`}
        >
          {item.icon.startsWith("/") ? (
            <svg className={`${isDark || isPurple ? "mb-1.5 text-2xl" : "mb-1 text-xl"} h-6 w-6`} viewBox="0 0 24 24">
              <use href={item.icon} />
            </svg>
          ) : (
            <span className={isDark || isPurple ? "mb-1.5 text-2xl" : "mb-1 text-xl"}>{item.icon}</span>
          )}
          <span className={isDark || isPurple ? "leading-tight" : ""}>{item.label}</span>
        </button>
      ))}
    </div>
  )
}
