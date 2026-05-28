import type { NavItem } from '@/components/layout/SideNav'

export const imageSubNavItems: NavItem[] = [
  { id: 'upscale', label: '图像白底超分', icon: '/nav-icons.svg#nav-upscale' },
  { id: 'clothing', label: '模特换衣', icon: '/nav-icons.svg#nav-clothing' },
  { id: 'multi', label: '多件换衣', icon: '/nav-icons.svg#nav-multi' },
  { id: 'pose', label: '同款换姿势', icon: '/nav-icons.svg#nav-pose' },
  { id: 'color', label: '同款换色', icon: '/nav-icons.svg#nav-color' },
  { id: 'flat', label: '服装转平铺', icon: '/nav-icons.svg#nav-flat' },
  { id: 'batch', label: '批量出图', icon: '/nav-icons.svg#nav-batch' },
]