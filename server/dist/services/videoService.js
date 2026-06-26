import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { config } from '../config/index.js';
import { ossService } from './ossService.js';
const BASE_URL = 'https://dashscope.aliyuncs.com';
const POLL_INTERVAL = 10000; // 10秒轮询间隔
const MAX_POLL_ATTEMPTS = 60; // 最多轮询60次（约10分钟 - 防止卡死）
// 记录创建的临时文件以便清理
const createdTempFiles = [];
// 从文件对象获取文件路径（如果是内存存储，先写入临时文件）
function getFilePath(file) {
    if (file.path) {
        return file.path;
    }
    // memoryStorage: 将 buffer 写入临时文件
    const tmpDir = os.tmpdir();
    const tmpFile = path.join(tmpDir, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname || '.tmp')}`);
    fs.writeFileSync(tmpFile, file.buffer);
    createdTempFiles.push(tmpFile);
    console.log('[VideoService] Created temp file:', tmpFile);
    return tmpFile;
}
// 清理临时文件
function cleanupTempFiles(filePaths) {
    filePaths.forEach(filePath => {
        // 只清理我们创建的临时文件（在 os.tmpdir() 中的）
        if (filePath.startsWith(os.tmpdir()) && fs.existsSync(filePath)) {
            try {
                fs.unlinkSync(filePath);
                console.log('[VideoService] Cleaned up temp file:', filePath);
            }
            catch (err) {
                console.warn('[VideoService] Failed to cleanup temp file:', filePath, err);
            }
        }
    });
}
export async function generateVideo(params) {
    console.log('[VideoService] Starting video generation');
    const tempFiles = [];
    try {
        console.log('[VideoService] Model image:', params.modelImage.originalname, params.modelImage.size);
        console.log('[VideoService] Motion reference:', params.motionReference.originalname, params.motionReference.size);
        // 步骤1: 上传本地文件到 OSS 获取临时 URL
        console.log('[VideoService] Step 1: Uploading files to OSS...');
        const modelImagePath = getFilePath(params.modelImage);
        const videoReferencePath = getFilePath(params.motionReference);
        tempFiles.push(modelImagePath, videoReferencePath);
        // 并行上传两个文件
        const [modelOssResult, videoOssResult] = await Promise.all([
            ossService.uploadFileAndGetUrl(modelImagePath, 'wan2.2-animate-move'),
            ossService.uploadFileAndGetUrl(videoReferencePath, 'wan2.2-animate-move')
        ]);
        // 上传完成立即清理临时文件（不需要等到轮询结束）
        cleanupTempFiles(tempFiles);
        console.log('[VideoService] modelImage ossUrl:', modelOssResult.ossUrl);
        console.log('[VideoService] videoReference ossUrl:', videoOssResult.ossUrl);
        // 步骤2: 提交视频生成任务（异步）
        console.log('[VideoService] Step 2: Submitting video generation task...');
        const submitResponse = await axios.post(`${BASE_URL}/api/v1/services/aigc/image2video/video-synthesis`, {
            model: 'wan2.2-animate-move',
            input: {
                image_url: modelOssResult.ossUrl,
                video_url: videoOssResult.ossUrl,
                watermark: false
            },
            parameters: {
                mode: 'wan-std'
            }
        }, {
            headers: {
                'Authorization': `Bearer ${config.dashscopeApiKey}`,
                'Content-Type': 'application/json',
                'X-DashScope-Async': 'enable',
                'X-DashScope-OssResourceResolve': 'enable' // 使用 oss:// URL 时必须添加
            },
            timeout: 30000
        });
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
            const statusResponse = await axios.get(`${BASE_URL}/api/v1/tasks/${taskId}`, {
                headers: {
                    'Authorization': `Bearer ${config.dashscopeApiKey}`
                },
                timeout: 10000
            });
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
    }
    catch (error) {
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
        // 处理绿网内容审核错误
        const errorMsg = error.message || '';
        if (errorMsg.includes('Green net check') || errorMsg.includes('green net')) {
            if (errorMsg.includes('text') || errorMsg.includes('prompt')) {
                throw { code: 'CONTENT_CHECK_FAILED', message: '提示词包含敏感内容，请修改后重试。建议避免使用人物、政治、色情等相关描述。' };
            }
            if (errorMsg.includes('image') || errorMsg.includes('video')) {
                throw { code: 'CONTENT_CHECK_FAILED', message: '图片或视频内容未通过安全审核，请更换素材后重试。' };
            }
            throw { code: 'CONTENT_CHECK_FAILED', message: '内容未通过安全审核，请修改提示词或更换素材后重试。' };
        }
        if (error.code && error.message) {
            throw error;
        }
        throw { code: 'INTERNAL_ERROR', message: '视频生成失败' };
    }
}
const POLL_INTERVAL_ANIMATE = 15000; // 15秒轮询间隔
const MAX_POLL_ATTEMPTS_ANIMATE = 40; // 最多轮询40次（约10分钟 - 防止卡死）
export async function animateImage(params) {
    console.log('[VideoService] Starting animate image generation');
    const tempFiles = [];
    try {
        // Step 1: 上传文件到 OSS
        console.log('[VideoService] Step 1: Uploading files to OSS...');
        const firstFramePath = getFilePath(params.firstFrame);
        tempFiles.push(firstFramePath);
        const firstFrameOss = await ossService.uploadFileAndGetUrl(firstFramePath, 'wan2.7-i2v');
        const media = [
            { type: 'first_frame', url: firstFrameOss.ossUrl }
        ];
        let lastFrameOss = null;
        if (params.lastFrame) {
            const lastFramePath = getFilePath(params.lastFrame);
            tempFiles.push(lastFramePath);
            lastFrameOss = await ossService.uploadFileAndGetUrl(lastFramePath, 'wan2.7-i2v');
            media.push({ type: 'last_frame', url: lastFrameOss.ossUrl });
        }
        let audioOss = null;
        if (params.audio) {
            const audioPath = getFilePath(params.audio);
            tempFiles.push(audioPath);
            audioOss = await ossService.uploadFileAndGetUrl(audioPath, 'wan2.7-i2v');
            media.push({ type: 'driving_audio', url: audioOss.ossUrl });
        }
        console.log('[VideoService] media:', JSON.stringify(media));
        // 上传完成立即清理临时文件
        cleanupTempFiles(tempFiles);
        // Step 2: 提交任务
        console.log('[VideoService] Step 2: Submitting animate task...');
        // 构建 input 对象，仅在有值时包含 prompt 和 negative_prompt
        const input = { media };
        if (params.prompt && params.prompt.trim()) {
            input.prompt = params.prompt.trim();
        }
        if (params.negativePrompt && params.negativePrompt.trim()) {
            input.negative_prompt = params.negativePrompt.trim();
        }
        const submitResponse = await axios.post(`${BASE_URL}/api/v1/services/aigc/video-generation/video-synthesis`, {
            model: 'wan2.7-i2v-2026-04-25',
            input,
            parameters: {
                resolution: params.resolution || '1080P',
                duration: params.duration || 5,
                prompt_extend: params.promptExtend !== false,
                watermark: params.watermark !== false,
                seed: params.seed
            }
        }, {
            headers: {
                'Authorization': `Bearer ${config.dashscopeApiKey}`,
                'Content-Type': 'application/json',
                'X-DashScope-Async': 'enable',
                'X-DashScope-OssResourceResolve': 'enable'
            },
            timeout: 30000
        });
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
            const statusResponse = await axios.get(`${BASE_URL}/api/v1/tasks/${taskId}`, {
                headers: {
                    'Authorization': `Bearer ${config.dashscopeApiKey}`
                },
                timeout: 10000
            });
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
    }
    catch (error) {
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
        // 处理绿网内容审核错误
        const errorMsg = error.message || '';
        if (errorMsg.includes('Green net check') || errorMsg.includes('green net')) {
            if (errorMsg.includes('text') || errorMsg.includes('prompt')) {
                throw { code: 'CONTENT_CHECK_FAILED', message: '提示词包含敏感内容，请修改后重试。建议避免使用人物、政治、色情等相关描述。' };
            }
            if (errorMsg.includes('image') || errorMsg.includes('media')) {
                throw { code: 'CONTENT_CHECK_FAILED', message: '图片内容未通过安全审核，请更换图片后重试。' };
            }
            throw { code: 'CONTENT_CHECK_FAILED', message: '内容未通过安全审核，请修改提示词或更换图片后重试。' };
        }
        if (error.code && error.message) {
            throw error;
        }
        throw { code: 'INTERNAL_ERROR', message: '照片动起来生成失败' };
    }
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
export const videoService = { generateVideo, animateImage };
