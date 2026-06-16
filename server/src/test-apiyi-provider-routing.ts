import assert from 'node:assert/strict'
import axios from 'axios'
import { OpenAICompatibleProvider } from './providers/openai-compatible.js'

interface CapturedCall {
  url: string
  body: unknown
  headers: Record<string, string>
}

interface AxiosPostConfig {
  headers?: Record<string, string>
}

const axiosClient = axios as unknown as {
  post: (url: string, body?: unknown, config?: AxiosPostConfig) => Promise<{ status: number; data: unknown }>
}

const originalPost = axiosClient.post
const calls: CapturedCall[] = []

function resetCalls() {
  calls.length = 0
}

function createProvider() {
  return new OpenAICompatibleProvider({
    name: 'apiyi-test',
    apiKeys: ['test-key'],
    baseUrl: 'https://api.apiyi.com/v1',
    priority: 1,
    enabled: true,
    timeout: 1000,
  })
}

function mockAxios() {
  axiosClient.post = async (url, body, config = {}) => {
    calls.push({ url, body, headers: config.headers || {} })
    return {
      status: 200,
      data: { data: [{ url: `https://example.test/generated-${calls.length}.png` }] },
    }
  }
}

function restoreAxios() {
  axiosClient.post = originalPost
}

function assertPlainBody(call: CapturedCall) {
  assert.equal(call.body instanceof FormData, false, 'text-to-image request should not use FormData')
  assert.equal(typeof call.body, 'object')
  return call.body as Record<string, unknown>
}

function assertFormBody(call: CapturedCall) {
  assert.equal(call.body instanceof FormData, true, 'image edit request must use FormData')
  return call.body as FormData
}

async function testTextToImageAllLoopsAndOmitsUnsupportedParams() {
  resetCalls()
  const provider = createProvider()

  const result = await provider.generateImage({
    model: 'gpt-image-2-all',
    prompt: 'generate ecommerce product image',
    width: 1024,
    height: 1024,
    count: 3,
  })

  assert.deepEqual(result, [
    'https://example.test/generated-1.png',
    'https://example.test/generated-2.png',
    'https://example.test/generated-3.png',
  ])
  assert.equal(calls.length, 3, 'gpt-image-2-all text-to-image should loop for count')
  for (const call of calls) {
    assert.equal(call.url, 'https://api.apiyi.com/v1/images/generations')
    assert.equal(call.headers['Content-Type'], 'application/json')
    const body = assertPlainBody(call)
    assert.equal(body.model, 'gpt-image-2-all')
    assert.equal(body.response_format, 'url')
    assert.equal('size' in body, false, 'gpt-image-2-all should omit size')
    assert.equal('n' in body, false, 'APIYI gpt-image-2 should omit n')
    assert.equal('quality' in body, false, 'APIYI gpt-image-2 should omit quality')
  }
}

async function testTextToImageVipKeepsSizeOnly() {
  resetCalls()
  const provider = createProvider()

  await provider.generateImage({
    model: 'gpt-image-2-vip',
    prompt: 'generate ecommerce product image',
    width: 1024,
    height: 1024,
    size: '2048x2048',
    count: 1,
  })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.apiyi.com/v1/images/generations')
  const body = assertPlainBody(calls[0])
  assert.equal(body.model, 'gpt-image-2-vip')
  assert.equal(body.size, '2048x2048')
  assert.equal('n' in body, false)
  assert.equal('quality' in body, false)
}

async function testImageEditUsesMultipartAndImageOrder() {
  resetCalls()
  const provider = createProvider()

  const result = await provider.generateImage({
    model: 'gpt-image-2-all',
    prompt: 'put the model in image 1 into clothing from image 2 and scene from image 3',
    width: 1024,
    height: 1024,
    count: 2,
    images: {
      clothing: 'data:image/png;base64,Y2xvdGhpbmc=',
      model: 'data:image/png;base64,bW9kZWw=',
      scene: 'data:image/png;base64,c2NlbmU=',
    },
    imageOrder: ['model', 'clothing', 'scene'],
  })

  assert.deepEqual(result, [
    'https://example.test/generated-1.png',
    'https://example.test/generated-2.png',
  ])
  assert.equal(calls.length, 2, 'image edit should loop for count')
  for (const call of calls) {
    assert.equal(call.url, 'https://api.apiyi.com/v1/images/edits')
    assert.equal(call.headers['Authorization'], 'Bearer test-key')
    assert.equal('Content-Type' in call.headers, false, 'multipart request should not set Content-Type manually')
    const form = assertFormBody(call)
    const entries = Array.from(form.entries())
    assert.deepEqual(entries.filter(([key]) => key === 'model').map(([, value]) => value), ['gpt-image-2-all'])
    assert.deepEqual(entries.filter(([key]) => key === 'prompt').map(([, value]) => value), ['put the model in image 1 into clothing from image 2 and scene from image 3'])
    assert.deepEqual(entries.filter(([key]) => key === 'response_format').map(([, value]) => value), ['url'])
    assert.equal(entries.filter(([key]) => key === 'image').length, 3)
    assert.equal(entries.some(([key]) => key === 'size'), false, 'gpt-image-2-all image edit should omit size')
    assert.equal(entries.some(([key]) => key === 'n'), false)
    assert.equal(entries.some(([key]) => key === 'quality'), false)
  }
}

async function testImageEditMergesFourSingleImageResponses() {
  resetCalls()
  const provider = createProvider()

  const result = await provider.generateImage({
    model: 'gpt-image-2-all',
    prompt: 'generate four product images',
    width: 1024,
    height: 1024,
    count: 4,
    images: {
      model: 'data:image/png;base64,bW9kZWw=',
      clothing: 'data:image/png;base64,Y2xvdGhpbmc=',
    },
    imageOrder: ['model', 'clothing'],
  })

  assert.equal(calls.length, 4, 'count=4 should call the image edit endpoint four times')
  assert.deepEqual(result, [
    'https://example.test/generated-1.png',
    'https://example.test/generated-2.png',
    'https://example.test/generated-3.png',
    'https://example.test/generated-4.png',
  ])
}

async function testImageEditVipIncludesSize() {
  resetCalls()
  const provider = createProvider()

  await provider.generateImage({
    model: 'gpt-image-2-vip',
    prompt: 'put model into clothing',
    width: 1024,
    height: 1024,
    size: '2048x2048',
    count: 1,
    images: {
      model: 'data:image/png;base64,bW9kZWw=',
      clothing: 'data:image/png;base64,Y2xvdGhpbmc=',
    },
    imageOrder: ['model', 'clothing'],
  })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.apiyi.com/v1/images/edits')
  const entries = Array.from(assertFormBody(calls[0]).entries())
  assert.deepEqual(entries.filter(([key]) => key === 'size').map(([, value]) => value), ['2048x2048'])
  assert.equal(entries.some(([key]) => key === 'n'), false)
  assert.equal(entries.some(([key]) => key === 'quality'), false)
}

async function run() {
  mockAxios()
  try {
    await testTextToImageAllLoopsAndOmitsUnsupportedParams()
    await testTextToImageVipKeepsSizeOnly()
    await testImageEditUsesMultipartAndImageOrder()
    await testImageEditMergesFourSingleImageResponses()
    await testImageEditVipIncludesSize()
    console.log('APIYI provider routing tests passed')
  } finally {
    restoreAxios()
  }
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
