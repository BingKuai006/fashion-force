import fs from 'fs'
import os from 'os'
import path from 'path'
import { config } from '../config/index.js'
import { getProvider } from '../providers/factory.js'
import { buildClothingSwapPrompt, buildClothingToFlatPrompt, buildPoseChangePrompt, NEGATIVE_PROMPT } from '../features/image/image.prompt.js'
import { ossService } from './ossService.js'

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

export interface GenerateMultiImageParams {
  clothingImages: Express.Multer.File[]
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
  outfitStructure?: string
  clothingTypes?: string[]
}

export interface ImageResult {
  images: string[]
  intermediateImages?: string[]
}

// ========== 图像超分 ==========
export interface UpscaleImageParams {
  baseImage: Express.Multer.File
  upscaleFactor?: number
  n?: number
  /** 模式: white_bg 白底 | upscale 超分 | white_bg_upscale 白底加超分，默认 white_bg_upscale */
  mode?: 'white_bg' | 'upscale' | 'white_bg_upscale'
  /** 背景处理模型（仅 white_bg 模式）: qwen-image-edit-plus | qwen-image-2.0 | qwen-image-2.0-pro，默认 qwen-image-edit-plus */
  bgModel?: string
  /** 超分模型（仅 upscale 模式）: wanx2.1-imageedit，默认 wanx2.1-imageedit */
  upscaleModel?: string
}

async function pollDescriptionEditTask(taskId: string): Promise<string[]> {
  const MAX_TOTAL_TIME = 2 * 60 * 1000
  const INITIAL_INTERVAL = 2000
  const MAX_INTERVAL = 10000
  const BACKOFF_MULTIPLIER = 1.5

  const startTime = Date.now()
  let currentInterval = INITIAL_INTERVAL

  while (true) {
    if (Date.now() - startTime > MAX_TOTAL_TIME) {
      throw new Error(`背景处理任务超时（${MAX_TOTAL_TIME / 1000}s），taskId: ${taskId}`)
    }

    await new Promise(resolve => setTimeout(resolve, currentInterval))

    const imageProvider = getProvider('dashscope')
    const status = await imageProvider.getDescriptionEditTaskStatus!(taskId)
    console.log(`[description_edit] task=${taskId}, status=${status.status}`)

    if (status.status === 'completed') {
      const urls = status.results || (status.result?.url ? [status.result.url] : [])
      return urls
    }

    if (status.status === 'failed') {
      throw new Error(`背景处理任务失败: ${status.error || '未知错误'}`)
    }

    currentInterval = Math.min(currentInterval * BACKOFF_MULTIPLIER, MAX_INTERVAL)
  }
}

async function pollQwenImageEditTask(taskId: string): Promise<string[]> {
  const MAX_TOTAL_TIME = 2 * 60 * 1000
  const INITIAL_INTERVAL = 2000
  const MAX_INTERVAL = 10000
  const BACKOFF_MULTIPLIER = 1.5

  const startTime = Date.now()
  let currentInterval = INITIAL_INTERVAL

  while (true) {
    if (Date.now() - startTime > MAX_TOTAL_TIME) {
      throw new Error(`Qwen图像编辑任务超时（${MAX_TOTAL_TIME / 1000}s），taskId: ${taskId}`)
    }

    await new Promise(resolve => setTimeout(resolve, currentInterval))

    const imageProvider = getProvider('dashscope')
    const status = await imageProvider.getQwenImageEditTaskStatus!(taskId)
    console.log(`[qwen_image_edit] task=${taskId}, status=${status.status}`)

    if (status.status === 'completed') {
      const urls = status.results || (status.result?.url ? [status.result.url] : [])
      return urls
    }

    if (status.status === 'failed') {
      throw new Error(`Qwen图像编辑任务失败: ${status.error || '未知错误'}`)
    }

    currentInterval = Math.min(currentInterval * BACKOFF_MULTIPLIER, MAX_INTERVAL)
  }
}

