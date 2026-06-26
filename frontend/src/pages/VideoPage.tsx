import { useRef, useState } from "react"
import { Download, FileVideo, ImagePlus, Loader2, Music, Sparkles, Upload, X } from "lucide-react"
import SideNav, { type NavItem } from "@/components/layout/SideNav"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select } from "@/components/ui/select"
import { getErrorMessage } from "@/lib/utils"
import { animateImage, generateVideo } from "@/services/api"
import { getPreviewMode } from "@/shared/previewMocks"
import { useSearchParams } from "react-router-dom"

type VideoMode = "motion" | "animate" | "batch"
type UploadKind = "image" | "video" | "audio"

interface OutputState {
  isGenerating: boolean
  progress: number
  result: string | null
  error: string | null
}

interface ImageMeta {
  width: number
  height: number
}

interface VideoMeta {
  width: number
  height: number
  duration: number
}

interface UploadSlotProps {
  label: string
  hint: string
  kind: UploadKind
  preview: string | null
  meta?: ImageMeta | VideoMeta | null
  fileName?: string
  inputRef: React.RefObject<HTMLInputElement | null>
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  onDrop: (event: React.DragEvent) => void
  onClear: () => void
}

const subNavItems: NavItem[] = [
  { id: "motion", label: "动作克隆", icon: "/nav-icons.svg#nav-motion" },
  { id: "animate", label: "照片动起来", icon: "/nav-icons.svg#nav-animate" },
  { id: "clothing-motion", label: "换衣动起来", icon: "/nav-icons.svg#nav-clothing-motion", path: "/video/clothing-motion" },
  { id: "batch", label: "批量视频", icon: "/nav-icons.svg#nav-batch" },
]

const modeCopy: Record<VideoMode, { title: string; description: string; action: string; empty: string }> = {
  motion: {
    title: "动作克隆",
    description: "上传模特图和动作参考视频，生成同款动作短视频。",
    action: "生成视频",
    empty: "上传模特图和动作视频后即可生成",
  },
  animate: {
    title: "照片动起来",
    description: "通过首帧、尾帧和可选音频，把静态图片生成动态视频。",
    action: "生成动态视频",
    empty: "上传首帧图片后即可生成动态视频",
  },
  batch: {
    title: "批量视频",
    description: "批量视频生产入口，适合多商品短视频统一处理。",
    action: "批量生成",
    empty: "批量视频能力将沿用当前生产台结构",
  },
}

const createOutputState = (): OutputState => ({
  isGenerating: false,
  progress: 0,
  result: null,
  error: null,
})

const createOutputStateByMode = (): Record<VideoMode, OutputState> => ({
  motion: createOutputState(),
  animate: createOutputState(),
  batch: createOutputState(),
})

function resizeImage(file: File, maxSize: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      let { width, height } = img

      // 计算缩放比例，确保最大边长不超过 maxSize
      if (width > maxSize || height > maxSize) {
        const ratio = Math.min(maxSize / width, maxSize / height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }

      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        reject(new Error("无法创建 canvas 上下文"))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)

      // 转换为 Blob（保持原格式）
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob)
          } else {
            reject(new Error("图片压缩失败"))
          }
        },
        file.type,
        0.95
      )
    }
    img.onerror = () => reject(new Error("无法读取图片文件"))
    img.src = URL.createObjectURL(file)
  })
}

