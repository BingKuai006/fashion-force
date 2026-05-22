import { Router } from 'express';
import axios from 'axios';
import imageRouter from './image.js';
import videoRouter from './video.js';
import textRouter from './text.js';
import modelsRouter from './models.js';
const router = Router();
// Health check
router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
});
// 图片下载代理（解决跨域 CORS 问题）
router.get('/download', async (req, res) => {
    const { url, filename } = req.query;
    if (!url || typeof url !== 'string') {
        return res.status(400).json({ error: { code: 'INVALID_URL', message: '缺少 url 参数' } });
    }
    try {
        const imageResponse = await axios.get(url, { responseType: 'arraybuffer' });
        const contentType = (typeof imageResponse.headers['content-type'] === 'string'
            ? imageResponse.headers['content-type']
            : 'image/png');
        const buffer = Buffer.from(imageResponse.data);
        // 强制下载头（文件名需要 RFC 5987 编码）
        let downloadFilename = `生成结果_${Date.now()}.png`;
        if (typeof filename === 'string' && filename.length > 0) {
            downloadFilename = filename;
        }
        // 编码文件名，兼容中文和特殊字符
        const encodedFilename = encodeURIComponent(downloadFilename);
        res.setHeader('Content-Disposition', `attachment; filename="${encodedFilename}"; filename*=UTF-8''${encodedFilename}`);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Length', buffer.length);
        res.send(buffer);
    }
    catch (error) {
        console.error('[Download] 代理失败:', error.message);
        res.status(502).json({ error: { code: 'DOWNLOAD_FAILED', message: '图片下载失败' } });
    }
});
// Mount sub-routes
router.use('/image', imageRouter);
router.use('/video', videoRouter);
router.use('/text', textRouter);
router.use('/models', modelsRouter);
export default router;
