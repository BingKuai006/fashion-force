# 后端架构重构方案

> **原则：渐进式重构，不影响现有功能。先加新东西，再慢慢迁移。**

---

## 📐 最终架构（兼顾简单 + 扩展）

### 目录结构

```
server/src/
├── config/
│   ├── index.ts              # 环境加载 + 通用配置（增强版）
│   └── providers.ts          # Provider 配置加载（新增）
├── providers/                 # 新增：纯 API 通信层，不含业务逻辑
│   ├── types.ts              # 通用类型定义
│   ├── factory.ts            # Provider 工厂 + 注册配置表
│   └── dashscope.ts          # 阿里云 + APYI 等兼容协议
├── features/                  # 替代 services/，按功能组织（逐步迁移）
│   ├── image/
│   │   ├── image.config.ts   # 图片功能配置
│   │   ├── image.prompt.ts   # 提示词模板（从 service 中抽离）
│   │   └── image.service.ts  # 业务逻辑 + 调用 Provider
│   ├── video/
│   │   ├── video.config.ts
│   │   ├── video.prompt.ts
│   │   └── video.service.ts
│   └── text/
│       ├── text.config.ts
│       └── text.service.ts
├── routes/                    # 保持不变
│   ├── image.ts
│   ├── video.ts
│   └── text.ts
├── middlewares/               # 保持不变
│   ├── upload.ts
│   ├── concurrency.ts
│   └── errorHandler.ts
└── types/                     # 保持不变，可逐步丰富
```

### 各层职责边界

| 层 | 做什么 | 不做什么 |
|----|--------|---------|
| **Config** | 读环境变量，校验配置 | 不含业务逻辑 |
| **Provider** | 发 HTTP 请求，处理错误重试/Key 轮询，**封装厂商特有协议（如 OSS 上传）** | 不知道业务逻辑，不知道模型差异 |
| **Feature Service** | 业务逻辑，参数校验，提示词构建，模型差异处理 | 不直接发 HTTP，不关心文件是否需要先上传 OSS |
| **Route** | 参数解析，调用 Service | 不含业务逻辑 |

> 💡 **关键点**：OSS 上传是 DashScope 协议的一部分，完全封装在 `DashScopeProvider` 内部。
> Feature 层只需要传文件路径，Provider 自动处理"要不要先上传"的问题，未来换 Seedance 等其他厂商，Feature 层代码一行都不用改。

---

## 🔧 重构阶段（分 3 阶段）

### 🎯 阶段 1：增强配置层（风险最小，先做）

**目标**：支持多环境、多厂商配置

#### 1.1 新增 `.env.development` / `.env.production`

```bash
# .env.development
NODE_ENV=development
PORT=3000

# ========== 功能配置 ==========
IMAGE_PROVIDER=dashscope
IMAGE_MODEL=qwen-image-2.0-pro
IMAGE_ENABLE_NEGATIVE_PROMPT=false

VIDEO_PROVIDER=dashscope
VIDEO_MODEL=wan2.2-animate-move

TEXT_PROVIDER=dashscope
TEXT_MODEL=qwen3.6-plus

# ========== 阿里云 ==========
DASHSCOPE_API_KEY_1=sk-your-dev-key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com
DASHSCOPE_ENABLED=true

# ========== APYI（开发关闭） ==========
APIYI_ENABLED=false
```

```bash
# .env.production
NODE_ENV=production
PORT=3000

# ========== 功能配置 ==========
IMAGE_PROVIDER=apiyi
IMAGE_MODEL=gpt-image-2.0
IMAGE_ENABLE_NEGATIVE_PROMPT=true

VIDEO_PROVIDER=seedance
VIDEO_MODEL=seedance-2.0

TEXT_PROVIDER=dashscope
TEXT_MODEL=qwen3.6-plus

# ========== APYI 中转 ==========
APIYI_API_KEY_1=sk-apiyi-prod-key-1
APIYI_API_KEY_2=sk-apiyi-prod-key-2
APIYI_BASE_URL=https://api.apiyi.com
APIYI_CHANNEL=vip
APIYI_ENABLED=true

# ========== 阿里云（文本用） ==========
DASHSCOPE_API_KEY_1=sk-aliyun-prod-key
DASHSCOPE_BASE_URL=https://dashscope.aliyuncs.com
DASHSCOPE_ENABLED=true

# ========== Seedance 视频 ==========
SEEDANCE_API_KEY_1=sk-seedance-prod-key
SEEDANCE_BASE_URL=https://api.seedance.ai
SEEDANCE_ENABLED=true
```

#### 1.2 新增 `config/providers.ts`