async function pollUpscaleTask(taskId: string): Promise<ImageResult> {
  const MAX_TOTAL_TIME = 5 * 60 * 1000
  const INITIAL_INTERVAL = 2000
  const MAX_INTERVAL = 10000
  const BACKOFF_MULTIPLIER = 1.5

  const startTime = Date.now()
  let currentInterval = INITIAL_INTERVAL

  while (true) {
    if (Date.now() - startTime > MAX_TOTAL_TIME) {
      throw new Error(`超分任务超时（${MAX_TOTAL_TIME / 1000}s），taskId: ${taskId}`)
    }

    await new Promise(resolve => setTimeout(resolve, currentInterval))

    const imageProvider = getProvider('dashscope')
    const status = await imageProvider.getUpscaleTaskStatus!(taskId)
    console.log(`[upscale] task=${taskId}, status=${status.status}`)

    if (status.status === 'completed') {
      const urls = status.results || (status.result?.url ? [status.result.url] : [])
      return { images: urls }
    }

    if (status.status === 'failed') {
      throw new Error(`超分任务失败: ${status.error || '未知错误'}`)
    }

    currentInterval = Math.min(currentInterval * BACKOFF_MULTIPLIER, MAX_INTERVAL)
  }
}

export async function upscaleImage(params: UpscaleImageParams): Promise<ImageResult> {
  const mode = params.mode || 'white_bg_upscale'
  console.log('=========================================')
  console.log(`📸 开始图像处理，模式: ${mode}`)
  console.log(`📍 放大倍数: ${params.upscaleFactor || 2}x`)
  console.log(`📍 数量: ${params.n || 1}`)
  console.log('=========================================')

  const imageProvider = getProvider('dashscope')

  if (mode === 'upscale') {
    // 模式二：仅图像超分（无背景处理）
    console.log('[模式二] 直接超分...')
    const upscaleTaskResponse = await imageProvider.upscaleImage!({
      model: params.upscaleModel || 'wanx2.1-imageedit',
      baseImage: fileToBase64(params.baseImage),
      upscaleFactor: params.upscaleFactor || 2,
      n: params.n || 1
    })
    console.log(`[模式二] 超分任务已创建，taskId: ${upscaleTaskResponse.taskId}`)

    const result = await pollUpscaleTask(upscaleTaskResponse.taskId)
    console.log(`✅ 超分完成，共 ${result.images.length} 张图片`)
    return { images: result.images }
  }

  // 模式一：图像白底
  const bgModel = params.bgModel || 'qwen-image-edit-plus'
  console.log(`[模式一] 背景处理，模型: ${bgModel}...`)

  // qwen 系列模型用参考图生成接口
  const bgPrompt = '将背景变成纯白，主体保持不变。只输出背景为纯白色的图片，不要改变主体的内容和外观。'
  console.log(`[模式一] 调用 generateImageWithRef，提示词: ${bgPrompt}`)

  const bgResult = await imageProvider.generateImageWithRef!({
    model: bgModel,
    prompt: bgPrompt,
    referenceImage: fileToBase64(params.baseImage),
    negativePrompt: '低分辨率、错误、最差质量、低质量、残缺、多余的手指、比例不良',
    width: 1024,
    height: 1024,
    n: 1
  })

  if (bgResult.length === 0) {
    throw new Error('背景处理失败，未获取到结果')
  }
  const bgImageUrl = bgResult[0]
  console.log(`[模式一 Step 1] 背景处理完成，URL: ${bgImageUrl}`)

  if (mode === 'white_bg') {
    console.log('✅ 白底处理完成')
    return { images: [bgImageUrl] }
  }

  // 模式三：白底 + 超分
  console.log('[模式三 Step 2] 开始超分...')
  const upscaleTaskResponse = await imageProvider.upscaleImage!({
    model: params.upscaleModel || 'wanx2.1-imageedit',
    baseImage: bgImageUrl,
    upscaleFactor: params.upscaleFactor || 2,
    n: params.n || 1
  })
  console.log(`[模式三 Step 2] 超分任务已创建，taskId: ${upscaleTaskResponse.taskId}`)

  const result = await pollUpscaleTask(upscaleTaskResponse.taskId)

  console.log(`✅ 超分完成，共 ${result.images.length} 张图片`)
  return { images: result.images, intermediateImages: [bgImageUrl] }
}

export const imageService = { generateImage, generateMultiImage, upscaleImage, changePose, changeColor, clothingToFlat, clothingMotion }

// ========== 同款换色 ==========
export interface ChangeColorParams {
  clothingImage: Express.Multer.File
  modelImage: Express.Multer.File
  prompt: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
}

