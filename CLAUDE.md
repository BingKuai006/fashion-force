# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Fashion Force is an AI-powered content generation tool for e-commerce fashion sellers. It generates product images (clothing swap), videos (motion clone), and marketing copy using Alibaba's DashScope AI models.

## Commands

### Frontend (React + Vite)
```bash
cd frontend
npm run dev          # Start dev server
npm run build       # Production build
npm run lint        # Lint with ESLint
npm run preview     # Preview production build
```

### Backend (Express + TypeScript)
```bash
cd server
npm run dev          # Start dev server with hot reload (tsx watch)
npm run build        # Compile TypeScript to dist/
npm start            # Run production build (node dist/index.js)
```

### Infrastructure
```bash
# Start nginx reverse proxy (config in nginx.conf)
nginx -c /path/to/nginx.conf

# Or restart on Windows
nginx -s reload
```

## Architecture

### Request Flow
```
Browser → Nginx (:80) → /api/* → Backend (localhost:3000)
                         → /*     → Frontend dist (static files)
```

### AI Integration (Alibaba DashScope)
| Feature | Model | Endpoint | Method |
|---------|-------|----------|--------|
| Image generation | `qwen-image-edit-plus` | `/api/v1/services/aigc/multimodal-generation/generation` | Sync (axios) |
| Motion clone | `wan2.2-animate-move` | `/api/v1/services/aigc/image2video/video-synthesis` | Async polling |
| Text generation | `qwen3.6-plus` | `/compatible-mode/v1/chat/completions` | OpenAI SDK |

Base URL: `https://dashscope.aliyuncs.com`
Auth: `Authorization: Bearer $DASHSCOPE_API_KEY` (from system env)

### Concurrency Model
- Global: max 5 concurrent requests
- Per-user per-feature: max 1 pending request
- Video polling: 5s interval, max 60 attempts (~5 min timeout)

## Project Structure

```
FASHION_FORCE/
├── frontend/                    # React app (Vite)
│   ├── src/
│   │   ├── pages/              # Route pages: Home, Image, Video, Text
│   │   ├── components/         # UI components
│   │   ├── services/api.ts     # Axios calls to backend
│   │   └── lib/utils.ts        # Helpers (cn, etc.)
│   ├── public/images/carousel/ # 5 static carousel images for home
│   └── dist/                   # Production build output
│
├── server/                      # Express API
│   ├── src/
│   │   ├── routes/             # image.ts, video.ts, text.ts
│   │   ├── services/           # Business logic + AI API calls
│   │   ├── middlewares/         # upload.ts (multer), errorHandler.ts
│   │   └── config/              # Env config (PORT, DASHSCOPE_API_KEY)
│   └── uploads/                # Temp uploaded files
│
├── nginx.conf                   # Reverse proxy config
└── .sisyphus/plans/            # PRD documentation
```

## Key Conventions

### Language
All code, comments, and documentation use Simplified Chinese (based on AGENTS.md).

### API Design
- Base path: `/api`
- Routes: `/api/image/clothe-change`, `/api/video/motion-clone`, `/api/text/selling-points`
- All responses follow error format:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "中文错误描述",
    "details": {}
  }
}
```

### File Upload
- Backend uses multer for multipart/form-data
- Temp files stored in `server/uploads/`, cleaned daily
- Max sizes: images 10MB, videos 50MB

### Environment Variables
- `DASHSCOPE_API_KEY`: From system environment (not .env)
- `PORT`: Server port, defaults to 3000