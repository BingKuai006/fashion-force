import dotenv from 'dotenv';
// 根据 NODE_ENV 加载对应的环境变量文件
const env = process.env.NODE_ENV || 'development';
dotenv.config({ path: `.env.${env}` });
console.log(`=========================================`);
console.log(`🚀 运行环境: ${env.toUpperCase()}`);
console.log(`📄 配置文件: .env.${env}`);
console.log(`=========================================`);
export const config = {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: env,
    // ========== 各功能默认配置 ==========
    image: {
        provider: process.env.IMAGE_PROVIDER || 'dashscope',
        model: process.env.IMAGE_MODEL || 'qwen-image-2.0-pro',
        enableNegativePrompt: process.env.IMAGE_ENABLE_NEGATIVE_PROMPT === 'true'
    },
    video: {
        provider: process.env.VIDEO_PROVIDER || 'dashscope',
        model: process.env.VIDEO_MODEL || 'wan2.2-animate-move'
    },
    text: {
        provider: process.env.TEXT_PROVIDER || 'dashscope',
        model: process.env.TEXT_MODEL || 'qwen3.6-plus'
    },
    // ========== 向后兼容：保留老字段，让现有代码继续工作 ==========
    dashscopeApiKey: process.env.DASHSCOPE_API_KEY_1 || process.env.DASHSCOPE_API_KEY || '',
    baseUrl: 'https://dashscope.aliyuncs.com'
};
// 启动时校验关键配置
if (!config.dashscopeApiKey && config.image.provider === 'dashscope') {
    console.warn('⚠️ [Config] 警告: 未配置 DASHSCOPE_API_KEY，图片功能可能无法正常工作');
}
