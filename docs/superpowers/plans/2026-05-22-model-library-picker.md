# 模特库选择功能 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在图片生成页的“模特图”上传区增加服务器模特库选择弹窗，选择后复用现有 `modelImage` 文件上传生成流程。

**Architecture:** 后端新增独立 `models` 路由，负责扫描 `server/public/models/`、解析文件名标签，并安全返回图片文件。前端在 `api.ts` 增加模特列表类型和请求函数，在 `ImagePage.tsx` 复用现有上传校验逻辑，把选中的服务器图片拉取为 Blob 后转成 File 写入 `modelFile`。

**Tech Stack:** Express 4 + TypeScript，React 19 + Vite，Tailwind CSS，现有 UI 组件 `Button`、`Dialog`、`Card`，Node `fs/promises` 和 `path`。

---

## File Structure

- Create: `server/src/routes/models.ts`
  - 独立处理 `GET /api/models` 和 `GET /api/models/files/:filename`。
  - 只访问 `server/public/models/` 下允许扩展名的图片。
  - 解析 `名称_标签1_标签2.png` 文件名。
- Modify: `server/src/routes/index.ts`
  - 挂载 `modelsRouter` 到 `/models`。
- Create: `server/public/models/.gitkeep`
  - 保留模特图库目录，实际图片由用户放入该目录。
- Modify: `frontend/src/services/api.ts`
  - 增加 `ModelCard` 类型和 `getModels()` 请求函数。
- Modify: `frontend/src/pages/ImagePage.tsx`
  - 增加模特库弹窗状态、加载逻辑、分类筛选、卡片 UI、选择后 Blob 转 File。
  - 扩展 `UploadZone`，允许在空状态中展示“选择模特”按钮。

---

### Task 1: 后端模特库路由

**Files:**
- Create: `server/src/routes/models.ts`
- Create: `server/public/models/.gitkeep`

- [ ] **Step 1: Create model library directory marker**

Create `server/public/models/.gitkeep` with empty content.

- [ ] **Step 2: Implement `server/src/routes/models.ts`**

Create `server/src/routes/models.ts` with this content:

```ts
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
  } catch (error: any) {
    if (error?.code === 'ENOENT') {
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

  if (!filename || filename.includes('/') || filename.includes('\\')) {
    res.status(400).json({
      error: {
        code: 'INVALID_MODEL_FILENAME',
        message: '模特文件名无效',
      },
    });
    return;
  }

  const decodedFilename = decodeURIComponent(filename);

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

  if (!filePath.startsWith(modelDirectory + path.sep)) {
    res.status(400).json({
      error: {
        code: 'INVALID_MODEL_PATH',
        message: '模特图片路径无效',
      },
    });
    return;
  }

  res.sendFile(filePath, (error) => {
    if (error) {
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
```

- [ ] **Step 3: Build server to verify route compiles before mounting**

Run:

```bash
npm --prefix server run build
```

Expected: TypeScript compile succeeds. The route is not mounted yet, but this catches syntax/type errors.

---

### Task 2: 挂载后端模特库接口

**Files:**
- Modify: `server/src/routes/index.ts`

- [ ] **Step 1: Add models router import**

In `server/src/routes/index.ts`, change the imports at the top from:

```ts
import imageRouter from './image.js';
import videoRouter from './video.js';
import textRouter from './text.js';
```

to:

```ts
import imageRouter from './image.js';
import videoRouter from './video.js';
import textRouter from './text.js';
import modelsRouter from './models.js';
```

- [ ] **Step 2: Mount models router**

In `server/src/routes/index.ts`, change the route mounts from:

```ts
router.use('/image', imageRouter);
router.use('/video', videoRouter);
router.use('/text', textRouter);
```

to:

```ts
router.use('/image', imageRouter);
router.use('/video', videoRouter);
router.use('/text', textRouter);
router.use('/models', modelsRouter);
```

- [ ] **Step 3: Build server**

Run:

```bash
npm --prefix server run build
```

Expected: TypeScript compile succeeds.

