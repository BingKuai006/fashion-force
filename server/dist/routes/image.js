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
        if (!files.clothingImage?.[0] || !files.modelImage?.[0]) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：服装实拍图、模特图',
                    details: {}
                }
            });
        }
        // sceneImage 为可选，未提供时使用 modelImage 代替
        const sceneImage = files.sceneImage?.[0] || files.modelImage[0];
        // 调用服务处理
        const result = await imageService.generateImage({
            clothingImage: files.clothingImage[0],
            sceneImage: sceneImage,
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
// POST /api/image/multi-clothe-change - 多件换衣功能
router.post('/multi-clothe-change', imageUpload.fields([
    { name: 'clothingImages', maxCount: 10 },
    { name: 'sceneImage', maxCount: 1 },
    { name: 'modelImage', maxCount: 1 },
]), async (req, res, next) => {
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
        console.log('[Image] POST /multi-clothe-change called');
        const files = req.files;
        const { prompt, resolution, aspectRatio, count, model, gender, age, clothingType, outfitStructure, clothingTypes } = req.body;
        // 解析 clothingTypes
        let parsedClothingTypes;
        if (clothingTypes) {
            try {
                parsedClothingTypes = JSON.parse(clothingTypes);
            }
            catch {
                parsedClothingTypes = undefined;
            }
        }
        const outfitStructureMap = {
            '上装和下装': 2,
            '内搭和外套': 2,
            '3件搭配': 3
        };
        const requiredClothingCount = outfitStructure ? (outfitStructureMap[outfitStructure] || 2) : 2;
        if (!files.clothingImages?.length || files.clothingImages.length < requiredClothingCount) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: `请上传${outfitStructure || '多件换衣'}所需的所有服装图片（至少${requiredClothingCount}件）`,
                    details: {}
                }
            });
        }
        if (!files.sceneImage?.[0] || !files.modelImage?.[0]) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：场景参考图、模特图',
                    details: {}
                }
            });
        }
        const result = await imageService.generateMultiImage({
            clothingImages: files.clothingImages,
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
            outfitStructure,
            clothingTypes: parsedClothingTypes,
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
// POST /api/image/upscale - 图像超分
router.post('/upscale', imageUpload.single('baseImage'), async (req, res, next) => {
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
        console.log('[Image] POST /upscale called');
        const file = req.file;
        const { upscaleFactor, n } = req.body;
        if (!file) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：baseImage',
                    details: {}
                }
            });
        }
        const result = await imageService.upscaleImage({
            baseImage: file,
            upscaleFactor: upscaleFactor ? parseInt(upscaleFactor) : 2,
            n: n ? parseInt(n) : 1,
            mode: req.body.mode,
            bgModel: req.body.bgModel,
            upscaleModel: req.body.upscaleModel,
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
// POST /api/image/pose-change - 同款换姿势
router.post('/pose-change', imageUpload.single('modelImage'), async (req, res, next) => {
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
        console.log('[Image] POST /pose-change called');
        const file = req.file;
        const { prompt, resolution, aspectRatio, count, model } = req.body;
        if (!file) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：modelImage',
                    details: {}
                }
            });
        }
        const result = await imageService.changePose({
            modelImage: file,
            prompt: prompt || '',
            resolution,
            aspectRatio: aspectRatio || '3:4',
            count: count ? parseInt(count) : 1,
            model,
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
// POST /api/image/color-change - 同款换色
router.post('/color-change', imageUpload.fields([
    { name: 'clothingImage', maxCount: 1 },
    { name: 'modelImage', maxCount: 1 },
]), async (req, res, next) => {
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
        console.log('[Image] POST /color-change called');
        const files = req.files;
        const { prompt, resolution, aspectRatio, count, model } = req.body;
        if (!files.clothingImage?.[0] || !files.modelImage?.[0]) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：衣服实拍图、模特图',
                    details: {}
                }
            });
        }
        const result = await imageService.changeColor({
            clothingImage: files.clothingImage[0],
            modelImage: files.modelImage[0],
            prompt: prompt || '',
            resolution,
            aspectRatio: aspectRatio || '3:4',
            count: count ? parseInt(count) : 1,
            model,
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
// POST /api/image/clothing-to-flat - 服装转平铺
router.post('/clothing-to-flat', imageUpload.single('modelImage'), async (req, res, next) => {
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
        console.log('[Image] POST /clothing-to-flat called');
        const file = req.file;
        const { prompt, resolution, aspectRatio, count, model, clothingType, gender } = req.body;
        if (!file) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：modelImage',
                    details: {}
                }
            });
        }
        const result = await imageService.clothingToFlat({
            modelImage: file,
            prompt: prompt || '',
            resolution,
            aspectRatio: aspectRatio || '1:1',
            count: count ? parseInt(count) : 1,
            model,
            clothingType,
            gender,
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
// POST /api/image/clothing-motion - 换衣动起来（换衣阶段，无背景）
router.post('/clothing-motion', imageUpload.fields([
    { name: 'clothingImage', maxCount: 1 },
    { name: 'modelImage', maxCount: 1 },
]), async (req, res, next) => {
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
        console.log('[Image] POST /clothing-motion called');
        const files = req.files;
        const { prompt, resolution, aspectRatio, count, model, gender, clothingType } = req.body;
        if (!files.clothingImage?.[0] || !files.modelImage?.[0]) {
            return res.status(400).json({
                error: {
                    code: 'MISSING_REQUIRED_FIELDS',
                    message: '缺少必填图片字段：服装实拍图、模特图',
                    details: {}
                }
            });
        }
        const result = await imageService.clothingMotion({
            clothingImage: files.clothingImage[0],
            modelImage: files.modelImage[0],
            prompt: prompt || '',
            resolution,
            aspectRatio: aspectRatio || '3:4',
            count: parseInt(count) || 1,
            model,
            gender,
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