async function validateImage(file: File): Promise<{ valid: boolean; error?: string; meta?: ImageMeta; processedFile?: File }> {
  return new Promise((resolve) => {
    if (!["image/jpeg", "image/png", "image/bmp", "image/webp"].includes(file.type)) {
      resolve({ valid: false, error: "仅支持 JPG、PNG、BMP、WEBP 格式" })
      return
    }

    if (file.size > 20 * 1024 * 1024) {
      resolve({ valid: false, error: "图片大小不能超过 20MB" })
      return
    }

    const img = new Image()
    img.onload = async () => {
      URL.revokeObjectURL(img.src)
      if (img.width < 200 || img.height < 200) {
        resolve({ valid: false, error: "图片最小边长需大于 200 像素" })
        return
      }

      // 如果最大边长超过 2048，自动压缩
      const maxSize = 2048
      if (img.width > maxSize || img.height > maxSize) {
        try {
          const resizedBlob = await resizeImage(file, maxSize)
          const processedFile = new File([resizedBlob], file.name, { type: file.type })
          const newWidth = img.width > img.height ? maxSize : Math.round((img.width / img.height) * maxSize)
          const newHeight = img.height > img.width ? maxSize : Math.round((img.height / img.width) * maxSize)
          resolve({ valid: true, meta: { width: newWidth, height: newHeight }, processedFile })
          return
        } catch {
          resolve({ valid: false, error: "图片自动压缩失败，请手动调整尺寸后重试" })
          return
        }
      }

      resolve({ valid: true, meta: { width: img.width, height: img.height } })
    }
    img.onerror = () => resolve({ valid: false, error: "无法读取图片文件" })
    img.src = URL.createObjectURL(file)
  })
}

function validateVideo(file: File): Promise<{ valid: boolean; error?: string; meta?: VideoMeta }> {
  return new Promise((resolve) => {
    if (!["video/mp4", "video/quicktime", "video/x-msvideo"].includes(file.type)) {
      resolve({ valid: false, error: "仅支持 MP4、AVI、MOV 格式" })
      return
    }

    if (file.size > 200 * 1024 * 1024) {
      resolve({ valid: false, error: "视频大小不能超过 200MB" })
      return
    }

    const video = document.createElement("video")
    video.preload = "metadata"
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src)
      if (video.duration < 2 || video.duration > 30) {
        resolve({ valid: false, error: "视频时长需在 2 到 30 秒之间" })
        return
      }
      const maxSize = 2048
      const minSize = 200
      if (video.videoWidth < minSize || video.videoHeight < minSize) {
        resolve({ valid: false, error: "视频最小边长需大于 200 像素" })
        return
      }
      if (video.videoWidth > maxSize || video.videoHeight > maxSize) {
        resolve({ valid: false, error: `视频最大边长不能超过 ${maxSize} 像素（当前：${video.videoWidth}x${video.videoHeight}）` })
        return
      }
      resolve({ valid: true, meta: { width: video.videoWidth, height: video.videoHeight, duration: video.duration } })
    }
    video.onerror = () => resolve({ valid: false, error: "无法读取视频文件" })
    video.src = URL.createObjectURL(file)
  })
}

function formatMeta(meta?: ImageMeta | VideoMeta | null) {
  if (!meta) return null
  if ("duration" in meta) return `${meta.width} x ${meta.height} · ${meta.duration.toFixed(1)} 秒`
  return `${meta.width} x ${meta.height}`
}

