import { Router } from 'express';
import multer from 'multer';
import { videoService } from '../services/videoService.js';
import { concurrency } from '../middlewares/concurrency.js';
const router = Router();
// 使用 imageUpload 处理 modelImage，videoUpload 处理 motionReference
const upload = multer({ storage: multer.memoryStorage() });
// POST /api/video/motion-clone
router.post('/motion-clone', upload.fields([
    { name: 'modelImage', maxCount: 1 },
    { name: 'motionReference', maxCount: 1 }
]), async (req, res, next) => {
    // 并发控制获取槽位
    const allowed = concurrency.acquire(req, 'video');
    if (!allowed) {
        return res.status(429).json({
            error: {
                code: 'CONCURRENCY_LIMIT',
                message: '您当前有正在处理的任务，请稍后再试'
            }
        });
    }
    try {
        const files = req.files;
        const modelImage = files.modelImage?.[0];
        const motionReference = files.motionReference?.[0];
        if (!modelImage) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '请上传模特图' }
            });
        }
        if (!motionReference) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '请上传动作参考视频' }
            });
        }
        // 简单校验文件类型（内存存储，不需要复杂过滤）
        if (!modelImage.mimetype.startsWith('image/')) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '模特图格式不正确' }
            });
        }
        if (!motionReference.mimetype.startsWith('video/')) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '动作视频格式不正确' }
            });
        }
        const result = await videoService.generateVideo({
            modelImage,
            motionReference,
            prompt: req.body.prompt
        });
        res.json(result);
    }
    catch (error) {
        console.error('[Video] Error:', error);
        const code = error.code || 'INTERNAL_ERROR';
        const message = error.message || '视频生成失败';
        return res.status(500).json({ error: { code, message } });
    }
    finally {
        concurrency.release(req, 'video');
    }
});
// POST /api/video/animate
router.post('/animate', upload.fields([
    { name: 'firstFrame', maxCount: 1 },
    { name: 'lastFrame', maxCount: 1 },
    { name: 'audio', maxCount: 1 }
]), async (req, res, next) => {
    const allowed = concurrency.acquire(req, 'video');
    if (!allowed) {
        return res.status(429).json({
            error: {
                code: 'CONCURRENCY_LIMIT',
                message: '您当前有正在处理的任务，请稍后再试'
            }
        });
    }
    try {
        const files = req.files;
        const firstFrame = files.firstFrame?.[0];
        const lastFrame = files.lastFrame?.[0];
        const audio = files.audio?.[0];
        if (!firstFrame) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '请上传首帧图片' }
            });
        }
        if (!firstFrame.mimetype.startsWith('image/')) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '首帧图片格式不正确' }
            });
        }
        if (lastFrame && !lastFrame.mimetype.startsWith('image/')) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '尾帧图片格式不正确' }
            });
        }
        if (audio && !audio.mimetype.startsWith('audio/')) {
            return res.status(400).json({
                error: { code: 'INVALID_INPUT', message: '音频格式不正确' }
            });
        }
        const result = await videoService.animateImage({
            firstFrame,
            lastFrame,
            audio,
            prompt: req.body.prompt,
            negativePrompt: req.body.negativePrompt,
            resolution: req.body.resolution,
            duration: req.body.duration ? parseInt(req.body.duration) : undefined,
            promptExtend: req.body.promptExtend === 'true' ? true : req.body.promptExtend === 'false' ? false : undefined,
            watermark: req.body.watermark === 'true' ? true : req.body.watermark === 'false' ? false : undefined,
            seed: req.body.seed ? parseInt(req.body.seed) : undefined
        });
        res.json(result);
    }
    catch (error) {
        console.error('[Video] Animate Error:', error);
        const code = error.code || 'INTERNAL_ERROR';
        const message = error.message || '照片动起来生成失败';
        return res.status(500).json({ error: { code, message } });
    }
    finally {
        concurrency.release(req, 'video');
    }
});
export default router;
