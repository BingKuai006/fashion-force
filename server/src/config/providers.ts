export interface ProviderConfig {
  name: string
  apiKeys: string[]
  baseUrl: string
  extraHeaders?: Record<string, string>
  timeout?: number
  priority: number
  enabled: boolean
}

/**
 * 从环境变量加载所有 Provider 配置
 */
export function loadProviderConfigs(): Record<string, ProviderConfig> {
  const configs: Record<string, ProviderConfig> = {}

  // ========== 阿里云 DashScope ==========
  configs.dashscope = {
    name: 'dashscope',
    apiKeys: loadApiKeys('DASHSCOPE'),
    baseUrl: process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com',
    timeout: 60000,
    priority: 2,
    enabled: process.env.DASHSCOPE_ENABLED !== 'false'
  }

  // ========== APIYI 中转 ==========
  configs.apiyi = {
    name: 'apiyi',
    apiKeys: loadApiKeys('APIYI'),
    baseUrl: process.env.APIYI_BASE_URL || 'https://api.apiyi.com',
    timeout: 600000,
    priority: 1,
    enabled: process.env.APIYI_ENABLED === 'true'
  }

  // ========== Seedance 视频（预留） ==========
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

/**
 * 自动加载一个厂商的所有 API Key
 * 支持 PREFIX_API_KEY_1, PREFIX_API_KEY_2, PREFIX_API_KEY_3...
 * 同时向后兼容 PREFIX_API_KEY（无后缀格式）
 */
function loadApiKeys(prefix: string): string[] {
  const keys: string[] = []

  // 1. 先检查带后缀的 (DASHSCOPE_API_KEY_1, _2, _3...)
  let index = 1
  while (true) {
    const key = process.env[`${prefix}_API_KEY_${index}`]
    if (!key) break
    keys.push(key)
    index++
  }

  // 2. 如果没有带后缀的 Key，检查不带后缀的 (DASHSCOPE_API_KEY)
  if (keys.length === 0) {
    const key = process.env[`${prefix}_API_KEY`]
    if (key) {
      console.log(`[${prefix}] 使用向后兼容的 API Key 格式 (无后缀)`)
      keys.push(key)
    }
  }

  return keys
}
