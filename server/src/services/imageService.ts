import fs from 'fs'
import { config } from '../config/index.js'
import { getProvider } from '../providers/factory.js'
import { buildClothingSwapPrompt, NEGATIVE_PROMPT } from '../features/image/image.prompt.js'

// ========== 类型定义（保持原接口不变，向后兼容） ==========
export interface GenerateImageParams {
  clothingImage: Express.Multer.File
  sceneImage: Express.Multer.File
  modelImage: Express.Multer.File
  prompt: string
  resolution: string
  aspectRatio: string
  count: number
  model?: string
  gender?: string
  age?: string
  clothingType?: string
}

export interface ImageResult {
  images: string[]
}

// ========== 工具函数 ==========

/**
 * 计算目标尺寸：宽度、高度
 */
function getTargetDimensions(resolution: string, aspectRatio: string): { width: number, height: number } {
  let baseSize = 1024
  if (resolution.includes('720')) baseSize = 720

  const aspectMap: Record<string, { width: number, height: number }> = {
    '1:1': { width: baseSize, height: baseSize },
    '4:3': { width: baseSize, height: Math.round(baseSize * 3 / 4) },
    '3:4': { width: Math.round(baseSize * 3 / 4), height: baseSize },
    '16:9': { width: baseSize, height: Math.round(baseSize * 9 / 16) },
    '9:16': { width: Math.round(baseSize * 9 / 16), height: baseSize },
  }

  return aspectMap[aspectRatio] || { width: baseSize, height: baseSize }
}

/**
 * 读取文件并转 base64 data URL
 */
function fileToBase64(file: Express.Multer.File): string {
  if (file.buffer && file.buffer.length > 0) {
    return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`
  }
  const fileBuffer = fs.readFileSync(file.path)
  return `data:${file.mimetype};base64,${fileBuffer.toString('base64')}`
}

// ========== 主函数 ==========

export async function generateImage(params: GenerateImageParams): Promise<ImageResult> {
  // 1. 根据选择的模型决定 provider 和实际 model
  let effectiveProvider = config.image.provider
  let effectiveModel = config.image.model

  if (params.model) {
    if (params.model === 'gpt-image-2-all') {
      effectiveProvider = 'apiyi'
      effectiveModel = 'gpt-image-2-all'
    } else if (['qwen-image-2.0', 'qwen-image-2.0-pro', 'qwen-image-edit-plus'].includes(params.model)) {
      effectiveProvider = 'dashscope'
      effectiveModel = params.model
    }
  }

  console.log('=========================================')
  console.log(`📸 开始生成图片`)
  console.log(`📍 Provider: ${effectiveProvider}`)
  console.log(`📍 Model: ${effectiveModel}`)
  console.log(`📍 尺寸: ${params.resolution}, 比例: ${params.aspectRatio}`)
  console.log(`📍 数量: ${params.count}`)
  console.log('=========================================')

  // 2. 获取 Provider 实例
  const imageProvider = getProvider(effectiveProvider)

  // 3. 计算目标尺寸
  const { width, height } = getTargetDimensions(params.resolution, params.aspectRatio)

  // 4. 构建提示词
  const prompt = buildClothingSwapPrompt({
    userPrompt: params.prompt,
    aspectRatio: params.aspectRatio,
    resolution: params.resolution,
    gender: params.gender,
    age: params.age,
    clothingType: params.clothingType
  })
  console.log(`📝 提示词内容:\n${prompt}`)

  // 5. 图片转 base64
  const images = {
    clothing: fileToBase64(params.clothingImage),
    scene: fileToBase64(params.sceneImage),
    model: fileToBase64(params.modelImage)
  }

  // 打印传给模型的图片顺序
  const imageOrder = ['model', 'clothing', 'scene']
  console.log(`🖼️ 传给模型的图片顺序: ${imageOrder.join(' → ')}`)
  console.log(`   1. 模特 (${params.modelImage.originalname})`)
  console.log(`   2. 衣服 (${params.clothingImage.originalname})`)
  console.log(`   3. 场景 (${params.sceneImage.originalname})`)

  // 6. 调用 Provider 生成图片（顺序：模特、衣服、场景）
  console.log(`🚀 调用 ${effectiveProvider}.generateImage()，模型: ${effectiveModel}...`)
  const result = await imageProvider.generateImage!({
    model: effectiveModel,
    prompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count,
    images,
    imageOrder: ['model', 'clothing', 'scene']
  })

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)

  return { images: result }
}

export const imageService = { generateImage }
