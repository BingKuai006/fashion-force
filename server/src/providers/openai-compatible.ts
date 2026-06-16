import axios from 'axios'
import { ProviderConfig } from '../config/providers.js'
import { AIProvider, GenerateImageOptions } from './types.js'

interface ImageResponseItem {
  url?: string
  b64_json?: string
}

interface ImageResponse {
  data?: ImageResponseItem[]
}

type JsonBody = Record<string, string | number | undefined>

/**
 * OpenAI 协议兼容 Provider。
 * APIYI 的 gpt-image-2 系列在文生图和图片编辑上使用不同 endpoint 和参数。
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string
  private config: ProviderConfig
  private currentKeyIndex = 0

  constructor(config: ProviderConfig) {
    this.name = config.name
    this.config = config
    console.log(`✅ [${this.name}] Provider 初始化完成，已加载 ${config.apiKeys.length} 个 API Key`)
  }

  async generateImage(options: GenerateImageOptions): Promise<string[]> {
    const maxAttempts = this.config.apiKeys.length
    let lastError: unknown

    for (let i = 0; i < maxAttempts; i++) {
      const keyIndex = (this.currentKeyIndex + i) % maxAttempts
      const apiKey = this.config.apiKeys[keyIndex]

      try {
        return await this.tryGenerateImage(options, apiKey)
      } catch (error: unknown) {
        lastError = error

        if (this.shouldRotateKey(error)) {
          console.warn(`🔄 [${this.name}] Key ${keyIndex + 1} 失败，尝试下一个 Key...`)
          continue
        }

        throw error
      }
    }

    console.error(`❌ [${this.name}] 所有 API Key 都失败了`)
    throw lastError
  }

  private async tryGenerateImage(options: GenerateImageOptions, apiKey: string): Promise<string[]> {
    const images = this.collectImages(options)

    console.log(`[${this.name}] 请求详情:`)
    console.log(`  - Model: ${options.model}`)
    console.log(`  - Size: ${options.size || `${options.width}x${options.height}`}`)
    console.log(`  - Count: ${options.count}`)
    console.log(`  - Prompt长度: ${options.prompt.length} 字符`)
    console.log(`  - 图片数量: ${images.length}`)

    if (this.isApiyiGptImageModel(options.model)) {
      return this.generateApiyiGptImage(options, apiKey, images)
    }

    return this.generateOpenAICompatibleImage(options, apiKey, images)
  }

  private async generateApiyiGptImage(
    options: GenerateImageOptions,
    apiKey: string,
    images: string[]
  ): Promise<string[]> {
    const count = Math.max(1, options.count || 1)
    const results: string[] = []

    for (let i = 0; i < count; i++) {
      console.log(`[${this.name}] APIYI gpt-image-2 第 ${i + 1}/${count} 次生成开始`)
      const batch = images.length > 0
        ? await this.postApiyiImageEdit(options, apiKey, images)
        : await this.postApiyiTextToImage(options, apiKey)
      results.push(...batch)
      console.log(`[${this.name}] APIYI gpt-image-2 第 ${i + 1}/${count} 次返回 ${batch.length} 张，累计 ${results.length} 张`)
    }

    const slicedResults = results.slice(0, count)
    console.log(`[${this.name}] APIYI gpt-image-2 最终返回 ${slicedResults.length}/${count} 张`)
    return slicedResults
  }

  private async postApiyiTextToImage(options: GenerateImageOptions, apiKey: string): Promise<string[]> {
    const fullUrl = `${this.config.baseUrl}/images/generations`
    const body: JsonBody = {
      model: options.model,
      prompt: options.prompt,
      response_format: 'url',
    }

    if (this.isVipModel(options.model) && options.size) {
      body.size = options.size
    }

    console.log(`[${this.name}] 发送文生图请求到: ${fullUrl}`)
    return this.postJsonImageRequest(fullUrl, body, apiKey)
  }

  private async postApiyiImageEdit(
    options: GenerateImageOptions,
    apiKey: string,
    images: string[]
  ): Promise<string[]> {
    const fullUrl = `${this.config.baseUrl}/images/edits`
    const formData = new FormData()
    formData.append('model', options.model)
    formData.append('prompt', options.prompt)
    formData.append('response_format', 'url')

    if (this.isVipModel(options.model) && options.size) {
      formData.append('size', options.size)
    }

    images.forEach((image, index) => {
      const file = this.dataUrlToBlob(image, index)
      formData.append('image', file.blob, file.filename)
    })

    console.log(`[${this.name}] 发送图片编辑请求到: ${fullUrl}`)
    return this.postMultipartImageRequest(fullUrl, formData, apiKey)
  }

  private async generateOpenAICompatibleImage(
    options: GenerateImageOptions,
    apiKey: string,
    images: string[]
  ): Promise<string[]> {
    const body: Record<string, unknown> = {
      model: options.model,
      prompt: options.prompt,
      size: options.size || `${options.width}x${options.height}`,
      quality: 'high',
      n: options.count,
      response_format: 'url',
    }

    if (images.length > 0) {
      body.images = images
    }

    if (options.negativePrompt) {
      body.negative_prompt = options.negativePrompt
    }

    const fullUrl = `${this.config.baseUrl}/images/generations`
    console.log(`[${this.name}] 发送 OpenAI-compatible 请求到: ${fullUrl}`)
    return this.postJsonImageRequest(fullUrl, body, apiKey)
  }

  private async postJsonImageRequest(
    fullUrl: string,
    body: Record<string, unknown>,
    apiKey: string
  ): Promise<string[]> {
    try {
      const response = await axios.post(fullUrl, body, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...this.config.extraHeaders,
        },
        timeout: this.config.timeout || 600000,
      })

      return this.extractImages(response.data)
    } catch (error: unknown) {
      this.logRequestError(error, fullUrl, body)
      throw error
    }
  }

  private async postMultipartImageRequest(
    fullUrl: string,
    formData: FormData,
    apiKey: string
  ): Promise<string[]> {
    try {
      const response = await axios.post(fullUrl, formData, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...this.config.extraHeaders,
        },
        timeout: this.config.timeout || 600000,
      })

      return this.extractImages(response.data)
    } catch (error: unknown) {
      this.logRequestError(error, fullUrl, '[multipart/form-data]')
      throw error
    }
  }

  private collectImages(options: GenerateImageOptions): string[] {
    const imageOrder = options.imageOrder || ['model', 'clothing', 'scene']
    const images: string[] = []

    for (const key of imageOrder) {
      const imageData = options.images?.[key]
      if (imageData) {
        images.push(imageData)
      }
    }

    return images
  }

  private dataUrlToBlob(dataUrl: string, index: number): { blob: Blob; filename: string } {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/)

    if (!match) {
      return {
        blob: new Blob([dataUrl], { type: 'text/plain' }),
        filename: `image-${index + 1}.txt`,
      }
    }

    const mimeType = match[1]
    const base64 = match[2]
    const extension = this.extensionFromMime(mimeType)
    const buffer = Buffer.from(base64, 'base64')

    return {
      blob: new Blob([buffer], { type: mimeType }),
      filename: `image-${index + 1}.${extension}`,
    }
  }

  private extensionFromMime(mimeType: string): string {
    if (mimeType === 'image/jpeg') return 'jpg'
    if (mimeType === 'image/webp') return 'webp'
    if (mimeType === 'image/gif') return 'gif'
    return 'png'
  }

  private extractImages(responseData: unknown): string[] {
    const data = (responseData as ImageResponse)?.data || []
    console.log(`[${this.name}] 提取到 ${data.length} 张图片`)
    return data.map((item) => item.url || item.b64_json).filter((value): value is string => Boolean(value))
  }

  private isApiyiGptImageModel(model: string): boolean {
    return model === 'gpt-image-2-all' || model === 'gpt-image-2-vip'
  }

  private isVipModel(model: string): boolean {
    return model === 'gpt-image-2-vip'
  }

  private shouldRotateKey(error: unknown): boolean {
    const status = (error as { response?: { status?: number } })?.response?.status
    return status === 401 || status === 402 || status === 429
  }

  private logRequestError(error: unknown, fullUrl: string, body: unknown) {
    const typedError = error as { message?: string; code?: string }
    console.error(`[${this.name}] 请求失败!`)
    console.error(`[${this.name}] 错误信息:`, typedError.message)
    console.error(`[${this.name}] 错误码:`, typedError.code)
    console.error(`[${this.name}] 完整URL: ${fullUrl}`)
    console.error(`[${this.name}] 请求体:`, typeof body === 'string' ? body : JSON.stringify(body).substring(0, 300))
  }
}
