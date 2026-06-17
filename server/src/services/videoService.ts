import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { config } from '../config/index.js';
import { ossService } from './ossService.js';

interface MotionCloneParams {
  modelImage: Express.Multer.File;      // 模特形象图
  motionReference: Express.Multer.File; // 动作参考视频
  prompt?: string;                       // 可选提示词
}

interface VideoResult {
  videoUrl: string;
}

interface AnimateImageParams {
  firstFrame: Express.Multer.File;       // 首帧（必选）
  lastFrame?: Express.Multer.File;       // 尾帧（可选）
  audio?: Express.Multer.File;           // 驱动音频（可选）
  prompt?: string;                        // 提示词
  negativePrompt?: string;                 // 反向提示词
  resolution?: string;                    // 720P | 1080P
  duration?: number;                      // 2-15 秒
  promptExtend?: boolean;                 // 是否开启 prompt 智能改写
  watermark?: boolean;                   // 是否添加水印
  seed?: number;                          // 随机种子
}

const BASE_URL = 'https://dashscope.aliyuncs.com';
const POLL_INTERVAL = 10000;  // 10秒轮询间隔
const MAX_POLL_ATTEMPTS = 180; // 最多轮询180次（约30分钟）

// 从文件对象获取文件路径（如果是内存存储，先写入临时文件）
function getFilePath(file: Express.Multer.File): string {
  if (file.path) {
    return file.path;
  }
  // memoryStorage: 将 buffer 写入临时文件
  const tmpDir = os.tmpdir();
  const tmpFile = path.join(tmpDir, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname || '.tmp')}`);
  fs.writeFileSync(tmpFile, file.buffer);
  console.log('[VideoService] Created temp file:', tmpFile);
  return tmpFile;
}

export async function generateVideo(params: MotionCloneParams): Promise<VideoResult> {
  console.log('[VideoService] Starting video generation');

  try {
    console.log('[VideoService] Model image:', params.modelImage.originalname, params.modelImage.size);
    console.log('[VideoService] Motion reference:', params.motionReference.originalname, params.motionReference.size);

    // 步骤1: 上传本地文件到 OSS 获取临时 URL
    console.log('[VideoService] Step 1: Uploading files to OSS...');

    const modelImagePath = getFilePath(params.modelImage);
    const videoReferencePath = getFilePath(params.motionReference);

    // 并行上传两个文件
    const [modelOssResult, videoOssResult] = await Promise.all([
      ossService.uploadFileAndGetUrl(modelImagePath, 'wan2.2-animate-move'),
      ossService.uploadFileAndGetUrl(videoReferencePath, 'wan2.2-animate-move')
    ]);

    console.log('[VideoService] modelImage ossUrl:', modelOssResult.ossUrl);
    console.log('[VideoService] videoReference ossUrl:', videoOssResult.ossUrl);

    // 步骤2: 提交视频生成任务（异步）
    console.log('[VideoService] Step 2: Submitting video generation task...');
    const submitResponse = await axios.post(
      `${BASE_URL}/api/v1/services/aigc/image2video/video-synthesis`,
      {
        model: 'wan2.2-animate-move',
        input: {
          image_url: modelOssResult.ossUrl,
          video_url: videoOssResult.ossUrl,
          watermark: false
        },
        parameters: {
          mode: 'wan-std'
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${config.dashscopeApiKey}`,
          'Content-Type': 'application/json',
          'X-DashScope-Async': 'enable',
          'X-DashScope-OssResourceResolve': 'enable'  // 使用 oss:// URL 时必须添加
        },
        timeout: 30000
      }
    );

    // 提取任务ID
    const taskId = submitResponse.data?.output?.task_id;
    if (!taskId) {
      console.error('[VideoService] Submit response:', JSON.stringify(submitResponse.data));
      throw { code: 'API_ERROR', message: '视频生成任务提交失败，未获取到task_id' };
    }
    console.log('[VideoService] Task submitted, taskId:', taskId);

    // 步骤3: 轮询任务状态
    console.log('[VideoService] Step 3: Polling task status...');
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      await sleep(POLL_INTERVAL);

      const statusResponse = await axios.get(
        `${BASE_URL}/api/v1/tasks/${taskId}`,
        {
          headers: {
            'Authorization': `Bearer ${config.dashscopeApiKey}`
          },
          timeout: 10000
        }
      );

      const taskStatus = statusResponse.data?.output?.task_status;
      console.log(`[VideoService] Poll attempt ${attempt + 1}, status:`, taskStatus);

      if (taskStatus === 'SUCCEEDED') {
        const results = statusResponse.data?.output?.results;
        if (results && results.video_url) {
          const videoUrl = results.video_url;
          console.log('[VideoService] Video generation succeeded, url:', videoUrl);
          return { videoUrl };
        }
        throw { code: 'API_ERROR', message: '视频生成成功但无视频URL' };
      }

      if (taskStatus === 'FAILED') {
        const errorMsg = statusResponse.data?.output?.message || '视频生成失败';
        throw { code: 'API_ERROR', message: errorMsg };
      }

      if (taskStatus === 'PENDING' || taskStatus === 'RUNNING') {
        continue;
      }
    }

    throw { code: 'API_TIMEOUT', message: '视频生成超时，请稍后再试' };

  } catch (error: any) {
    console.error('[VideoService] Error:', error.message || JSON.stringify(error));

    if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
      throw { code: 'API_TIMEOUT', message: '百炼 API 超时' };
    }

    if (error.response?.status === 403) {
      const msg = error.response?.data?.message || '';
      if (msg.includes('synchronous calls')) {
        throw { code: 'API_PERMISSION', message: '您的API Key不支持异步视频调用，请开通相应权限' };
      }
    }

    if (error.response?.status === 429) {
      throw { code: 'API_RATE_LIMIT', message: '百炼 API 限流，请稍后再试' };
    }

    if (error.code && error.message) {
      throw error;
    }

    throw { code: 'INTERNAL_ERROR', message: '视频生成失败' };
  }
}

