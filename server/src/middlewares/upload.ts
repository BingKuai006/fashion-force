import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// ESM 下获取 __dirname 等效方式
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 确保 uploads 目录存在
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const imageFileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  console.log('[Upload] image file mimetype:', file.mimetype, 'originalname:', file.originalname);
  // 支持 image/ 开头的或常见图片扩展名
  if (file.mimetype.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(file.originalname)) {
    cb(null, true);
  } else {
    cb(new Error('仅支持图片文件'));
  }
};

const videoFileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  console.log('[Upload] field:', file.fieldname, 'mimetype:', file.mimetype, 'originalname:', file.originalname);
  // 临时跳过类型检查，直接通过
  cb(null, true);
};

// 图片上传限制 10MB
export const imageUpload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: imageFileFilter
});

// 视频上传限制 50MB
export const videoUpload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: videoFileFilter
});

// 通用上传（仅类型校验，大小由具体路由控制）
const genericStorage = multer.memoryStorage();
export const upload = multer({
  storage: genericStorage,
  limits: { fileSize: 100 * 1024 * 1024 }
});