```typescript
export interface ProviderConfig {
  name: string
  apiKeys: string[]
  baseUrl: string
  extraHeaders?: Record<string, string>
  timeout?: number
  priority: number
  enabled: boolean
}

export function loadProviderConfigs(): Record<string, ProviderConfig> {
  const configs: Record<string, ProviderConfig> = {}

  configs.dashscope = {
    name: 'dashscope',
    apiKeys: loadApiKeys('DASHSCOPE'),
    baseUrl: process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com',
    timeout: 60000,
    priority: 2,
    enabled: process.env.DASHSCOPE_ENABLED !== 'false'
  }

  configs.apiyi = {
    name: 'apiyi',
    apiKeys: loadApiKeys('APIYI'),
    baseUrl: process.env.APIYI_BASE_URL || 'https://api.apiyi.com',
    extraHeaders: {
      'X-Channel': process.env.APIYI_CHANNEL || 'default',
      'X-User-Id': process.env.APIYI_USER_ID || ''
    },
    timeout: 90000,
    priority: 1,
    enabled: process.env.APIYI_ENABLED !== 'false'
  }

  // Seedance 预留
  configs.seedance = {
    name: 'seedance',
    apiKeys: loadApiKeys('SEEDANCE'),
    baseUrl: process.env.SEEDANCE_BASE_URL || '',
    timeout: 60000,
    priority: 1,
    enabled: process.env.SEEDANCE_ENABLED === 'true'
  }

  return configs
}

function loadApiKeys(prefix: string): string[] {
  const keys: string[] = []
  let index = 1
  while (true) {
    const key = process.env[`${prefix}_API_KEY_${index}`]
    if (!key) break
    keys.push(key)
    index++
  }
  if (keys.length === 0) {
    console.warn(`⚠️ [${prefix}] 未配置任何 API Key`)
  } else {
    console.log(`✅ [${prefix}] 已加载 ${keys.length} 个 API Key`)
  }
  return keys
}
```

#### 1.3 增强 `config/index.ts`

```typescript
import dotenv from 'dotenv'

const env = process.env.NODE_ENV || 'development'
dotenv.config({ path: `.env.${env}` })

console.log(`=========================================`)
console.log(`🚀 运行环境: ${env.toUpperCase()}`)
console.log(`📄 配置文件: .env.${env}`)
console.log(`=========================================`)

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: env,

  // 各功能配置
  image: {
    provider: process.env.IMAGE_PROVIDER || 'dashscope',
    model: process.env.IMAGE_MODEL || 'qwen-image-2.0-pro',
    enableNegativePrompt: process.env.IMAGE_ENABLE_NEGATIVE_PROMPT === 'true'
  },

  video: {
    provider: process.env.VIDEO_PROVIDER || 'dashscope',
    model: process.env.VIDEO_MODEL || 'wan2.2-animate-move'
  },

  text: {
    provider: process.env.TEXT_PROVIDER || 'dashscope',
    model: process.env.TEXT_MODEL || 'qwen3.6-plus'
  }
}
```

#### 1.4 更新 `package.json` 启动脚本

```json
{
  "scripts": {
    "dev": "cross-env NODE_ENV=development tsx watch src/index.ts",
    "start": "cross-env NODE_ENV=production node dist/index.js",
    "build": "tsc"
  }
}
```

> 💡 需要安装 `cross-env` 兼容 Windows：`npm i -D cross-env`

---

### 🎯 阶段 2：新增 Provider 层（与现有代码完全并行）

**目标**：抽离 HTTP 通信，支持多厂商、多 Key 轮询

#### 2.1 新增 `providers/types.ts`

```typescript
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
}

export interface GenerateVideoOptions {
  model: string
  prompt: string
  inputImage: string  // 不同厂商格式不同，Provider 内部处理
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

  // ========== 视频生成（考虑 OSS 上传） ==========
  // 有些厂商要求先上传文件到自己的存储（如 DashScope OSS）
  // Provider 内部处理，Feature 层不用关心
  uploadFileForVideo?(filePath: string, modelName: string): Promise<string>
  generateVideo?(options: GenerateVideoOptions): Promise<TaskStatusResponse>
  getVideoTaskStatus?(taskId: string): Promise<TaskStatusResponse>
}
```

> 💡 **设计说明**：
> - OSS 上传是 DashScope 特有的协议要求，应该封装在 Provider 内部
> - Feature 层只需要传文件路径，Provider 自动处理"是否需要先上传文件"
> - 未来换厂商（如 Seedance），Feature 层代码完全不用改

#### 2.2 新增 `providers/dashscope.ts`（包含 OSS 上传）

