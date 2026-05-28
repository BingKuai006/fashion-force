import { useNavigate } from 'react-router-dom'

export interface NavItem {
  id: string
  label: string
  icon: string
  /** 外部路由页面（如 multi、upscale），不填则走内部状态切换 */
  path?: string
}

interface SideNavProps {
  items: NavItem[]
  activeId: string
  onChange: (id: string) => void
  variant?: 'blue' | 'purple'
}

export default function SideNav({ items, activeId, onChange, variant = 'blue' }: SideNavProps) {
  const navigate = useNavigate()

  const isPurple = variant === 'purple'
  const activeClass = isPurple
    ? 'bg-[#f8f5ff] text-[#863bff] border-r-3 border-[#863bff] font-medium'
    : 'bg-blue-50 text-blue-600 border-r-2 border-blue-500'
  const idleClass = isPurple
    ? 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
    : 'text-gray-600 hover:bg-gray-50'

  return (
    <div className={`w-20 bg-white ${isPurple ? 'border-r border-gray-100' : 'border-r border-gray-200'} flex flex-col ${isPurple ? 'py-5' : 'py-4'} flex-shrink-0`}>
      {items.map((item) => (
        <button
          key={item.id}
          onClick={() => {
            if (item.path) {
              navigate(item.path)
            } else {
              onChange(item.id)
            }
          }}
          className={`flex flex-col items-center ${isPurple ? 'py-4 px-2' : 'py-3 px-2'} text-xs transition-all duration-200 ${
            activeId === item.id ? activeClass : idleClass
          }`}
        >
          {item.icon.startsWith('/') ? (
            <svg className={`${isPurple ? 'text-2xl mb-1.5' : 'text-xl mb-1'} w-6 h-6`} viewBox="0 0 24 24">
              <use href={item.icon} />
            </svg>
          ) : (
            <span className={`${isPurple ? 'text-2xl mb-1.5' : 'text-xl mb-1'}`}>{item.icon}</span>
          )}
          <span className={isPurple ? 'leading-tight' : ''}>{item.label}</span>
        </button>
      ))}
    </div>
  )
}