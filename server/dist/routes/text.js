import { Router } from 'express';
import multer from 'multer';
import { textService } from '../services/textService.js';
import { concurrency } from '../middlewares/concurrency.js';
const router = Router();
// 使用内存存储，文件存在 buffer 中供后续处理
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});
// POST /api/text/selling-points
router.post('/selling-points', upload.single('productImage'), async (req, res) => {
    // 并发控制获取槽位
    const allowed = concurrency.acquire(req, 'text');
    if (!allowed) {
        return res.status(429).json({
            error: {
                code: 'CONCURRENCY_LIMIT',
                message: '您当前有正在处理的任务，请稍后再试'
            }
        });
    }
    try {
        console.log('[Text] POST /selling-points called');
        const { productInfo, targetAudience, style } = req.body;
        const productImage = req.file;
        if (!productImage) {
            return res.status(400).json({
                error: {
                    code: 'INVALID_INPUT',
                    message: '请上传服装图片'
                }
            });
        }
        if (!productInfo) {
            return res.status(400).json({
                error: {
                    code: 'INVALID_INPUT',
                    message: '请提供产品信息'
                }
            });
        }
        const result = await textService.generateSellingPoints({
            productImage,
            productInfo,
            targetAudience,
            style
        });
        res.json(result);
    }
    catch (error) {
        console.error('[Text] Error:', error);
        const code = error.code || 'INTERNAL_ERROR';
        const message = error.message || '文案生成失败';
        return res.status(500).json({ error: { code, message } });
    }
    finally {
        concurrency.release(req, 'text');
    }
});
export default router;