```typescript
import axios from 'axios'
import fs from 'fs'
import path from 'path'
import { ProviderConfig } from '../config/providers.js'
import { GenerateImageOptions, GenerateVideoOptions, TaskStatusResponse } from './types.js'

export class DashScopeProvider implements AIProvider {
  readonly name: string
  private config: ProviderConfig
  private currentKeyIndex: number = 0

  constructor(config: ProviderConfig) {
    this.name = config.name
    this.config = config
  }

  async generateImage(options: GenerateImageOptions): Promise<string[]> {
    const maxAttempts = this.config.apiKeys.length
    let lastError: any

    for (let i = 0; i < maxAttempts; i++) {
      const keyIndex = (this.currentKeyIndex + i) % maxAttempts
      const apiKey = this.config.apiKeys[keyIndex]

      try {
        const result = await this.tryGenerate(options, apiKey)
        this.currentKeyIndex = keyIndex
        return result
      } catch (error: any) {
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

  private async tryGenerate(options: GenerateImageOptions, apiKey: string) {
    const content: any[] = []

    if (options.images?.clothing) {
      content.push({ image: options.images.clothing })
    }
    if (options.images?.scene) {
      content.push({ image: options.images.scene })
    }
    if (options.images?.model) {
      content.push({ image: options.images.model })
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

    // 模型差异处理（简单 if，不拆文件）
    if (options.model === 'qwen-image-edit-plus' && options.negativePrompt) {
      body.parameters.negative_prompt = options.negativePrompt
    }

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
  }

  private shouldRotateKey(error: any): boolean {
    const status = error.response?.status
    return status === 401 || status === 402 || status === 429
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
          image_url: options.inputImage,  // 这里是 oss:// URL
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
}
```

#### 2.3 新增 `providers/factory.ts`

```typescript
import { loadProviderConfigs } from '../config/providers.js'
import { AIProvider } from './types.js'
import { DashScopeProvider } from './dashscope.js'

const PROVIDER_REGISTRY: Record<string, any> = {
  'dashscope': DashScopeProvider,
  'apiyi': DashScopeProvider, // 协议兼容，复用同一个类
  // 'seedance': SeedanceProvider,  // 后续加
  // 'openai': OpenAIProvider,
}

const providerCache = new Map<string, AIProvider>()
const allConfigs = loadProviderConfigs()

export function getProvider(name: string): AIProvider {
  if (providerCache.has(name)) {
    return providerCache.get(name)!
  }

  const ProviderClass = PROVIDER_REGISTRY[name]
  if (!ProviderClass) {
    throw new Error(`Provider ${name} 未注册，请检查 PROVIDER_REGISTRY`)
  }

  const config = allConfigs[name]
  if (!config || !config.enabled) {
    throw new Error(`Provider ${name} 未配置或已禁用`)
  }

  const provider = new ProviderClass(config)
  providerCache.set(name, provider)
  console.log(`✅ [Provider] 已创建: ${name}`)

  return provider
}
```

---

### 🎯 阶段 3：拆分 Service 层（可选，不急）

**目标**：把提示词从 Service 中抽离

#### 3.1 新建 `features/image/image.prompt.ts`

```typescript
export function buildClothingSwapPrompt(options: {
  userPrompt?: string
  aspectRatio: string
  resolution: string
}) {
  return `
${options.userPrompt || ''}

你是专业电商服装AI换装师，严格遵循参考图生成。

图1是模特，图2是目标服装，图3是目标场景背景。  
请将图1中的模特，穿上图2中的服装，置于图3的场景中。

要求：
1. 完整保留图3的场景、光照、氛围不变；
2. 服装严格1:1还原图2的版型、纹理、颜色、印花、波点，不改变任何细节；
3. 模特五官、脸型、身材、姿态完全保持图1不变；
4. 专业电商主图，高清写实，全身图，无水印；
5. 皮肤通透细腻，发丝清晰，手部脚部细节完美，服装褶皱自然真实，版型立体；
6. 模特、服装、场景三者光影完全统一；
7. 背景分层虚化，主体突出，商业大片质感；
8. 禁止变形：无面部变形，无服装变形，无图案错位；

重要：输出图片必须严格按照 ${options.aspectRatio} 的宽高比例，和${options.resolution}分辨率。
`.trim()
}
```

#### 3.2 重构 `imageService.ts` 使用新 Provider