function UploadSlot({ label, hint, kind, preview, meta, fileName, inputRef, onChange, onDrop, onClear }: UploadSlotProps) {
  const Icon = kind === "audio" ? Music : kind === "video" ? FileVideo : ImagePlus
  const accept = kind === "audio" ? "audio/wav,audio/mp3,audio/mpeg" : kind === "video" ? "video/mp4,video/quicktime,video/x-msvideo" : "image/jpeg,image/png,image/bmp,image/webp"

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <Label className="text-sm font-medium text-white/82">{label}</Label>
        {preview && <span className="text-xs text-emerald-400">已上传</span>}
      </div>
      <div
        className="mt-2 cursor-pointer rounded-md border border-dashed border-white/16 bg-white/[0.03] p-4 transition-colors hover:border-[var(--color-accent)] hover:bg-white/[0.06]"
        onClick={() => inputRef.current?.click()}
        onDrop={onDrop}
        onDragOver={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {preview ? (
          <div className="grid min-h-32 grid-cols-[minmax(0,1fr)_40px] items-center gap-3">
            {kind === "video" ? (
              <video src={preview} className="mx-auto max-h-40 w-full rounded object-contain" />
            ) : kind === "audio" ? (
              <div className="flex min-h-24 items-center justify-center rounded bg-white/6 text-sm text-white/70">{fileName}</div>
            ) : (
              <img src={preview} alt={label} className="mx-auto max-h-40 w-full rounded object-contain" />
            )}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/70 transition-colors hover:bg-white/12 hover:text-white"
                title="重新上传"
                onClick={(event) => {
                  event.stopPropagation()
                  inputRef.current?.click()
                }}
              >
                <Upload className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/70 transition-colors hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200"
                title="删除"
                onClick={(event) => {
                  event.stopPropagation()
                  onClear()
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex min-h-32 flex-col items-center justify-center gap-3 text-center">
            <Icon className="h-8 w-8 text-white/50" />
            <p className="text-sm text-white/62">{hint}</p>
          </div>
        )}
      </div>
      {meta && <p className="mt-2 text-xs text-white/42">{formatMeta(meta)}</p>}
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        onChange={(event) => {
          onChange(event)
          event.currentTarget.value = ""
        }}
      />
    </section>
  )
}

export default function VideoPage() {
  const [searchParams] = useSearchParams()
  const previewMode = getPreviewMode(searchParams)
  const [activeSubNav, setActiveSubNav] = useState<VideoMode>("motion")
  const [modelPreview, setModelPreview] = useState<string | null>(null)
  const [videoPreview, setVideoPreview] = useState<string | null>(null)
  const [firstFramePreview, setFirstFramePreview] = useState<string | null>(null)
  const [lastFramePreview, setLastFramePreview] = useState<string | null>(null)
  const [audioPreview, setAudioPreview] = useState<string | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [firstFrameFile, setFirstFrameFile] = useState<File | null>(null)
  const [lastFrameFile, setLastFrameFile] = useState<File | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [modelMeta, setModelMeta] = useState<ImageMeta | null>(null)
  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null)
  const [firstFrameMeta, setFirstFrameMeta] = useState<ImageMeta | null>(null)
  const [lastFrameMeta, setLastFrameMeta] = useState<ImageMeta | null>(null)
  const [prompt, setPrompt] = useState("")
  const [negativePrompt, setNegativePrompt] = useState("")
  const [resolution, setResolution] = useState("1080P")
  const [duration, setDuration] = useState(5)
  const [promptExtend, setPromptExtend] = useState(false)
  const [watermark, setWatermark] = useState(false)
  const [outputsByMode, setOutputsByMode] = useState<Record<VideoMode, OutputState>>(createOutputStateByMode)
  const currentOutput = outputsByMode[activeSubNav]
  const displayIsGenerating = previewMode === "loading" || (!previewMode && currentOutput.isGenerating)
  const displayError = previewMode === "error" ? "预览错误：视频生成任务超时，请稍后重试。" : currentOutput.error
  const displayHasResult = previewMode === "results" || (!previewMode && !!currentOutput.result)

  const modelRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const firstFrameRef = useRef<HTMLInputElement>(null)
  const lastFrameRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLInputElement>(null)
  const copy = modeCopy[activeSubNav]

  const updateOutput = (mode: VideoMode, patch: Partial<OutputState>) => {
    setOutputsByMode((previous) => ({
      ...previous,
      [mode]: { ...previous[mode], ...patch },
    }))
  }

  const setCurrentError = (message: string | null) => {
    updateOutput(activeSubNav, { error: message })
  }

  const applyImage = async (file: File, setPreview: (value: string | null) => void, setFile: (value: File | null) => void, setMeta: (value: ImageMeta | null) => void) => {
    const validation = await validateImage(file)
    if (!validation.valid || !validation.meta) {
      setCurrentError(validation.error || "图片校验失败")
      return
    }
    setCurrentError(null)
    // 如果有处理后的文件，使用处理后的文件（例如自动压缩）
    const fileToUse = validation.processedFile || file
    setPreview(URL.createObjectURL(fileToUse))
    setFile(fileToUse)
    setMeta(validation.meta)
  }

  const applyVideo = async (file: File) => {
    const validation = await validateVideo(file)
    if (!validation.valid || !validation.meta) {
      setCurrentError(validation.error || "视频校验失败")
      return
    }
    setCurrentError(null)
    setVideoPreview(URL.createObjectURL(file))
    setVideoFile(file)
    setVideoMeta(validation.meta)
  }

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>, setPreview: (value: string | null) => void, setFile: (value: File | null) => void, setMeta: (value: ImageMeta | null) => void) => {
    const file = event.target.files?.[0]
    if (file) void applyImage(file, setPreview, setFile, setMeta)
  }

  const handleImageDrop = (event: React.DragEvent, setPreview: (value: string | null) => void, setFile: (value: File | null) => void, setMeta: (value: ImageMeta | null) => void) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer.files?.[0]
    if (file) void applyImage(file, setPreview, setFile, setMeta)
  }

  const handleVideoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void applyVideo(file)
  }

  const handleVideoDrop = (event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer.files?.[0]
    if (file) void applyVideo(file)
  }

  const handleAudioChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setCurrentError(null)
    setAudioPreview(URL.createObjectURL(file))
    setAudioFile(file)
  }

  const handleAudioDrop = (event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer.files?.[0]
    if (!file) return
    setCurrentError(null)
    setAudioPreview(URL.createObjectURL(file))
    setAudioFile(file)
  }

  const runWithProgress = async (task: () => Promise<{ videoUrl?: string }>) => {
    const mode = activeSubNav
    updateOutput(mode, { isGenerating: true, progress: 0, result: null, error: null })
    const interval = window.setInterval(() => {
      setOutputsByMode((previous) => ({
        ...previous,
        [mode]: {
          ...previous[mode],
          progress: Math.min(previous[mode].progress + 2, 90),
        },
      }))
    }, 1000)
    try {
      const data = await task()
      window.clearInterval(interval)
      updateOutput(mode, {
        progress: 100,
        result: data.videoUrl || null,
        error: data.videoUrl ? null : "未获取到生成视频",
      })
    } catch (err: unknown) {
      window.clearInterval(interval)
      updateOutput(mode, { error: getErrorMessage(err, "视频生成失败") })
    } finally {
      updateOutput(mode, { isGenerating: false })
    }
  }

  const handleGenerate = () => {
    if (activeSubNav === "batch") return

    if (activeSubNav === "animate") {
      if (!firstFrameFile) {
        setCurrentError("请上传首帧图片")
        return
      }
      void runWithProgress(() =>
        animateImage({
          firstFrame: firstFrameFile,
          lastFrame: lastFrameFile || undefined,
          audio: audioFile || undefined,
          prompt: prompt.trim() || undefined,
          negativePrompt: negativePrompt.trim() || undefined,
          resolution,
          duration,
          promptExtend,
          watermark,
        })
      )
      return
    }

    if (!modelFile || !videoFile) {
      setCurrentError("请上传模特图和动作参考视频")
      return
    }
    void runWithProgress(() => generateVideo({ modelImage: modelFile, motionReference: videoFile, prompt: prompt.trim() || undefined }))
  }

  const renderForm = () => {
    if (activeSubNav === "animate") {
      return (
        <>
          <UploadSlot label="首帧图片 *" hint="上传视频起始画面，支持 JPG / PNG / WEBP" kind="image" preview={firstFramePreview} meta={firstFrameMeta} inputRef={firstFrameRef} onChange={(event) => handleImageChange(event, setFirstFramePreview, setFirstFrameFile, setFirstFrameMeta)} onDrop={(event) => handleImageDrop(event, setFirstFramePreview, setFirstFrameFile, setFirstFrameMeta)} onClear={() => { setFirstFramePreview(null); setFirstFrameFile(null); setFirstFrameMeta(null) }} />
          <UploadSlot label="尾帧图片" hint="可选，上传视频结束画面" kind="image" preview={lastFramePreview} meta={lastFrameMeta} inputRef={lastFrameRef} onChange={(event) => handleImageChange(event, setLastFramePreview, setLastFrameFile, setLastFrameMeta)} onDrop={(event) => handleImageDrop(event, setLastFramePreview, setLastFrameFile, setLastFrameMeta)} onClear={() => { setLastFramePreview(null); setLastFrameFile(null); setLastFrameMeta(null) }} />
          <UploadSlot label="驱动音频" hint="可选，上传 WAV / MP3 音频" kind="audio" preview={audioPreview} fileName={audioFile?.name} inputRef={audioRef} onChange={handleAudioChange} onDrop={handleAudioDrop} onClear={() => { setAudioPreview(null); setAudioFile(null) }} />
          {renderPromptSettings(true)}
        </>
      )
    }

    if (activeSubNav === "batch") {
      return (
        <div className="rounded-md border border-white/12 bg-white/[0.04] p-5 text-sm leading-6 text-white/58">
          批量视频会复用当前生产台结构，后续可以加入商品队列、批量参数和任务进度列表。
        </div>
      )
    }

    return (
      <>
        <UploadSlot label="模特图 *" hint="上传正面清晰人物图，支持 JPG / PNG / WEBP" kind="image" preview={modelPreview} meta={modelMeta} inputRef={modelRef} onChange={(event) => handleImageChange(event, setModelPreview, setModelFile, setModelMeta)} onDrop={(event) => handleImageDrop(event, setModelPreview, setModelFile, setModelMeta)} onClear={() => { setModelPreview(null); setModelFile(null); setModelMeta(null) }} />
        <UploadSlot label="动作参考视频 *" hint="上传 MP4 / AVI / MOV，2-30 秒" kind="video" preview={videoPreview} meta={videoMeta} inputRef={videoRef} onChange={handleVideoChange} onDrop={handleVideoDrop} onClear={() => { setVideoPreview(null); setVideoFile(null); setVideoMeta(null) }} />
        {renderPromptSettings(false)}
      </>
    )
  }

  const renderPromptSettings = (withAnimateOptions: boolean) => (
    <>
      <section>
        <Label className="text-sm font-medium text-white/82">提示词</Label>
        <textarea
          className="mt-2 flex min-h-[96px] w-full resize-none rounded-md border border-white/12 bg-black/18 px-4 py-3 text-sm text-white shadow-sm placeholder:text-white/28 focus-visible:border-[var(--color-accent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-accent)]"
          placeholder={withAnimateOptions ? "描述希望的视频画面，如：镜头缓慢推进，光影柔和变化。注意：避免使用人物姓名、敏感词汇。" : "补充描述动作强度、镜头方向或画面风格。建议简洁，避免敏感词汇。"}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          maxLength={5000}
        />
      </section>
      {withAnimateOptions && (
        <>
          <section>
            <Label className="text-sm font-medium text-white/82">反向提示词</Label>
            <Input className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white placeholder:text-white/28" placeholder="描述不希望出现的画面" value={negativePrompt} onChange={(event) => setNegativePrompt(event.target.value)} maxLength={500} />
          </section>
          <section className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm font-medium text-white/82">分辨率</Label>
              <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={resolution} onChange={(event) => setResolution(event.target.value)}>
                <option value="720P">720P</option>
                <option value="1080P">1080P</option>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-medium text-white/82">时长</Label>
              <Input type="number" min={2} max={15} className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={duration} onChange={(event) => setDuration(Number(event.target.value) || 5)} />
            </div>
          </section>
          <section className="flex flex-wrap gap-4 text-sm text-white/70">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={promptExtend} onChange={(event) => setPromptExtend(event.target.checked)} />
              智能改写提示词
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={watermark} onChange={(event) => setWatermark(event.target.checked)} />
              添加水印
            </label>
          </section>
        </>
      )}
    </>
  )

  return (
    <div className="ff-dark-workspace flex h-screen overflow-hidden bg-[#16191d] pt-16 text-white">
      <SideNav items={subNavItems} activeId={activeSubNav} onChange={(id) => setActiveSubNav(id as VideoMode)} variant="dark" />

      <main className="flex flex-1 overflow-hidden border-t border-white/10">
        <section className="flex h-full w-[520px] flex-shrink-0 flex-col border-r border-white/10 bg-[#1a1d22]">
          <header className="flex-shrink-0 border-b border-white/10 px-6 py-5">
            <h1 className="text-xl font-semibold text-white">{copy.title}</h1>
            <p className="mt-1 text-sm leading-6 text-white/50">{copy.description}</p>
          </header>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">{renderForm()}</div>

          <footer className="flex-shrink-0 border-t border-white/10 bg-[#15181d] px-6 py-5">
            {displayError && (
              <Alert variant="destructive" className="mb-3 py-2">
                <AlertDescription className="text-sm">{displayError}</AlertDescription>
              </Alert>
            )}
            {displayIsGenerating && <Progress value={previewMode === "loading" ? 48 : currentOutput.progress} className="mb-3 h-1.5 rounded-full bg-white/10" />}
            <Button className="h-12 w-full rounded-md text-base font-medium" disabled={currentOutput.isGenerating || activeSubNav === "batch"} onClick={handleGenerate}>
              {currentOutput.isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  生成中... {Math.round(currentOutput.progress)}%
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {copy.action}
                </>
              )}
            </Button>
            <div className="mt-3 flex items-center justify-between text-xs text-white/42">
              <span>预计 3-8 分钟</span>
              <span>视频任务消耗较高</span>
            </div>
          </footer>
        </section>

        <section className="h-full flex-1 overflow-hidden bg-[#181b20] p-7">
          <div className="flex h-full max-w-[1120px] flex-col">
            <header className="mb-6 flex flex-shrink-0 items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-white">视频输出板</h2>
                <p className="mt-1 text-sm text-white/50">视频生成结果会在这里预览、下载和进入任务记录。</p>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                {displayHasResult && (
                  <span className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300">
                    已完成
                  </span>
                )}
                <span className="rounded-md bg-white/10 px-3 py-2 text-xs text-white/70">预览视图</span>
                <span className="rounded-md px-3 py-2 text-xs text-white/38">任务记录</span>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {!displayHasResult && !displayIsGenerating && !displayError && (
                <div className="flex h-full min-h-[420px] items-center justify-center text-center">
                  <div>
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/8 text-white/68 ring-1 ring-white/10">
                      <FileVideo className="h-7 w-7" />
                    </div>
                    <p className="text-base font-medium text-white">{copy.empty}</p>
                    <p className="mt-2 max-w-sm text-sm leading-6 text-white/46">视频任务完成后，会在这里显示播放器、下载入口和基础参数。</p>
                  </div>
                </div>
              )}

              {displayIsGenerating && (
                <div className="flex h-full min-h-[420px] items-center justify-center text-center">
                  <div>
                    <Loader2 className="mx-auto mb-4 h-9 w-9 animate-spin text-[var(--color-accent)]" />
                    <p className="text-base font-medium text-white">正在生成视频...</p>
                    <p className="mt-2 text-sm text-white/46">{Math.round(previewMode === "loading" ? 48 : currentOutput.progress)}%</p>
                  </div>
                </div>
              )}

              {displayError && !displayHasResult && !displayIsGenerating && (
                <div className="flex h-full min-h-[420px] items-center justify-center text-center">
                  <div className="max-w-sm">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-500/12 text-red-100 ring-1 ring-red-400/20">
                      <FileVideo className="h-7 w-7" />
                    </div>
                    <p className="text-base font-medium text-white">视频生成失败</p>
                    <p className="mt-2 text-sm leading-6 text-white/46">{displayError}</p>
                  </div>
                </div>
              )}

              {displayHasResult && (
                <div className="max-w-2xl rounded-md border border-white/12 bg-white/[0.04] p-4">
                  {previewMode === "results" ? (
                    <div className="flex aspect-video w-full items-center justify-center rounded-md bg-black text-white/60">
                      <div className="text-center">
                        <FileVideo className="mx-auto mb-3 h-10 w-10" />
                        <p className="text-sm">视频预览占位</p>
                      </div>
                    </div>
                  ) : (
                    <video src={currentOutput.result || undefined} controls className="w-full rounded-md bg-black" />
                  )}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-white/10 bg-[#111318] px-4 py-3">
                    <div className="min-w-0 max-w-md">
                      <p className="text-sm font-medium text-white">生成结果已完成</p>
                      <p className="mt-1 text-xs text-white/42">可直接下载或进入任务中心复用。</p>
                    </div>
                    <Button
                      className="h-10 shrink-0 rounded-md px-4"
                      onClick={() => {
                        const link = document.createElement("a")
                        if (!currentOutput.result) return
                        link.href = currentOutput.result
                        link.download = `生成视频_${Date.now()}.mp4`
                        link.click()
                      }}
                    >
                      <Download className="h-4 w-4" />
                      下载视频
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
