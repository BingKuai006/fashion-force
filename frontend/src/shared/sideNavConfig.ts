import type { NavItem } from '@/components/layout/SideNav'

export const imageSubNavItems: NavItem[] = [
  { id: 'upscale', label: '图像超分', icon: '📷', path: '/image/upscale' },
  { id: 'clothing', label: '模特换衣', icon: '👕', path: '/image' },
  { id: 'multi', label: '多件换衣', icon: '👔', path: '/image/multi' },
  { id: 'pose', label: '同款换姿势', icon: '🕺', path: '/image/pose' },
  { id: 'color', label: '同款换色', icon: '🎨', path: '/image/color' },
  { id: 'double', label: '双人换衣', icon: '👫' },
  { id: 'set', label: '套图', icon: '📦' },
  { id: 'flat', label: '服装转平铺', icon: '👚' },
  { id: '3d', label: '服装3D', icon: '🎽' },
  { id: 'batch', label: '批量出图', icon: '📋' },

]