export async function changeColor(params: ChangeColorParams): Promise<ImageResult> {
  let effectiveProvider = config.image.provider
  let effectiveModel = params.model || config.image.model

  if (params.model) {
    if (params.model === 'gpt-image-2-all' || params.model === 'gpt-image-2-vip') {
      effectiveProvider = 'apiyi'
      effectiveModel = params.model
    } else if (['qwen-image-2.0', 'qwen-image-2.0-pro', 'qwen-image-edit-plus'].includes(params.model)) {
      effectiveProvider = 'dashscope'
      effectiveModel = params.model
    }
  }

  console.log('=========================================')
  console.log(`🎨 开始同款换色`)
  console.log(`📍 Provider: ${effectiveProvider}`)
  console.log(`📍 Model: ${effectiveModel}`)
  console.log(`📍 尺寸: ${params.resolution}, 比例: ${params.aspectRatio}`)
  console.log(`📍 数量: ${params.count}`)
  console.log('=========================================')

  const imageProvider = getProvider(effectiveProvider)
  const { width, height } = getTargetDimensions(params.resolution || '1024*1024', params.aspectRatio || '3:4')

  const colorPrompt = `Keep the model pose, facial features, background, and clothing style exactly the same as in the reference image. Replace the clothing colors and patterns with the colors and patterns from the clothing reference image. Maintain the same lighting and shadows.`
  const finalPrompt = params.prompt ? `${colorPrompt}\n\nAdditional instructions: ${params.prompt}` : colorPrompt
  console.log(`📝 提示词内容:\n${finalPrompt}`)

  const images = {
    model: fileToBase64(params.modelImage),
    clothing: fileToBase64(params.clothingImage)
  }

  console.log(`🖼️ 传给模型的图片: 模特 (${params.modelImage.originalname}), 衣服实拍 (${params.clothingImage.originalname})`)

  console.log(`🚀 调用 ${effectiveProvider}.generateImage()，模型: ${effectiveModel}...`)
  const genOpts: any = {
    model: effectiveModel,
    prompt: finalPrompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count || 1,
    images,
    imageOrder: ['model', 'clothing']
  }
  if (params.model === 'gpt-image-2-vip') {
    genOpts.size = getVipSizeString(params.resolution || '1024*1024', params.aspectRatio || '3:4')
  }
  const result = await imageProvider.generateImage!(genOpts)

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)
  return { images: result }
}

// ========== 服装转平铺 ==========
export interface ClothingToFlatParams {
  modelImage: Express.Multer.File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
  clothingType?: string
  gender?: string
}

export async function clothingToFlat(params: ClothingToFlatParams): Promise<ImageResult> {
  let effectiveProvider = config.image.provider
  let effectiveModel = params.model || config.image.model

  if (params.model) {
    if (params.model === 'gpt-image-2-all' || params.model === 'gpt-image-2-vip') {
      effectiveProvider = 'apiyi'
      effectiveModel = params.model
    } else if (['qwen-image-2.0', 'qwen-image-2.0-pro', 'qwen-image-edit-plus'].includes(params.model)) {
      effectiveProvider = 'dashscope'
      effectiveModel = params.model
    }
  }

  console.log('=========================================')
  console.log(`👚 开始服装转平铺`)
  console.log(`📍 Provider: ${effectiveProvider}`)
  console.log(`📍 Model: ${effectiveModel}`)
  console.log(`📍 尺寸: ${params.resolution}, 比例: ${params.aspectRatio}`)
  console.log(`📍 服装类型: ${params.clothingType || '未指定'}`)
  console.log(`📍 性别: ${params.gender || '未指定'}`)
  console.log(`📍 数量: ${params.count}`)
  console.log('=========================================')

  const imageProvider = getProvider(effectiveProvider)
  const { width, height } = getTargetDimensions(params.resolution || '1024*1024', params.aspectRatio || '1:1')

  // 构建服装转平铺提示词
  const flatPrompt = buildClothingToFlatPrompt({
    aspectRatio: params.aspectRatio || '1:1',
    resolution: params.resolution || '1024*1024',
    userPrompt: params.prompt,
    clothingType: params.clothingType,
    gender: params.gender
  })
  console.log(`📝 提示词内容:\n${flatPrompt}`)

  const images = {
    model: fileToBase64(params.modelImage)
  }

  console.log(`🖼️ 传给模型的图片: 模特 (${params.modelImage.originalname})`)

  console.log(`🚀 调用 ${effectiveProvider}.generateImage()，模型: ${effectiveModel}...`)
  const genOpts: any = {
    model: effectiveModel,
    prompt: flatPrompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count || 1,
    images,
    imageOrder: ['model']
  }
  if (params.model === 'gpt-image-2-vip') {
    genOpts.size = getVipSizeString(params.resolution || '1024*1024', params.aspectRatio || '1:1')
  }
  const result = await imageProvider.generateImage!(genOpts)

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)
  return { images: result }
}

