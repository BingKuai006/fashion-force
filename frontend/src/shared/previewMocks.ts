export type PreviewMode = "empty" | "loading" | "results" | "many" | "error" | "video-loading" | "video-results" | null

export function getPreviewMode(searchParams: URLSearchParams): PreviewMode {
  const value = searchParams.get("preview")
  if (value === "empty" || value === "loading" || value === "results" || value === "many" || value === "error" || value === "video-loading" || value === "video-results") {
    return value
  }
  return null
}

export const mockImageResults = [
  "/images/carousel/服装电商模特4K图片生成1.png",
  "/images/carousel/服装电商模特4K图片生成2.png",
  "/images/carousel/服装电商模特4K图片生成3.png",
  "/images/carousel/服装电商模特4K图片生成4.png",
]

export const mockManyImageResults = [...mockImageResults, "/images/carousel/服装电商模特4K图片生成5.png", ...mockImageResults]

export const mockImageInfo = {
  width: 1024,
  height: 1365,
  size: 820 * 1024,
  type: "image/png",
}

export const mockSellingPoints = [
  "利落短款版型优化身材比例，适合通勤、约会和轻正式场景。",
  "细腻纹理面料提升视觉质感，搭配裤装或半裙都能保持干净轮廓。",
  "低饱和配色更容易融入日常衣橱，减少搭配成本。",
  "镜头表现稳定，适合商品详情页、信息流广告和社媒种草内容。",
]

export const mockManySellingPoints = [
  ...mockSellingPoints,
  "肩线与腰身处理更显精神，适合突出上身精致感。",
  "细节图可强调扣位、织纹和边缘工艺，增强用户购买信心。",
  "建议搭配同色系下装，形成套装感并提升客单价。",
  "可拆分为主图文案、详情页卖点和短视频口播脚本使用。",
]
