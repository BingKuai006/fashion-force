import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { config } from '../config/index.js';
import { ossService } from './ossService.js';
// 从文件对象获取文件路径（如果是内存存储，先写入临时文件）
function getFilePath(file) {
    if (file.path) {
        return file.path;
    }
    const tmpDir = os.tmpdir();
    const tmpFile = path.join(tmpDir, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname || '.tmp')}`);
    fs.writeFileSync(tmpFile, file.buffer);
    console.log('[TextService] Created temp file:', tmpFile);
    return tmpFile;
}
// 清理临时文件
function cleanupTempFile(filePath) {
    if (filePath.startsWith(os.tmpdir()) && fs.existsSync(filePath)) {
        try {
            fs.unlinkSync(filePath);
            console.log('[TextService] Cleaned up temp file:', filePath);
        }
        catch (err) {
            console.warn('[TextService] Failed to cleanup temp file:', filePath, err);
        }
    }
}
const client = new OpenAI({
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: config.dashscopeApiKey,
    defaultHeaders: {
        'X-DashScope-OssResourceResolve': 'enable'
    }
});
// 视觉语言模型，支持图片输入
const TEXT_MODEL = 'qwen3-vl-plus';
export async function generateSellingPoints(params) {
    console.log('[TextService] Starting text generation');
    console.log('[TextService] Params:', {
        productInfo: params.productInfo,
        targetAudience: params.targetAudience,
        style: params.style,
        imageSize: params.productImage.size
    });
    try {
        // 步骤1: 上传图片到 OSS 获取临时 URL
        console.log('[TextService] Step 1: Uploading image to OSS...');
        const imagePath = getFilePath(params.productImage);
        const ossResult = await ossService.uploadFileAndGetUrl(imagePath, TEXT_MODEL);
        // 上传完成立即清理临时文件
        cleanupTempFile(imagePath);
        console.log('[TextService] Image uploaded, ossUrl:', ossResult.ossUrl);
        // 步骤2: 调用视觉语言模型生成卖点文案
        console.log('[TextService] Step 2: Calling qwen3-vl-plus model...');
        const completion = await client.chat.completions.create({
            model: TEXT_MODEL,
            messages: [
                {
                    role: 'system',
                    content: `你是一位资深电商文案专家。请根据产品图片和产品信息，为其生成适合电商平台销售的卖点文案。
                    要求：
                    1. 生成3-5个核心卖点
                    2. 每个卖点简洁有力，不超过50字
                    3. 突出产品优势，激发购买欲望
                    4. 语言专业但亲切，适合目标受众
                    5. 不需要开场白和结束语`
                },
                {
                    role: 'user',
                    content: [
                        {
                            type: 'image_url',
                            image_url: { url: ossResult.ossUrl }
                        },
                        {
                            type: 'text',
                            text: `产品信息：${params.productInfo}
                              ${params.targetAudience ? `目标受众：${params.targetAudience}` : ''}
                              ${params.style ? `文案风格：${params.style}` : ''}`
                        }
                    ]
                }
            ],
            max_tokens: 500,
            temperature: 0.7
        });
        const content = completion.choices[0]?.message?.content || '';
        console.log('[TextService] Generated content:', content);
        // 解析卖点（按行分割，过滤空行）
        const sellingPoints = content
            .split('\n')
            .map((line) => line.replace(/^[\d、\.\-\s]+/, '').trim())
            .filter((line) => line.length > 0 && line.length <= 50);
        console.log('[TextService] Parsed selling points count:', sellingPoints.length);
        return { sellingPoints };
    }
    catch (error) {
        console.error('[TextService] Error:', error.message || JSON.stringify(error));
        if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
            throw { code: 'API_TIMEOUT', message: '百炼 API 超时' };
        }
        if (error.status === 429 || error.response?.status === 429) {
            throw { code: 'API_RATE_LIMIT', message: '百炼 API 限流，请稍后再试' };
        }
        // 处理图片相关错误
        const errorMsg = error.response?.data?.message || error.message || '';
        if (errorMsg.includes('image') || errorMsg.includes('url') || errorMsg.includes('format')) {
            throw { code: 'INVALID_IMAGE', message: '图片格式或URL无效，请确保图片有效' };
        }
        throw { code: 'INTERNAL_ERROR', message: '文案生成失败' };
    }
}
export const textService = { generateSellingPoints };
