import axios from 'axios'
import fs from 'fs'
import path from 'path'
import { ProviderConfig } from '../config/providers.js'
import { AIProvider, GenerateImageOptions, GenerateVideoOptions, TaskStatusResponse, UpscaleImageOptions } from './types.js'

/**
 * 阿里云 DashScope Provider
 * 同时兼容 APYI 等中转 API（协议一致）
 */
export class DashScopeProvider implements AIProvider {
  readonly name: string
  private config: ProviderConfig
  private currentKeyIndex: number = 0

  constructor(config: ProviderConfig) {
    this.name = config.name
    this.config = config
    console.log(`✅ [${this.name}] Provider 初始化完成，已加载 ${config.apiKeys.length} 个 API Key`)
  }

  // ========== 图片生成 ==========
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
    const content: any[] = []

    // 默认顺序：model, clothing, scene（可根据需求调整）
    const imageOrder = options.imageOrder || ['model', 'clothing', 'scene']

    for (const key of imageOrder) {
      const imageData = options.images?.[key as keyof typeof options.images]
      if (imageData) {
        content.push({ image: imageData })
      }
    }
    content.push({ text: options.prompt })

    const body: any = {
      model: options.model,
      input: { messages: [{ role: 'user', content }] },
      parameters: {
        n: options.count,
        size: `${options.width}*${options.height}`,
        watermark: false
      }
    }

    // 负面提示词（仅部分模型支持）
    if (options.negativePrompt) {
      body.parameters.negative_prompt = options.negativePrompt
    }

    console.log(`[${this.name}] 实际请求体:`, JSON.stringify(body, null, 2).substring(0, 500))
    console.log(`[${this.name}] 实际发送的API Key: ${apiKey}`)

    try {
      const response = await axios.post(
        `${this.config.baseUrl}/api/v1/services/aigc/multimodal-generation/generation`,
        body,
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            ...this.config.extraHeaders
          },
          timeout: this.config.timeout || 60000
        }
      )

      return response.data?.output?.choices?.[0]?.message?.content
        ?.filter((c: any) => c.image)
        ?.map((c: any) => c.image) || []
    } catch (error: any) {
      console.error(`[${this.name}] 请求失败!`)
      console.error(`[${this.name}] 错误信息:`, error.message)
      console.error(`[${this.name}] 状态码:`, error.response?.status)
      console.error(`[${this.name}] 响应数据:`, JSON.stringify(error.response?.data || {}).substring(0, 300))
      throw error
    }
  }

  // ========== OSS 上传（视频生成前置步骤） ==========
  async uploadFileForVideo(filePath: string, modelName: string): Promise<string> {
    const apiKey = this.config.apiKeys[this.currentKeyIndex]
    console.log(`[${this.name}] 上传文件到 OSS: ${filePath}`)

    // Step 1: 获取上传凭证
    const policyResponse = await axios.get(
      `${this.config.baseUrl}/api/v1/uploads`,
      {
        headers: { 'Authorization': `Bearer ${apiKey}` },
        params: { action: 'getPolicy', model: modelName },
        timeout: 10000
      }
    )

    const policy = policyResponse.data.data

    // Step 2: 上传文件到 OSS
    const fileName = path.basename(filePath)
    const key = `${policy.upload_dir}/${fileName}`

    const formData = new FormData()
    formData.append('OSSAccessKeyId', policy.oss_access_key_id)
    formData.append('Signature', policy.signature)
    formData.append('policy', policy.policy)
    formData.append('x-oss-object-acl', policy.x_oss_object_acl)
    formData.append('key', key)
    formData.append('success_action_status', '200')

    const fileBuffer = fs.readFileSync(filePath)
    const file = new Blob([fileBuffer])
    formData.append('file', file, fileName)

    await axios.post(policy.upload_host, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000
    })

    console.log(`[${this.name}] 文件上传成功: oss://${key}`)
    return `oss://${key}`
  }

  // ========== 视频生成 ==========
  async generateVideo(options: GenerateVideoOptions): Promise<TaskStatusResponse> {
    const apiKey = this.config.apiKeys[this.currentKeyIndex]

    const response = await axios.post(
      `${this.config.baseUrl}/api/v1/services/aigc/image2video/video-synthesis`,
      {
        model: options.model,
        input: {
          image_url: options.inputImage,
          prompt: options.prompt
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...this.config.extraHeaders
        },
        timeout: this.config.timeout || 60000
      }
    )

    return {
      taskId: response.data.output.task_id,
      status: 'pending',
      result: undefined,
      error: undefined
    }
  }

  async getVideoTaskStatus(taskId: string): Promise<TaskStatusResponse> {
    const apiKey = this.config.apiKeys[this.currentKeyIndex]

    const response = await axios.get(
      `${this.config.baseUrl}/api/v1/tasks/${taskId}`,
      {
        headers: { 'Authorization': `Bearer ${apiKey}` },
        timeout: 10000
      }
    )

    const statusMap: Record<string, any> = {
      'PENDING': 'pending',
      'RUNNING': 'running',
      'SUCCEEDED': 'completed',
      'FAILED': 'failed'
    }

    return {
      taskId,
      status: statusMap[response.data.output.task_status] || 'pending',
      result: response.data.output.video_url ? { url: response.data.output.video_url } : undefined,
      error: response.data.output.message
    }
  }

  // ========== 图像超分 ==========
  async upscaleImage(options: UpscaleImageOptions): Promise<TaskStatusResponse> {
    const apiKey = this.config.apiKeys[this.currentKeyIndex]

    const response = await axios.post(
      `${this.config.baseUrl}/api/v1/services/aigc/image2image/image-synthesis`,
      {
        model: 'wanx2.1-imageedit',
        input: {
          function: 'super_resolution',
          prompt: '图像超分。背景纯白，只保留主体。输出清晰的超分图像。',
          base_image_url: options.baseImage
        },
        parameters: {
          upscale_factor: options.upscaleFactor || 2,
          n: options.n || 1
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-DashScope-Async': 'enable',
          ...this.config.extraHeaders
        },
        timeout: this.config.timeout || 60000
      }
    )

    return {
      taskId: response.data.output.task_id,
      status: 'pending',
      result: undefined,
      error: undefined
    }
  }

  async getUpscaleTaskStatus(taskId: string): Promise<TaskStatusResponse> {
    const apiKey = this.config.apiKeys[this.currentKeyIndex]

    const response = await axios.get(
      `${this.config.baseUrl}/api/v1/tasks/${taskId}`,
      {
        headers: { 'Authorization': `Bearer ${apiKey}` },
        timeout: 10000
      }
    )

    const statusMap: Record<string, any> = {
      'PENDING': 'pending',
      'RUNNING': 'running',
      'SUCCEEDED': 'completed',
      'FAILED': 'failed'
    }

    const results = response.data.output.results || []
    return {
      taskId,
      status: statusMap[response.data.output.task_status] || 'pending',
      result: results.length > 0 ? { url: results[0].url } : undefined,
      results: results.map((r: any) => r.url),
      error: response.data.output.message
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
