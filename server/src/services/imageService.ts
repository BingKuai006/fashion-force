import axios from 'axios';
import fs from 'fs';
import { config } from '../config/index.js';

interface GenerateImageParams {
  clothingImage: Express.Multer.File;
  sceneImage: Express.Multer.File;
  modelImage: Express.Multer.File;
  prompt: string;
  resolution: string;
  aspectRatio: string;
  count: number;
}

interface ImageResult {
  images: string[];
}

const BASE_URL = 'https://dashscope.aliyuncs.com';

// 根据比例和分辨率计算目标尺寸
function getTargetSize(resolution: string, aspectRatio: string): string {
  let baseSize = 1024;
  if (resolution.includes('720')) baseSize = 720;
  else if (resolution.includes('1024')) baseSize = 1024;
  else if (resolution.includes('2048')) baseSize = 1024; // 降级

  // qwen-image-edit-plus 支持的安全尺寸
  switch (aspectRatio) {
    case '1:1':
      return `${baseSize}*${baseSize}`;
    case '16:9':
      return '1024*768'; // 横图 4:3
    case '9:16':
      return '768*1024'; // 竖图 3:4
    default:
      return `${baseSize}*${baseSize}`;
  }
}

// 从文件路径读取内容并转为 base64
function readFileAsBase64(file: Express.Multer.File): string {
  if (file.buffer && file.buffer.length > 0) {
    // memoryStorage 的情况
    return file.buffer.toString('base64');
  }
  // diskStorage 的情况，从路径读取
  const fileBuffer = fs.readFileSync(file.path);
  return fileBuffer.toString('base64');
}

export async function generateImage(params: GenerateImageParams): Promise<ImageResult> {
  console.log('[ImageService] Starting image generation');
  console.log('[ImageService] Params:', {
    prompt: params.prompt,
    resolution: params.resolution,
    aspectRatio: params.aspectRatio,
    count: params.count
  });

  const targetSize = getTargetSize(params.resolution || '1024*1024', params.aspectRatio || '1:1');
  console.log('[ImageService] Target size:', targetSize);

  try {
    // 构建消息内容
    const messages = [
      {
        role: 'user',
        content: [
          { image: `data:${params.clothingImage.mimetype};base64,${readFileAsBase64(params.clothingImage)}` },
          { image: `data:${params.sceneImage.mimetype};base64,${readFileAsBase64(params.sceneImage)}` },
          { image: `data:${params.modelImage.mimetype};base64,${readFileAsBase64(params.modelImage)}` },
          { text: `${params.prompt} 请生成融合了这件服装、这个场景和模特形象的图片。重要：输出图片必须严格按照 ${params.aspectRatio} 的宽高比例。` }
        ]
      }
    ];

    // 调用百炼 API
    const response = await axios.post(
      `${BASE_URL}/api/v1/services/aigc/multimodal-generation/generation`,
      {
        model: 'qwen-image-edit-plus',
        input: { messages },
        parameters: {
          n: params.count,
          size: targetSize,
          watermark: false
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${config.dashscopeApiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    );

    // 提取图片 URL
    const images = response.data?.output?.choices?.[0]?.message?.content
      ?.filter((c: any) => c.image)
      ?.map((c: any) => c.image) || [];

    console.log('[ImageService] Generated images count:', images.length);

    return { images };
  } catch (error: any) {
    console.error('[ImageService] Error:', error.message);

    if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
      throw { code: 'API_TIMEOUT', message: '百炼 API 超时' };
    }

    if (error.response?.status === 429) {
      throw { code: 'API_RATE_LIMIT', message: '百炼 API 限流，请稍后再试' };
    }

    throw { code: 'INTERNAL_ERROR', message: '图片生成失败' };
  }
}

export const imageService = { generateImage };