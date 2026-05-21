import { loadProviderConfigs, ProviderConfig } from '../config/providers.js'
import { AIProvider } from './types.js'
import { DashScopeProvider } from './dashscope.js'
import { OpenAICompatibleProvider } from './openai-compatible.js'

/**
 * Provider 注册表
 * 新增 Provider 在这里注册即可
 */
const PROVIDER_REGISTRY: Record<string, (config: ProviderConfig) => AIProvider> = {
  // DashScope 协议：阿里云官方
  'dashscope': (config) => new DashScopeProvider(config),

  // OpenAI 协议：APYI 中转、OpenAI 官方、其他兼容中转
  'apiyi': (config) => new OpenAICompatibleProvider(config),
  'openai': (config) => new OpenAICompatibleProvider(config),

  // 'seedance': (config) => new SeedanceProvider(config),  // 未来新增
}

// Provider 单例缓存
const providerCache = new Map<string, AIProvider>()
const allConfigs = loadProviderConfigs()

/**
 * 获取 Provider 实例（单例）
 * @param name Provider 名称，如 'dashscope', 'apiyi'
 */
export function getProvider(name: string): AIProvider {
  // 1. 缓存命中，直接返回
  if (providerCache.has(name)) {
    return providerCache.get(name)!
  }

  // 2. 检查是否有对应的 Provider 类
  const ProviderClass = PROVIDER_REGISTRY[name]
  if (!ProviderClass) {
    const available = Object.keys(PROVIDER_REGISTRY).join(', ')
    throw new Error(`❌ 未知 Provider: ${name}，可用 Provider: ${available}`)
  }

  // 3. 检查配置是否存在
  const config = allConfigs[name]
  if (!config) {
    throw new Error(`❌ Provider ${name} 的配置未找到`)
  }

  // 4. 检查是否已启用
  if (!config.enabled) {
    throw new Error(`❌ Provider ${name} 已禁用，请在环境变量中设置 ${name.toUpperCase()}_ENABLED=true`)
  }

  // 5. 检查 API Key 是否已配置
  if (config.apiKeys.length === 0) {
    throw new Error(`❌ Provider ${name} 未配置任何 API Key，请设置 ${name.toUpperCase()}_API_KEY_1`)
  }

  // 6. 创建 Provider 实例
  const provider = ProviderClass(config)
  providerCache.set(name, provider)

  return provider
}

/**
 * 获取所有已启用的 Provider 列表（用于降级 fallback）
 */
export function getEnabledProviders(): AIProvider[] {
  const result: AIProvider[] = []

  for (const [name, config] of Object.entries(allConfigs)) {
    if (config.enabled && config.apiKeys.length > 0) {
      try {
        result.push(getProvider(name))
      } catch (e) {
        console.warn(`⚠️ [Factory] Provider ${name} 初始化失败，跳过`, (e as Error).message)
      }
    }
  }

  // 按优先级排序
  return result.sort((a, b) => {
    const configA = allConfigs[a.name]
    const configB = allConfigs[b.name]
    return (configA?.priority || 999) - (configB?.priority || 999)
  })
}
