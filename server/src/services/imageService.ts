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

  try {
    // 构建消息内容
    const messages = [
      {
        role: 'user',
        content: [
          { image: `data:${params.clothingImage.mimetype};base64,${readFileAsBase64(params.clothingImage)}` },
          { image: `data:${params.sceneImage.mimetype};base64,${readFileAsBase64(params.sceneImage)}` },
          { image: `data:${params.modelImage.mimetype};base64,${readFileAsBase64(params.modelImage)}` },
          { text: `${params.prompt} 请生成融合了这件服装、这个场景和模特形象的图片。` }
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
          size: params.resolution,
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