// ========== 同款换姿势 ==========
export interface ChangePoseParams {
  modelImage: Express.Multer.File
  prompt: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
}

export async function changePose(params: ChangePoseParams): Promise<ImageResult> {
  let effectiveProvider = config.image.provider
  let effectiveModel = config.image.model

  if (params.model) {
    if (params.model === 'gpt-image-2-all' || params.model === 'gpt-image-2-vip') {
      effectiveProvider = 'apiyi'
      effectiveModel = params.model
    } else if (['qwen-image-2.0', 'qwen-image-2.0-pro', 'qwen-image-edit-plus'].includes(params.model)) {
      effectiveProvider = 'dashscope'
      effectiveModel = params.model
    }
  }

  console.log('=========================================')
  console.log(`📸 开始同款换姿势`)
  console.log(`📍 Provider: ${effectiveProvider}`)
  console.log(`📍 Model: ${effectiveModel}`)
  console.log(`📍 尺寸: ${params.resolution}, 比例: ${params.aspectRatio}`)
  console.log(`📍 数量: ${params.count}`)
  console.log('=========================================')

  const imageProvider = getProvider(effectiveProvider)
  const { width, height } = getTargetDimensions(params.resolution || '1024*1024', params.aspectRatio || '3:4')

  // 构建姿势变换提示词
  const posePrompt = buildPoseChangePrompt(params.prompt)
  console.log(`📝 提示词内容:\n${posePrompt}`)

  const images = {
    model: fileToBase64(params.modelImage)
  }

  console.log(`🖼️ 传给模型的图片: 模特 (${params.modelImage.originalname})`)

  console.log(`🚀 调用 ${effectiveProvider}.generateImage()，模型: ${effectiveModel}...`)
  const genOpts: any = {
    model: effectiveModel,
    prompt: posePrompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count || 1,
    images,
    imageOrder: ['model']
  }
  if (params.model === 'gpt-image-2-vip') {
    genOpts.size = getVipSizeString(params.resolution || '1024*1024', params.aspectRatio || '3:4')
  }
  const result = await imageProvider.generateImage!(genOpts)

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)
  return { images: result }
}

// ========== gpt-image-2-vip 30档尺寸映射 ==========
const VIP_SIZE_MAP: Record<string, string> = {
  // 1K Fast（720* / 1024*）
  '1k-1:1': '1280x1280',   '1k-2:3': '848x1280',   '1k-3:2': '1280x848',
  '1k-3:4': '960x1280',   '1k-4:3': '1280x960',   '1k-4:5': '1024x1280',
  '1k-5:4': '1280x1024',  '1k-9:16': '720x1280',  '1k-16:9': '1280x720',  '1k-21:9': '1280x544',
  // 2K Recommended（2048*）
  '2k-1:1': '2048x2048',   '2k-2:3': '1360x2048',   '2k-3:2': '2048x1360',
  '2k-3:4': '1536x2048',  '2k-4:3': '2048x1536',  '2k-4:5': '1632x2048',
  '2k-5:4': '2048x1632',  '2k-9:16': '1152x2048',  '2k-16:9': '2048x1152',  '2k-21:9': '2048x864',
  // 4K Detail（4096*）
  '4k-1:1': '2880x2880',   '4k-2:3': '2336x3520',   '4k-3:2': '3520x2336',
  '4k-3:4': '2480x3312',  '4k-4:3': '3312x2480',  '4k-4:5': '2560x3216',
  '4k-5:4': '3216x2560',  '4k-9:16': '2160x3840',  '4k-16:9': '3840x2160',  '4k-21:9': '3840x1632',
}

function getVipSizeString(resolution: string, aspectRatio: string): string {
  const res = resolution.split('*')[0]
  let tier = '1k'
  if (res === '2048') tier = '2k'
  else if (res === '4096') tier = '4k'
  const key = `${tier}-${aspectRatio}`
  const size = VIP_SIZE_MAP[key] || '2048x2048'
  console.log(`[getVipSizeString] resolution=${resolution}, aspectRatio=${aspectRatio}, tier=${tier}, key=${key}, size=${size}`)
  return size
}

/**
 * 计算目标尺寸：宽度、高度
 */