const POLL_INTERVAL_ANIMATE = 15000;  // 15秒轮询间隔
const MAX_POLL_ATTEMPTS_ANIMATE = 120; // 最多轮询120次（约30分钟）

export async function animateImage(params: AnimateImageParams): Promise<VideoResult> {
  console.log('[VideoService] Starting animate image generation');

  try {
    // Step 1: 上传文件到 OSS
    console.log('[VideoService] Step 1: Uploading files to OSS...');
    const firstFramePath = getFilePath(params.firstFrame);
    const firstFrameOss = await ossService.uploadFileAndGetUrl(firstFramePath, 'wan2.7-i2v');

    const media: { type: string; url: string }[] = [
      { type: 'first_frame', url: firstFrameOss.ossUrl }
    ];

    let lastFrameOss = null;
    if (params.lastFrame) {
      const lastFramePath = getFilePath(params.lastFrame);
      lastFrameOss = await ossService.uploadFileAndGetUrl(lastFramePath, 'wan2.7-i2v');
      media.push({ type: 'last_frame', url: lastFrameOss.ossUrl });
    }

    let audioOss = null;
    if (params.audio) {
      const audioPath = getFilePath(params.audio);
      audioOss = await ossService.uploadFileAndGetUrl(audioPath, 'wan2.7-i2v');
      media.push({ type: 'driving_audio', url: audioOss.ossUrl });
    }

    console.log('[VideoService] media:', JSON.stringify(media));

    // Step 2: 提交任务
    console.log('[VideoService] Step 2: Submitting animate task...');

    // 构建 input 对象，仅在有值时包含 prompt 和 negative_prompt
    const input: Record<string, any> = { media };
    if (params.prompt && params.prompt.trim()) {
      input.prompt = params.prompt.trim();
    }
    if (params.negativePrompt && params.negativePrompt.trim()) {
      input.negative_prompt = params.negativePrompt.trim();
    }

    const submitResponse = await axios.post(
      `${BASE_URL}/api/v1/services/aigc/video-generation/video-synthesis`,
      {
        model: 'wan2.7-i2v-2026-04-25',
        input,
        parameters: {
          resolution: params.resolution || '1080P',
          duration: params.duration || 5,
          prompt_extend: params.promptExtend !== false,
          watermark: params.watermark !== false,
          seed: params.seed
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${config.dashscopeApiKey}`,
          'Content-Type': 'application/json',
          'X-DashScope-Async': 'enable',
          'X-DashScope-OssResourceResolve': 'enable'
        },
        timeout: 30000
      }
    );

    const taskId = submitResponse.data?.output?.task_id;
    if (!taskId) {
      console.error('[VideoService] Submit response:', JSON.stringify(submitResponse.data));
      throw { code: 'API_ERROR', message: '照片动起来任务提交失败，未获取到task_id' };
    }
    console.log('[VideoService] Task submitted, taskId:', taskId);

    // Step 3: 轮询状态
    console.log('[VideoService] Step 3: Polling task status...');
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS_ANIMATE; attempt++) {
      await sleep(POLL_INTERVAL_ANIMATE);

      const statusResponse = await axios.get(
        `${BASE_URL}/api/v1/tasks/${taskId}`,
        {
          headers: {
            'Authorization': `Bearer ${config.dashscopeApiKey}`
          },
          timeout: 10000
        }
      );

      const taskStatus = statusResponse.data?.output?.task_status;
      console.log(`[VideoService] Poll attempt ${attempt + 1}, status:`, taskStatus);

      if (taskStatus === 'SUCCEEDED') {
        const output = statusResponse.data?.output;
        const videoUrl = output?.video_url || output?.results?.video_url;
        if (videoUrl) {
          console.log('[VideoService] Animate succeeded, url:', videoUrl);
          return { videoUrl };
        }
        console.error('[VideoService] Animate output:', JSON.stringify(output));
        throw { code: 'API_ERROR', message: '照片动起来成功但无视频URL' };
      }

      if (taskStatus === 'FAILED') {
        const errorMsg = statusResponse.data?.output?.message || '照片动起来失败';
        throw { code: 'API_ERROR', message: errorMsg };
      }

      if (taskStatus === 'PENDING' || taskStatus === 'RUNNING') {
        continue;
      }
    }

    throw { code: 'API_TIMEOUT', message: '照片动起来生成超时，请稍后再试' };

  } catch (error: any) {
    console.error('[VideoService] Animate error:', error.message || JSON.stringify(error));

    if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
      throw { code: 'API_TIMEOUT', message: '百炼 API 超时' };
    }

    if (error.response?.status === 403) {
      const msg = error.response?.data?.message || '';
      if (msg.includes('synchronous calls')) {
        throw { code: 'API_PERMISSION', message: '您的API Key不支持异步视频调用，请开通相应权限' };
      }
    }

    if (error.response?.status === 429) {
      throw { code: 'API_RATE_LIMIT', message: '百炼 API 限流，请稍后再试' };
    }

    if (error.code && error.message) {
      throw error;
    }

    throw { code: 'INTERNAL_ERROR', message: '照片动起来生成失败' };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export const videoService = { generateVideo, animateImage };