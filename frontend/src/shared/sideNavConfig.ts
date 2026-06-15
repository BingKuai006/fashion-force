import type { NavItem } from "@/components/layout/SideNav"

export const imageSubNavItems: NavItem[] = [
  { id: "clothing", label: "商品图生成", icon: "/nav-icons.svg#nav-clothing", path: "/image?tab=clothing" },
  { id: "color", label: "同款换色", icon: "/nav-icons.svg#nav-color", path: "/image?tab=color" },
  { id: "flat", label: "服装转平铺", icon: "/nav-icons.svg#nav-flat", path: "/image?tab=flat" },
  { id: "upscale", label: "白底超分", icon: "/nav-icons.svg#nav-upscale", path: "/image?tab=upscale" },
  { id: "multi", label: "多件换衣", icon: "/nav-icons.svg#nav-multi", path: "/image?tab=multi" },
  { id: "pose", label: "同款换姿势", icon: "/nav-icons.svg#nav-pose", path: "/image?tab=pose" },
  { id: "batch", label: "批量出图", icon: "/nav-icons.svg#nav-batch", path: "/image?tab=batch" },
]
