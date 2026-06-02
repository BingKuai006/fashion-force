export interface GenerateImageOptions {
  model: string
  prompt: string
  negativePrompt?: string
  width: number
  height: number
  count: number
  /** 图片尺寸（如 "1024x1024"），部分 Provider 使用 */
  size?: string
  images?: {
    clothing?: string
    scene?: string
    model?: string
  }
  /** 图片发送顺序，默认 ['model', 'clothing', 'scene'] */
  imageOrder?: string[]
}

export interface UpscaleImageOptions {
  model: string
  baseImage: string
  upscaleFactor?: number
  n?: number
}

export interface DescriptionEditOptions {
  model: string
  baseImage: string
  prompt: string
  n?: number
}

export interface QwenImageEditOptions {
  model: string
  baseImage: string
  prompt: string
  negativePrompt?: string
  function: string
  n?: number
}

export interface GenerateImageWithRefOptions {
  model: string
  prompt: string
  referenceImage: string  // base64 data URL
  negativePrompt?: string
  width: number
  height: number
  n?: number
}

export interface GenerateVideoOptions {
  model: string
  prompt: string
  inputImage: string
  duration?: number
}

export interface TaskStatusResponse {
  taskId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  result?: { url: string }
  results?: string[]
  error?: string
}

export interface AIProvider {
  readonly name: string

  // 图片生成
  generateImage?(options: GenerateImageOptions): Promise<string[]>

  // 参考图生成（qwen 系列模型用这个接口做背景处理）
  generateImageWithRef?(options: GenerateImageWithRefOptions): Promise<string[]>

  // 图片超分
  upscaleImage?(options: UpscaleImageOptions): Promise<TaskStatusResponse>
  getUpscaleTaskStatus?(taskId: string): Promise<TaskStatusResponse>

  // 图片编辑（背景处理）
  descriptionEdit?(options: DescriptionEditOptions): Promise<TaskStatusResponse>
  getDescriptionEditTaskStatus?(taskId: string): Promise<TaskStatusResponse>

  // Qwen 图像编辑（白底）
  qwenImageEdit?(options: QwenImageEditOptions): Promise<TaskStatusResponse>
  getQwenImageEditTaskStatus?(taskId: string): Promise<TaskStatusResponse>

  // 视频生成（含 OSS 上传）
  uploadFileForVideo?(filePath: string, modelName: string): Promise<string>
  generateVideo?(options: GenerateVideoOptions): Promise<TaskStatusResponse>
  getVideoTaskStatus?(taskId: string): Promise<TaskStatusResponse>
}
