import axios from 'axios'

const API_BASE = '/api'

// 图片生成 - 换衣
export async function generateImage(params: {
  clothingImage: File
  sceneImage: File
  modelImage: File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
}) {
  const formData = new FormData()
  formData.append('clothingImage', params.clothingImage)
  formData.append('sceneImage', params.sceneImage)
  formData.append('modelImage', params.modelImage)
  if (params.prompt) formData.append('prompt', params.prompt)
  if (params.resolution) formData.append('resolution', params.resolution)
  if (params.aspectRatio) formData.append('aspectRatio', params.aspectRatio)
  if (params.count) formData.append('count', String(params.count))

  const response = await axios.post(`${API_BASE}/image/clothe-change`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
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
    timeout: 300000,  // 5分钟超时（视频生成可能需要更久）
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