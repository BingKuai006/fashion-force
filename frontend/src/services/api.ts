import axios from 'axios'

const API_BASE = '/api'

export interface ModelCard {
  id: string
  name: string
  tags: string[]
  imageUrl: string
}

export async function getModels(): Promise<ModelCard[]> {
  const response = await axios.get<{ models: ModelCard[] }>(`${API_BASE}/models`, {
    timeout: 10000,
  })
  return response.data.models
}

// 图片下载（通过后端代理）
export async function downloadImage(url: string, filename?: string) {
  try {
    const params = new URLSearchParams({ url })
    if (filename) params.append('filename', filename)

    const response = await fetch(`${API_BASE}/download?${params.toString()}`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const blob = await response.blob()
    const blobUrl = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = blobUrl
    link.download = (filename ? decodeURIComponent(filename) : `生成结果_${Date.now()}.png`)

    // 直接添加到 DOM 并触发点击
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    // 清理
    URL.revokeObjectURL(blobUrl)
  } catch (error) {
    console.error('[download] 失败:', error)
    window.open(`${API_BASE}/download?${new URLSearchParams({ url })}`, '_blank')
  }
}

// 图片生成 - 换衣
export async function generateImage(params: {
  clothingImage: File
  sceneImage?: File
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
  gender?: string
  age?: string
  clothingType?: string
}) {
  const formData = new FormData()
  formData.append('clothingImage', params.clothingImage)
  if (params.sceneImage) formData.append('sceneImage', params.sceneImage)
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))
  if (params.model) formData.append('model', params.model)
  if (params.gender) formData.append('gender', params.gender)
  if (params.age) formData.append('age', params.age)
  if (params.clothingType) formData.append('clothingType', params.clothingType)

  const response = await axios.post(`${API_BASE}/image/clothe-change`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,
  })
  return response.data
}

// 图片生成 - 多件换衣
export async function generateMultiImage(params: {
  clothingImages: File[]
  sceneImage: File
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
  gender?: string
  age?: string
  clothingType?: string
  outfitStructure?: string
  clothingTypes?: string[]
}) {
  const formData = new FormData()
  params.clothingImages.forEach((file) => {
    formData.append('clothingImages', file)
  })
  formData.append('sceneImage', params.sceneImage)
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))
  if (params.model) formData.append('model', params.model)
  if (params.gender) formData.append('gender', params.gender)
  if (params.age) formData.append('age', params.age)
  if (params.clothingType) formData.append('clothingType', params.clothingType)
  if (params.outfitStructure) formData.append('outfitStructure', params.outfitStructure)
  if (params.clothingTypes && params.clothingTypes.length > 0) {
    formData.append('clothingTypes', JSON.stringify(params.clothingTypes))
  }

  const response = await axios.post(`${API_BASE}/image/multi-clothe-change`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,
  })
  return response.data
}

// 视频生成 - 克隆动作
export async function generateVideo(params: {
  modelImage: File
  motionReference: File
  prompt?: string
  aspectRatio?: string
}) {
  console.log('[api] generateVideo called');
  console.log('[api] modelImage:', params.modelImage.name, params.modelImage.type, params.modelImage.size);
  console.log('[api] motionReference:', params.motionReference.name, params.motionReference.type, params.motionReference.size);

  const formData = new FormData()
  formData.append('modelImage', params.modelImage)
  formData.append('motionReference', params.motionReference)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)

  const response = await axios.post(`${API_BASE}/video/motion-clone`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 3600000,  // 1小时超时（视频生成可能需要很久）
  })
  return response.data
}

// 文本生成 - 卖点
export async function generateText(params: {
  productImage: File
  productInfo: string
  targetAudience?: string
  style?: string
}) {
  const formData = new FormData()
  formData.append('productImage', params.productImage)
  formData.append('productInfo', params.productInfo)
  if (params.targetAudience) formData.append('targetAudience', params.targetAudience)
  if (params.style) formData.append('style', params.style)

  const response = await axios.post(`${API_BASE}/text/selling-points`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  })
  return response.data
}

// 图像超分
export async function upscaleImage(params: {
  baseImage: File
  upscaleFactor?: number
  n?: number
  mode?: 'white_bg' | 'upscale' | 'white_bg_upscale'
  bgModel?: string
  upscaleModel?: string
}) {
  const formData = new FormData()
  formData.append('baseImage', params.baseImage)
  if (params.upscaleFactor) formData.append('upscaleFactor', String(params.upscaleFactor))
  if (params.n) formData.append('n', String(params.n))
  if (params.mode) formData.append('mode', params.mode)
  if (params.bgModel) formData.append('bgModel', params.bgModel)
  if (params.upscaleModel) formData.append('upscaleModel', params.upscaleModel)

  const response = await axios.post(`${API_BASE}/image/upscale`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 360000,
  })
  return response.data
}

// 同款换姿势
export async function changePose(params: {
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
}) {
  const formData = new FormData()
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))
  if (params.model) formData.append('model', params.model)

  const response = await axios.post(`${API_BASE}/image/pose-change`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,
  })
  return response.data
}

// 同款换色
export async function changeColor(params: {
  clothingImage: File
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
}) {
  const formData = new FormData()
  formData.append('clothingImage', params.clothingImage)
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))
  if (params.model) formData.append('model', params.model)

  const response = await axios.post(`${API_BASE}/image/color-change`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,
  })
  return response.data
}

// 照片动起来
export async function animateImage(params: {
  firstFrame: File
  lastFrame?: File
  audio?: File
  prompt?: string
  negativePrompt?: string
  resolution?: string
  duration?: number
  promptExtend?: boolean
  watermark?: boolean
  seed?: number
}) {
  const formData = new FormData()
  formData.append('firstFrame', params.firstFrame)
  if (params.lastFrame) formData.append('lastFrame', params.lastFrame)
  if (params.audio) formData.append('audio', params.audio)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.negativePrompt) formData.append('negativePrompt', params.negativePrompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.duration) formData.append('duration', String(params.duration))
  if (params.promptExtend !== undefined) formData.append('promptExtend', String(params.promptExtend))
  if (params.watermark !== undefined) formData.append('watermark', String(params.watermark))
  if (params.seed) formData.append('seed', String(params.seed))

  const response = await axios.post(`${API_BASE}/video/animate`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 3600000,  // 1小时超时（视频生成可能需要很久）
  })
  return response.data
}

// 换衣动起来 - 换衣（无背景）
export async function clothingMotion(params: {
  clothingImage: File
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
  gender?: string
  clothingType?: string
}) {
  const formData = new FormData()
  formData.append('clothingImage', params.clothingImage)
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))
  if (params.model) formData.append('model', params.model)
  if (params.gender) formData.append('gender', params.gender)
  if (params.clothingType) formData.append('clothingType', params.clothingType)

  const response = await axios.post(`${API_BASE}/image/clothing-motion`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,
  })
  return response.data
}

// 服装转平铺
export async function clothingToFlat(params: {
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
  clothingType?: string
  gender?: string
}) {
  const formData = new FormData()
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))
  if (params.model) formData.append('model', params.model)
  if (params.clothingType) formData.append('clothingType', params.clothingType)
  if (params.gender) formData.append('gender', params.gender)

  const response = await axios.post(`${API_BASE}/image/clothing-to-flat`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600000,
  })
  return response.data
}
