import { Router } from 'express';
import { readdir } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const modelDirectory = path.resolve(__dirname, '../../public/models');
const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);

interface ModelCard {
  id: string;
  name: string;
  tags: string[];
  imageUrl: string;
}

function isAllowedImage(filename: string) {
  return allowedExtensions.has(path.extname(filename).toLowerCase());
}

function parseModelFile(filename: string): ModelCard {
  const extension = path.extname(filename);
  const basename = path.basename(filename, extension);
  const parts = basename.split('_').filter(Boolean);
  const name = parts[0] || basename;
  const tags = parts.length > 1 ? parts.slice(1) : [];
  const encodedFilename = encodeURIComponent(filename);

  return {
    id: encodedFilename,
    name,
    tags,
    imageUrl: `/api/models/files/${encodedFilename}`,
  };
}

router.get('/', async (_req, res) => {
  try {
    const entries = await readdir(modelDirectory, { withFileTypes: true });
    const models = entries
      .filter((entry) => entry.isFile() && isAllowedImage(entry.name))
      .map((entry) => parseModelFile(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

    res.json({ models });
  } catch (error: unknown) {
    const nodeError = error as NodeJS.ErrnoException | undefined;
    if (nodeError?.code === 'ENOENT') {
      res.json({ models: [] });
      return;
    }

    console.error('[Models] 读取模特库失败:', error);
    res.status(500).json({
      error: {
        code: 'MODEL_LIBRARY_READ_FAILED',
        message: '读取模特库失败',
      },
    });
  }
});

router.get('/files/:filename', (req, res) => {
  const filename = req.params.filename;

  if (!filename) {
    res.status(400).json({
      error: {
        code: 'INVALID_MODEL_FILENAME',
        message: '模特文件名无效',
      },
    });
    return;
  }

  const decodedFilename = decodeURIComponent(filename);

  if (
    decodedFilename.includes('/') ||
    decodedFilename.includes('\\') ||
    decodedFilename.split(/[/\\]/).some((segment) => segment === '..')
  ) {
    res.status(400).json({
      error: {
        code: 'INVALID_MODEL_FILENAME',
        message: '模特文件名无效',
      },
    });
    return;
  }

  if (!isAllowedImage(decodedFilename)) {
    res.status(400).json({
      error: {
        code: 'UNSUPPORTED_MODEL_IMAGE',
        message: '不支持的模特图片格式',
      },
    });
    return;
  }

  const filePath = path.resolve(modelDirectory, decodedFilename);
  const relativePath = path.relative(modelDirectory, filePath);

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    res.status(400).json({
      error: {
        code: 'INVALID_MODEL_PATH',
        message: '模特图片路径无效',
      },
    });
    return;
  }

  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) {
      res.status(404).json({
        error: {
          code: 'MODEL_IMAGE_NOT_FOUND',
          message: '模特图片不存在',
        },
      });
    }
  });
});

export default router;