```typescript
import fs from 'fs'
import { config } from '../config/index.js'
import { getProvider } from '../providers/factory.js'
import { buildClothingSwapPrompt } from './image.prompt.js'

interface GenerateImageParams {
  clothingImage: Express.Multer.File
  sceneImage: Express.Multer.File
  modelImage: Express.Multer.File
  prompt: string
  resolution: string
  aspectRatio: string
  count: number
}

// 模型能力表（同厂商不同模型的差异在这里处理）
const MODEL_CAPABILITIES: Record<string, {
  maxCount: number
  supportsNegativePrompt: boolean
}> = {
  'qwen-image-2.0-pro': {
    maxCount: 4,
    supportsNegativePrompt: false
  },
  'qwen-image-edit-plus': {
    maxCount: 4,
    supportsNegativePrompt: true
  },
  'gpt-image-2.0': {
    maxCount: 1,
    supportsNegativePrompt: true
  }
}

function getTargetSize(resolution: string, aspectRatio: string): { width: number, height: number } {
  let baseSize = 1024
  if (resolution.includes('720')) baseSize = 720

  const sizeMap: Record<string, { w: number, h: number }> = {
    '1:1': { w: baseSize, h: baseSize },
    '4:3': { w: baseSize, h: Math.round(baseSize * 3 / 4) },
    '3:4': { w: Math.round(baseSize * 3 / 4), h: baseSize },
    '16:9': { w: baseSize, h: Math.round(baseSize * 9 / 16) },
    '9:16': { w: Math.round(baseSize * 9 / 16), h: baseSize },
  }

  return sizeMap[aspectRatio] || { w: baseSize, h: baseSize }
}

function readFileAsBase64(file: Express.Multer.File): string {
  if (file.buffer && file.buffer.length > 0) {
    return file.buffer.toString('base64')
  }
  const fileBuffer = fs.readFileSync(file.path)
  return fileBuffer.toString('base64')
}

export async function generateImage(params: GenerateImageParams) {
  console.log('[ImageService] Provider:', config.image.provider, 'Model:', config.image.model)

  // 1. 计算尺寸
  const { width, height } = getTargetSize(params.resolution, params.aspectRatio)

  // 2. 构建提示词
  const prompt = buildClothingSwapPrompt({
    userPrompt: params.prompt,
    aspectRatio: params.aspectRatio,
    resolution: params.resolution
  })

  // 3. 校验模型能力
  const capabilities = MODEL_CAPABILITIES[config.image.model] || {
    maxCount: 1,
    supportsNegativePrompt: false
  }

  const count = Math.min(params.count, capabilities.maxCount)
  const negativePrompt = capabilities.supportsNegativePrompt && config.image.enableNegativePrompt
    ? '变形,断手,面部崩坏,模糊,水印,文字'
    : undefined

  // 4. 获取 Provider 并调用
  const provider = getProvider(config.image.provider)
  const images = await provider.generateImage!({
    model: config.image.model,
    prompt,
    negativePrompt,
    width,
    height,
    count,
    images: {
      clothing: `data:${params.clothingImage.mimetype};base64,${readFileAsBase64(params.clothingImage)}`,
      scene: `data:${params.sceneImage.mimetype};base64,${readFileAsBase64(params.sceneImage)}`,
      model: `data:${params.modelImage.mimetype};base64,${readFileAsBase64(params.modelImage)}`
    }
  })

  return { images }
}

export const imageService = { generateImage }
```

---

## 🚀 未来扩展路径（现在不用写，留好口子）

| 需求 | 改哪里 | 代码量 |
|-----|--------|-------|
| 加新图片模型 | 在 `MODEL_CAPABILITIES` 加一行 | 5 行 |
| 加新中转 API | 在 `PROVIDER_REGISTRY` 加一行 | 1 行 |
| 加全新厂商 | 新建 `xxx.ts` + 注册 | ~50 行 |
| 加新功能（背景移除） | 新建 `features/xxx/` 文件夹 | ~100 行 |

---

## ✅ 重构风险评估

| 风险 | 概率 | 影响 | 应对措施 |
|-----|------|------|---------|
| 新代码有 Bug | 中 | 小 | 阶段 1、2 与老代码完全并行，可灰度测试 |
| 环境变量加载失败 | 低 | 中 | 启动时打印配置日志，方便排查 |
| 切换厂商时协议不兼容 | 中 | 中 | Provider 层处理差异，Feature 层无感 |
| OSS 上传迁移出错 | 低 | 中 | videoService 先保留老的 ossService 调用，新 Provider 测试通过再切换 |

---

## 📝 实施建议

1. **先做阶段 1**（增强配置），最安全，无任何风险
2. **阶段 2 先加 Provider 文件，不马上用**，测试通过后再让 Service 调用
3. **OSS 上传迁移最晚做**，先让图片功能切换到新架构，视频功能可以保留老代码一段时间
4. **阶段 3（Service 拆分）不急**，等你真的要生产切换 APYI 时再拆也来得及

---

## 📌 `ossService.ts` 迁移策略

| 时机 | 策略 |
|-----|------|
| **现在 → 短期** | `ossService.ts` 保持不变，`videoService.ts` 继续调用它 |
| **中期（视频要切生产）** | 在 `DashScopeProvider` 中实现 `uploadFileForVideo()`，测试通过后 `videoService` 改为调用 Provider |
| **长期** | 确认新 Provider 稳定后，删除 `ossService.ts` |

> ✅ **优点**：平滑迁移，无风险，老代码兜底，新代码并行测试