- [ ] **Step 4: Smoke-test empty model list**

Run the backend in one terminal:

```bash
npm --prefix server run dev
```

In another terminal, run:

```bash
curl http://localhost:3000/api/models
```

Expected response when no images are present:

```json
{"models":[]}
```

Stop the dev server after the smoke test.

---

### Task 3: 前端 API 类型和请求函数

**Files:**
- Modify: `frontend/src/services/api.ts`

- [ ] **Step 1: Add model card type and list API**

At the top of `frontend/src/services/api.ts`, after `const API_BASE = '/api'`, add:

```ts
export interface ModelCard {
  id: string
  name: string
  tags: string[]
  imageUrl: string
}

export async function getModels(): Promise<ModelCard[]> {
  const response = await axios.get<{ models: ModelCard[] }>(`${API_BASE}/models`)
  return response.data.models
}
```

The beginning of the file should look like:

```ts
import axios from 'axios'

const API_BASE = '/api'

export interface ModelCard {
  id: string
  name: string
  tags: string[]
  imageUrl: string
}

export async function getModels(): Promise<ModelCard[]> {
  const response = await axios.get<{ models: ModelCard[] }>(`${API_BASE}/models`)
  return response.data.models
}
```

- [ ] **Step 2: Build frontend**

Run:

```bash
npm --prefix frontend run build
```

Expected: TypeScript and Vite build succeed.

---

### Task 4: ImagePage state and UploadZone entry button

**Files:**
- Modify: `frontend/src/pages/ImagePage.tsx`

- [ ] **Step 1: Update imports**

Change the API import from:

```ts
import { generateImage, downloadImage } from "@/services/api"
```

to:

```ts
import { generateImage, downloadImage, getModels, type ModelCard } from "@/services/api"
```

Add these UI imports below the existing `Alert` import:

```ts
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Card } from "@/components/ui/card"
```

Change the lucide import from:

```ts
import { Trash2, Upload } from "lucide-react"
```

to:

```ts
import { X, Trash2, Upload, Users } from "lucide-react"
```

- [ ] **Step 2: Add model library state**

After the existing `resultsInfo` state line:

```ts
const [resultsInfo, setResultsInfo] = useState<(ImageInfo | null)[]>([])
```

add:

```ts
const [isModelLibraryOpen, setIsModelLibraryOpen] = useState(false)
const [modelLibrary, setModelLibrary] = useState<ModelCard[]>([])
const [modelLibraryLoading, setModelLibraryLoading] = useState(false)
const [modelLibraryError, setModelLibraryError] = useState<string | null>(null)
const [activeModelCategory, setActiveModelCategory] = useState('所有模特')
```

- [ ] **Step 3: Add model library loader**

After `clearUpload`, add:

```ts
const openModelLibrary = async () => {
  setIsModelLibraryOpen(true)
  setActiveModelCategory('所有模特')

  if (modelLibrary.length > 0) return

  setModelLibraryLoading(true)
  setModelLibraryError(null)

  try {
    const models = await getModels()
    setModelLibrary(models)
  } catch (err: any) {
    setModelLibraryError(err.response?.data?.error?.message || err.message || '模特库加载失败')
  } finally {
    setModelLibraryLoading(false)
  }
}
```

- [ ] **Step 4: Extend UploadZone props**

Change the `UploadZone` destructuring from:

```ts
onDrop,
onDragOver,
onClear
```

to:

```ts
onDrop,
onDragOver,
onClear,
onSelectModel
```

Change the props type from:

```ts
onClear?: () => void
```

to:

```ts
onClear?: () => void
onSelectModel?: () => void
```

- [ ] **Step 5: Replace empty UploadZone state with upload text and optional model button**

Replace this empty state:

```tsx
<span className="text-gray-500 text-sm">拖拽或点击上传 JPG/PNG，≤10MB</span>
```

with:

```tsx
<div className="flex min-h-40 flex-col items-center justify-center gap-3">
  <span className="text-gray-500 text-sm">拖拽或点击上传 JPG/PNG，≤10MB</span>
  {onSelectModel && (
    <button
      type="button"
      className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-600 hover:border-blue-300 hover:bg-blue-100 transition-colors"
      onClick={(e) => {
        e.stopPropagation()
        onSelectModel()
      }}
    >
      <Users className="w-4 h-4" />
      选择模特
    </button>
  )}
</div>
```

- [ ] **Step 6: Wire model upload zone to open the library**

In the “模特图 *” `UploadZone`, add:

```tsx
onSelectModel={openModelLibrary}
```

The model zone should include:

```tsx
<UploadZone
  label="模特图 *"
  preview={modelPreview}
  imageInfo={modelInfo}
  onChange={(e) => handleFileChange(e, setModelPreview, setModelFile, setModelInfo, 'modelImage')}
  onDrop={(e) => handleDrop(e, setModelPreview, setModelFile, setModelInfo)}
  onDragOver={handleDragOver}
  onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo)}
  onSelectModel={openModelLibrary}
/>
```

- [ ] **Step 7: Build frontend**

Run:

```bash
npm --prefix frontend run build
```

Expected: TypeScript and Vite build succeed.

---

### Task 5: 模特库弹窗和分类卡片 UI

**Files:**
- Modify: `frontend/src/pages/ImagePage.tsx`

- [ ] **Step 1: Add filtered model helper values**

Before `return (` in `ImagePage`, add:

```ts
const modelCategories = ['所有模特', '可爱活泼']
const filteredModelLibrary = activeModelCategory === '所有模特'
  ? modelLibrary
  : modelLibrary.filter(modelItem => modelItem.tags.includes(activeModelCategory))
const modelLibraryEmptyText = modelLibrary.length === 0
  ? '暂无可选模特，请将图片放入服务器模特目录'
  : `暂无${activeModelCategory}分类模特`
```

- [ ] **Step 2: Add model library dialog JSX**

Inside the top-level returned `<div className="h-[calc(100vh-64px)] ...">`, add this block before the left navigation sidebar comment:

```tsx
<Dialog open={isModelLibraryOpen} onOpenChange={setIsModelLibraryOpen}>
  <DialogContent className="w-[760px] max-w-[92vw] max-h-[82vh] overflow-hidden p-0">
    <DialogHeader className="border-b border-gray-100 px-5 py-4">
      <div className="flex items-center justify-between gap-4">
        <DialogTitle>选择模特</DialogTitle>
        <button
          type="button"
          className="w-8 h-8 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
          onClick={() => setIsModelLibraryOpen(false)}
          aria-label="关闭模特库"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </DialogHeader>

    <div className="px-5 pt-4">
      <div className="flex gap-2">
        {modelCategories.map(category => (
          <button
            key={category}
            type="button"
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeModelCategory === category
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
            onClick={() => setActiveModelCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>
    </div>

    <div className="max-h-[58vh] overflow-y-auto p-5">
      {modelLibraryLoading && (
        <div className="py-16 text-center text-sm text-gray-500">正在加载模特库...</div>
      )}

      {!modelLibraryLoading && modelLibraryError && (
        <div className="py-14 text-center">
          <p className="text-sm text-red-500 mb-4">{modelLibraryError}</p>
          <Button size="sm" onClick={openModelLibrary}>重试</Button>
        </div>
      )}

      {!modelLibraryLoading && !modelLibraryError && filteredModelLibrary.length === 0 && (
        <div className="py-16 text-center text-sm text-gray-400">{modelLibraryEmptyText}</div>
      )}

      {!modelLibraryLoading && !modelLibraryError && filteredModelLibrary.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {filteredModelLibrary.map(modelItem => (
            <Card
              key={modelItem.id}
              className="overflow-hidden cursor-pointer hover:-translate-y-0.5 hover:shadow-lg transition-all"
              onClick={() => handleSelectModel(modelItem)}
            >
              <div className="aspect-[3/4] bg-gray-50">
                <img
                  src={modelItem.imageUrl}
                  alt={modelItem.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3">
                <div className="font-medium text-sm text-gray-900 truncate">{modelItem.name}</div>
                {modelItem.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {modelItem.tags.map(tag => (
                      <span key={tag} className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] text-blue-600">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  </DialogContent>
</Dialog>
```

