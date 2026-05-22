import { Router } from 'express';
import { imageUpload } from '../middlewares/upload.js';
import { imageService } from '../services/imageService.js';
import { concurrency } from '../middlewares/concurrency.js';
const router = Router();
// POST /api/image/clothe-change - 换衣功能
router.post('/clothe-change', imageUpload.fields([
    { name: 'clothingImage', maxCount: 1 },
    { name: 'sceneImage', maxCount: 1 },
    { name: 'modelImage', maxCount: 1 },
]), async (req, res, next) => {
    // 并发控制获取槽位
    const allowed = concurrency.acquire(req, 'image');
    if (!allowed) {
        return res.status(429).json({
            error: {
                code: 'CONCURRENCY_LIMIT',
                message: '您当前有正在处理的任务，请稍后再试'
            }
        });
    }
    try {
        console.log('[Image] POST /clothe-change called');
        const files = req.files;
        const { prompt, resolution, aspectRatio, count, model, gender, age, clothingType } = req.body;
        // 验证必填文件
        if (!files.clothingImage?.[0] || !files.sceneImage?.[0] || !files.modelImage?.[0]) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：服装实拍图、场景参考图、模特图',
                    details: {}
                }
            });
        }
        // 调用服务处理
        const result = await imageService.generateImage({
            clothingImage: files.clothingImage[0],
            sceneImage: files.sceneImage[0],
            modelImage: files.modelImage[0],
            prompt: prompt || '',
            resolution,
            aspectRatio: aspectRatio || '16:9',
            count: parseInt(count) || 1,
            model,
            gender,
            age,
            clothingType,
        });
        res.json(result);
    }
    catch (error) {
        next(error);
    }
    finally {
        concurrency.release(req, 'image');
    }
});
export default router;