function getTargetDimensions(resolution: string, aspectRatio: string): { width: number, height: number } {
  let baseSize = 1024
  if (resolution.includes('720')) baseSize = 720
  else if (resolution.includes('2048')) baseSize = 2048
  else if (resolution.includes('4096')) baseSize = 4096

  const aspectMap: Record<string, { width: number, height: number }> = {
    '1:1': { width: baseSize, height: baseSize },
    '4:3': { width: baseSize, height: Math.round(baseSize * 3 / 4) },
    '3:4': { width: Math.round(baseSize * 3 / 4), height: baseSize },
    '16:9': { width: baseSize, height: Math.round(baseSize * 9 / 16) },
    '9:16': { width: Math.round(baseSize * 9 / 16), height: baseSize },
    '21:9': { width: baseSize, height: Math.round(baseSize * 9 / 21) },
    '2:3': { width: Math.round(baseSize * 2 / 3), height: baseSize },
    '3:2': { width: baseSize, height: Math.round(baseSize * 2 / 3) },
    '4:5': { width: Math.round(baseSize * 4 / 5), height: baseSize },
    '5:4': { width: baseSize, height: Math.round(baseSize * 4 / 5) },
    '1:4': { width: Math.round(baseSize * 1 / 4), height: baseSize },
    '4:1': { width: baseSize, height: Math.round(baseSize * 1 / 4) },
    '1:8': { width: Math.round(baseSize * 1 / 8), height: baseSize },
    '8:1': { width: baseSize, height: Math.round(baseSize * 1 / 8) },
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
    if (params.model === 'gpt-image-2-all' || params.model === 'gpt-image-2-vip') {
      effectiveProvider = 'apiyi'
      effectiveModel = params.model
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
  const genOpts: any = {
    model: effectiveModel,
    prompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count,
    images,
    imageOrder: ['model', 'clothing', 'scene']
  }
  if (params.model === 'gpt-image-2-vip') {
    genOpts.size = getVipSizeString(params.resolution, params.aspectRatio)
  }
  const result = await imageProvider.generateImage!(genOpts)

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)

  return { images: result }
}

// ========== 换衣动起来 - 换衣（无背景） ==========
export interface ClothingMotionParams {
  clothingImage: Express.Multer.File
  modelImage: Express.Multer.File
  prompt?: string
  resolution?: string
  aspectRatio?: string
  count?: number
  model?: string
  gender?: string
  clothingType?: string
}

export async function clothingMotion(params: ClothingMotionParams): Promise<ImageResult> {
  let effectiveProvider = config.image.provider
  let effectiveModel = config.image.model

  if (params.model) {
    if (params.model === 'gpt-image-2-all' || params.model === 'gpt-image-2-vip') {
      effectiveProvider = 'apiyi'
      effectiveModel = params.model
    } else if (['qwen-image-2.0', 'qwen-image-2.0-pro', 'qwen-image-edit-plus'].includes(params.model)) {
      effectiveProvider = 'dashscope'
      effectiveModel = params.model
    }
  }

  console.log('=========================================')
  console.log(`👗 开始换衣动起来 - 换衣阶段（无背景）`)
  console.log(`📍 Provider: ${effectiveProvider}`)
  console.log(`📍 Model: ${effectiveModel}`)
  console.log(`📍 尺寸: ${params.resolution}, 比例: ${params.aspectRatio}`)
  console.log(`📍 数量: ${params.count}`)
  console.log('=========================================')

  const imageProvider = getProvider(effectiveProvider)
  const { width, height } = getTargetDimensions(params.resolution || '1024*1024', params.aspectRatio || '3:4')

  // 构建换衣提示词（无背景场景）
  const prompt = buildClothingSwapPrompt({
    userPrompt: params.prompt,
    aspectRatio: params.aspectRatio || '3:4',
    resolution: params.resolution || '1024*1024',
    gender: params.gender,
    clothingType: params.clothingType
  })
  console.log(`📝 提示词内容:\n${prompt}`)

  // 只传 model 和 clothing，不传 scene（sceneImage = modelImage）
  const images = {
    model: fileToBase64(params.modelImage),
    clothing: fileToBase64(params.clothingImage)
  }

  console.log(`🖼️ 传给模型的图片: 模特 (${params.modelImage.originalname}), 衣服实拍 (${params.clothingImage.originalname})`)

  console.log(`🚀 调用 ${effectiveProvider}.generateImage()，模型: ${effectiveModel}...`)
  const genOpts: any = {
    model: effectiveModel,
    prompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count || 1,
    images,
    imageOrder: ['model', 'clothing']
  }
  if (params.model === 'gpt-image-2-vip') {
    genOpts.size = getVipSizeString(params.resolution || '1024*1024', params.aspectRatio || '3:4')
  }
  const result = await imageProvider.generateImage!(genOpts)

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)
  return { images: result }
}