- [ ] **Step 3: Build frontend and observe expected failure**

Run:

```bash
npm --prefix frontend run build
```

Expected: FAIL because `handleSelectModel` is not defined yet. This confirms the dialog references the selection handler that Task 6 will add.

---

### Task 6: 选择服务器模特并转成 File

**Files:**
- Modify: `frontend/src/pages/ImagePage.tsx`

- [ ] **Step 1: Add selection handler**

After `openModelLibrary`, add:

```ts
const handleSelectModel = async (modelItem: ModelCard) => {
  try {
    setError(null)
    const response = await fetch(modelItem.imageUrl)

    if (!response.ok) {
      throw new Error('模特图片下载失败')
    }

    const blob = await response.blob()
    const extension = blob.type === 'image/png' ? 'png' : 'jpg'
    const file = new File([blob], `${modelItem.name}.${extension}`, {
      type: blob.type || 'image/jpeg',
    })
    const result = await validateImage(file)

    if (!result.valid || !result.info) {
      setError(result.error || '模特图片校验失败')
      return
    }

    setModelFile(file)
    setModelPreview(URL.createObjectURL(file))
    setModelInfo(result.info)
    setIsModelLibraryOpen(false)
  } catch (err: any) {
    setError(err.message || '选择模特失败')
  }
}
```

- [ ] **Step 2: Build frontend**

Run:

```bash
npm --prefix frontend run build
```

Expected: TypeScript and Vite build succeed.

---

### Task 7: End-to-end manual verification

**Files:**
- Use existing files from previous tasks.

- [ ] **Step 1: Add a local test model image**

Place a valid JPG or PNG image larger than `512x512` and smaller than `10MB` in:

```text
server/public/models/小雅_可爱活泼_女模_站姿.png
```

If no image is available, copy any valid local test image into that path.

- [ ] **Step 2: Start backend**

Run:

```bash
npm --prefix server run dev
```

Expected: server starts on port 3000.

- [ ] **Step 3: Verify model API returns parsed card**

Run:

```bash
curl http://localhost:3000/api/models
```

Expected response contains a model object with:

```json
{
  "name": "小雅",
  "tags": ["可爱活泼", "女模", "站姿"]
}
```

- [ ] **Step 4: Start frontend**

Run:

```bash
npm --prefix frontend run dev
```

Expected: Vite dev server starts.

- [ ] **Step 5: Verify browser flow**

Open the frontend in a browser and verify:

1. “模特图 *” empty upload zone shows “选择模特”。
2. Clicking “选择模特” opens the dialog.
3. “所有模特” shows the test model card.
4. “可爱活泼” shows the same card.
5. Clicking the card closes the dialog.
6. “模特图 *” preview shows the selected model.
7. Image info under the upload zone is populated.
8. The right-side “重新上传”和“删除” buttons still work.
9. Local upload and drag upload still work for the model zone.

- [ ] **Step 6: Verify empty category state**

Temporarily rename the image to remove the `可爱活泼` tag, for example:

```text
小雅_女模_站姿.png
```

Refresh the page, open the model dialog, click “可爱活泼”。

Expected: dialog shows:

```text
暂无可爱活泼分类模特
```

Rename the image back after verification.

- [ ] **Step 7: Final builds**

Run:

```bash
npm --prefix server run build
npm --prefix frontend run build
```

Expected: both builds succeed.

---

## Self-Review

- Spec coverage: The plan covers backend directory scanning, filename parsing, fixed categories, empty states, card UI, Blob-to-File selection, unchanged generation interface, and manual verification.
- Placeholder scan: No TBD/TODO/later placeholders remain.
- Type consistency: `ModelCard`, `getModels`, `modelLibrary`, `activeModelCategory`, `openModelLibrary`, and `handleSelectModel` names are consistent across tasks.
