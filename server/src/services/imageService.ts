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
  else if (resolution.includes('2048') || resolution.includes('4096')) baseSize = 1024; // 降级为 1024

  // qwen-image-edit-plus 只支持的标准尺寸
  const standardSizes: Record<string, Record<number, string>> = {
    '1:1': { 720: '720*720', 1024: '1024*1024' },
    '4:3': { 720: '768*576', 1024: '1024*768' },
    '3:4': { 720: '576*768', 1024: '768*1024' },
    '16:9': { 720: '768*432', 1024: '1024*576' },
    '9:16': { 720: '432*768', 1024: '576*1024' },
  };

  return standardSizes[aspectRatio]?.[baseSize] || '1024*1024';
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
          { image: `data:${params.modelImage.mimetype};base64,${readFileAsBase64(params.modelImage)}` },
          { image: `data:${params.clothingImage.mimetype};base64,${readFileAsBase64(params.clothingImage)}` },
          { image: `data:${params.sceneImage.mimetype};base64,${readFileAsBase64(params.sceneImage)}` },

          { text: `${params.prompt} 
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

重要：输出图片必须严格按照 ${params.aspectRatio} 的宽高比例，和${params.resolution}分辨率 。` }

        ]
      }
    ];

    // 调用百炼 API
    const response = await axios.post(
      `${BASE_URL}/api/v1/services/aigc/multimodal-generation/generation`,
      {
        model: 'qwen-image-2.0-pro',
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
    console.error('[ImageService] Response:', JSON.stringify(error.response?.data));
    console.error('[ImageService] Request size:', targetSize);
 
    if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
      throw { code: 'API_TIMEOUT', message: '百炼 API 超时' };
    }

    if (error.response?.status === 429) {
      throw { code: 'API_RATE_LIMIT', message: '百炼 API 限流，请稍后再试' };
    }

    const apiMessage = error.response?.data?.message || error.response?.data?.error?.message || '';
    throw { code: 'INTERNAL_ERROR', message: `图片生成失败: ${apiMessage}` };
  }
}

export const imageService = { generateImage };