export async function generateMultiImage(params: GenerateMultiImageParams): Promise<ImageResult> {
  let effectiveProvider = config.image.provider
  let effectiveModel = config.image.model

  if (params.model) {
    if (params.model === 'gpt-image-2-all' || params.model === 'gpt-image-2-vip') {
      effectiveProvider = 'apiyi'
      effectiveModel = params.model
    } else if (['qwen-image-2.0', 'qwen-image-2.0-pro', 'qwen-image-edit-plus'].includes(params.model)) {
      effectiveProvider = 'dashscope'
      effectiveModel = params.model
    }
  }

  // 根据 outfitStructure 推导服装类型（备用）
  const outfitStructureMap: Record<string, string[]> = {
    '上装和下装': ['上装', '下装'],
    '内搭和外套': ['内搭', '外套'],
    '3件搭配': ['内搭（上装）', '外套（上装）', '下装']
  }
  const inferredClothingTypes = params.outfitStructure
    ? (outfitStructureMap[params.outfitStructure] || [])
    : []

  // 优先使用传入的 clothingTypes，否则使用推导值
  const clothingTypes = params.clothingTypes && params.clothingTypes.length > 0
    ? params.clothingTypes
    : inferredClothingTypes

  console.log('=========================================')
  console.log(`📸 开始生成多件换衣图片`)
  console.log(`📍 Provider: ${effectiveProvider}`)
  console.log(`📍 Model: ${effectiveModel}`)
  console.log(`📍 尺寸: ${params.resolution}, 比例: ${params.aspectRatio}`)
  console.log(`📍 数量: ${params.count}`)
  console.log(`📍 服装数量: ${params.clothingImages.length}`)
  console.log(`📍 搭配结构: ${params.outfitStructure || '未指定'}`)
  console.log(`📍 服装类型: ${clothingTypes.join(', ')}`)
  console.log('=========================================')

  const imageProvider = getProvider(effectiveProvider)
  const { width, height } = getTargetDimensions(params.resolution, params.aspectRatio)

  // 构建搭配描述（用于提示词）
  const outfitDescription = clothingTypes.length > 0
    ? `请将 ${clothingTypes.join('和')} 穿戴在模特身上，保持搭配协调。`
    : ''

  const prompt = buildClothingSwapPrompt({
    userPrompt: `${outfitDescription} ${params.prompt || ''}`.trim(),
    aspectRatio: params.aspectRatio,
    resolution: params.resolution,
    gender: params.gender,
    age: params.age,
    clothingType: params.clothingType
  })
  console.log(`📝 提示词内容:\n${prompt}`)

  const clothingBases = params.clothingImages.map(f => fileToBase64(f))
  const images: Record<string, string> = {
    scene: fileToBase64(params.sceneImage),
    model: fileToBase64(params.modelImage)
  }
  const imageOrder = ['model']

  params.clothingImages.forEach((_, index) => {
    images[`clothing${index}`] = clothingBases[index]
    imageOrder.push(`clothing${index}`)
  })
  imageOrder.push('scene')

  console.log(`🖼️ 传给模型的图片顺序: ${imageOrder.join(' → ')}`)
  console.log(`   1. 模特 (${params.modelImage.originalname})`)
  params.clothingImages.forEach((f, i) => {
    const clothingType = clothingTypes[i] || `服装${i + 1}`
    console.log(`   ${i + 2}. ${clothingType} (${f.originalname})`)
  })
  console.log(`   ${params.clothingImages.length + 2}. 场景 (${params.sceneImage.originalname})`)

  console.log(`🚀 调用 ${effectiveProvider}.generateImage()，模型: ${effectiveModel}...`)
  const genOpts: any = {
    model: effectiveModel,
    prompt,
    negativePrompt: config.image.enableNegativePrompt ? NEGATIVE_PROMPT : undefined,
    width,
    height,
    count: params.count,
    images,
    imageOrder
  }
  if (params.model === 'gpt-image-2-vip') {
    genOpts.size = getVipSizeString(params.resolution, params.aspectRatio)
  }
  const result = await imageProvider.generateImage!(genOpts)

  console.log(`✅ 生成成功，共 ${result.length} 张图片`)

  return { images: result }
}
