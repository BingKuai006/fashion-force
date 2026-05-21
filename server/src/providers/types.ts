export interface GenerateImageOptions {
  model: string
  prompt: string
  negativePrompt?: string
  width: number
  height: number
  count: number
  images?: {
    clothing?: string
    scene?: string
    model?: string
  }
  /** 图片发送顺序，默认 ['model', 'clothing', 'scene'] */
  imageOrder?: string[]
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
  error?: string
}

export interface AIProvider {
  readonly name: string

  // 图片生成
  generateImage?(options: GenerateImageOptions): Promise<string[]>

  // 视频生成（含 OSS 上传）
  uploadFileForVideo?(filePath: string, modelName: string): Promise<string>
  generateVideo?(options: GenerateVideoOptions): Promise<TaskStatusResponse>
  getVideoTaskStatus?(taskId: string): Promise<TaskStatusResponse>
}
