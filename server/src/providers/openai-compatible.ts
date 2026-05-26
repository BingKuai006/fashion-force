import axios from 'axios'
import { ProviderConfig } from '../config/providers.js'
import { AIProvider, GenerateImageOptions } from './types.js'

/**
 * OpenAI 协议兼容 Provider
 * 适用于：APYI 中转、OpenAI 官方、其他 OpenAI 兼容的中转
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string
  private config: ProviderConfig
  private currentKeyIndex: number = 0

  constructor(config: ProviderConfig) {
    this.name = config.name
    this.config = config
    console.log(`✅ [${this.name}] Provider 初始化完成，已加载 ${config.apiKeys.length} 个 API Key`)
  }

  // ========== 图片生成（OpenAI 协议） ==========
  async generateImage(options: GenerateImageOptions): Promise<string[]> {
    const maxAttempts = this.config.apiKeys.length
    let lastError: any

    for (let i = 0; i < maxAttempts; i++) {
      const keyIndex = (this.currentKeyIndex + i) % maxAttempts
      const apiKey = this.config.apiKeys[keyIndex]

      try {
        return await this.tryGenerateImage(options, apiKey)
      } catch (error: any) {
        lastError = error

        // 配额用完 / Key 无效 / 限流 → 切下一个 Key 重试
        if (this.shouldRotateKey(error)) {
          console.warn(`🔄 [${this.name}] Key ${keyIndex + 1} 失败 (${error.response?.status || error.code})，尝试下一个 Key...`)
          continue
        }

        // 其他错误直接抛出
        throw error
      }
    }

    console.error(`❌ [${this.name}] 所有 API Key 都失败了`)
    throw lastError
  }

  private async tryGenerateImage(options: GenerateImageOptions, apiKey: string): Promise<string[]> {
    console.log(`[${this.name}] 请求详情:`)
    console.log(`  - Model: ${options.model}`)
    console.log(`  - Size: ${options.size || `${options.width}x${options.height}`}`)
    console.log(`  - Count: ${options.count}`)
    console.log(`  - Prompt长度: ${options.prompt.length} 字符`)
    console.log(`  - 图片数量: ${Object.values(options.images || {}).filter(Boolean).length}`)
    if (options.negativePrompt) {
      console.log(`  - 负面提示词: ${options.negativePrompt.substring(0, 50)}...`)
    }

    // 1. 根据 imageOrder 确定图片发送顺序，默认 ['model', 'clothing', 'scene']
    const imageOrder = options.imageOrder || ['model', 'clothing', 'scene']
    const images: string[] = []
    for (const key of imageOrder) {
      const imageData = options.images?.[key as keyof typeof options.images]
      if (imageData) {
        images.push(imageData)
      }
    }

    // 2. 构建请求体（参考 APIYI 示例）
    const body: any = {
      model: options.model,
      prompt: options.prompt,
      size: options.size || `${options.width}x${options.height}`,
      quality: 'high',
      n: options.count,
      response_format: 'url'
    }
    console.log(`[${this.name}] body.size 实际值: ${body.size}`)

    // 3. 如果有图片，添加到请求中
    if (images.length > 0) {
      body.images = images
    }

    // 4. 负面提示词（如果支持）
    if (options.negativePrompt) {
      body.negative_prompt = options.negativePrompt
    }

    console.log(`[${this.name}] 发送请求到: ${this.config.baseUrl}/images/generations`)

    // 5. 发送请求到 /v1/images/generations
    const fullUrl = `${this.config.baseUrl}/images/generations`
    console.log(`[${this.name}] 完整请求URL: ${fullUrl}`)

    try {
      const response = await axios.post(fullUrl, body, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...this.config.extraHeaders
        },
        timeout: this.config.timeout || 600000
      })

      console.log(`[${this.name}] 响应状态: ${response.status}`)
      console.log(`[${this.name}] 响应数据:`, JSON.stringify(response.data).substring(0, 200))

      // 6. 提取图片 URL
      // 响应格式: { data: [{ url: '...' }] } 或 { data: [{ b64_json: '...' }] }
      const data = response.data?.data || []
      console.log(`[${this.name}] 提取到 ${data.length} 张图片`)

      return data.map((item: any) => item.url || item.b64_json).filter(Boolean)
    } catch (error: any) {
      console.error(`[${this.name}] 请求失败!`)
      console.error(`[${this.name}] 错误信息:`, error.message)
      console.error(`[${this.name}] 错误码:`, error.code)
      console.error(`[${this.name}] 完整URL: ${fullUrl}`)
      console.error(`[${this.name}] 请求体:`, JSON.stringify(body).substring(0, 300))
      throw error
    }
  }

  // ========== 工具方法 ==========
  private shouldRotateKey(error: any): boolean {
    const status = error.response?.status
    // 401: Key 无效
    // 402: 配额用完
    // 429: 限流
    return status === 401 || status === 402 || status === 429
  }
}
