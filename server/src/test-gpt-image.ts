/**
 * 测试 gpt-image-2-all 的能力
 * 测试 1: 纯文生图
 * 测试 2: 图生图（如果支持）
 */
import axios from 'axios'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'

dotenv.config({ path: '.env.development' })

const baseUrl = process.env.APIYI_BASE_URL || 'https://api.apiyi.com'
const apiKey = process.env.APIYI_API_KEY_1 || process.env.APIYI_API_KEY

if (!apiKey) {
  console.log('❌ 请先在 .env.development 中配置 APIYI_API_KEY_1')
  process.exit(1)
}

console.log('=========================================')
console.log('🧪 测试 gpt-image-2-all 能力')
console.log(`📍 Base URL: ${baseUrl}`)
console.log(`🔑 API Key: ${apiKey.substring(0, 10)}...`)
console.log('=========================================')

// ========== 测试 1: 纯文生图 ==========
async function testTextToImage() {
  console.log('\n📸 测试 1: 纯文生图...')

  try {
    const response = await axios.post(
      `${baseUrl}/v1/images/generations`,
      {
        model: 'gpt-image-2-all',
        prompt: '一位穿着蓝色连衣裙的模特，白色背景，专业电商主图',
        n: 1,
        size: '1024x1024',
        response_format: 'url'
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    )

    console.log('✅ 文生图成功！')
    const url = response.data?.data?.[0]?.url
    if (url) {
      console.log('🖼️ 图片 URL:', url.substring(0, 80), '...')
    }
    return true

  } catch (error: any) {
    console.log('❌ 文生图失败')
    console.log('Status:', error.response?.status)
    console.log('Message:', error.response?.data?.message || error.message)
    return false
  }
}

// ========== 测试 2: 图生图（Image to Image）==========
async function testImageToImage() {
  console.log('\n📸 测试 2: 图生图...')

  // 先找一张测试图片
  const testImagePath = path.join(process.cwd(), '..', 'frontend', 'public', 'favicon.ico')
  if (!fs.existsSync(testImagePath)) {
    console.log('⚠️ 找不到测试图片，跳过图生图测试')
    console.log('💡 提示：如果要测图生图，请放一张 jpg 到 test-input.jpg')
    return null
  }

  try {
    // 注意：不同中转的图生图 endpoint 可能不一样：
    // 有的是 /v1/images/edits，有的是 /v1/images/variations
    // 先试 edits 接口
    const response = await axios.post(
      `${baseUrl}/v1/images/edits`,
      {
        model: 'gpt-image-2-all',
        image: fs.readFileSync(testImagePath, 'base64'),
        prompt: '把背景改成蓝色',
        n: 1,
        size: '1024x1024'
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    )

    console.log('✅ 图生图成功！')
    const url = response.data?.data?.[0]?.url
    if (url) {
      console.log('🖼️ 图片 URL:', url.substring(0, 80), '...')
    }
    return true

  } catch (error: any) {
    console.log('❌ 图生图失败')
    console.log('Status:', error.response?.status)
    console.log('Message:', error.response?.data?.message || error.message)
    return false
  }
}

// ========== 运行所有测试 ==========
async function runAllTests() {
  const textSuccess = await testTextToImage()

  if (textSuccess) {
    console.log('\n🎉 gpt-image-2-all 文生图可用！')
    console.log('⚠️  但是：换衣功能需要图生图能力')
    console.log('💡 如果 gpt-image-2-all 不支持图生图，请继续用 qwen-image-edit-plus')
  }

  // await testImageToImage()
}

runAllTests()
