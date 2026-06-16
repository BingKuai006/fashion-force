import { useRef, useState } from "react"
import { Download, Expand, FileVideo, ImagePlus, Loader2, Play, Shirt, Sparkles, Upload, Wand2, X } from "lucide-react"
import SideNav, { type NavItem } from "@/components/layout/SideNav"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select } from "@/components/ui/select"
import { getErrorMessage } from "@/lib/utils"
import { animateImage, clothingMotion } from "@/services/api"
import { getPreviewMode, mockImageResults, mockManyImageResults } from "@/shared/previewMocks"
import { useSearchParams } from "react-router-dom"

interface ImageMeta {
  width: number
  height: number
  size: number
}

interface UploadSlotProps {
  label: string
  hint: string
  preview: string | null
  meta?: ImageMeta | null
  inputRef: React.RefObject<HTMLInputElement | null>
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  onDrop: (event: React.DragEvent) => void
  onClear: () => void
}

const subNavItems: NavItem[] = [
  { id: "motion", label: "动作克隆", icon: "/nav-icons.svg#nav-motion", path: "/video" },
  { id: "animate", label: "照片动起来", icon: "/nav-icons.svg#nav-animate", path: "/video?tab=animate" },
  { id: "clothing-motion", label: "换衣动起来", icon: "/nav-icons.svg#nav-clothing-motion" },
  { id: "batch", label: "批量视频", icon: "/nav-icons.svg#nav-batch", path: "/video?tab=batch" },
]

const genderOptions = ["女装", "男装"]
const clothingTypeOptions = ["上装", "下装", "套装", "连衣裙", "连体衣"]
const aspectRatios = ["1:1", "2:3", "3:4", "4:5", "9:16", "16:9"]
const counts = [1, 2, 4]

function validateImage(file: File): Promise<{ valid: boolean; error?: string; meta?: ImageMeta }> {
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
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      if (img.width < 200 || img.height < 200 || img.width > 4096 || img.height > 4096) {
        resolve({ valid: false, error: "图片分辨率需在 200x200 到 4096x4096 之间" })
        return
      }
      resolve({ valid: true, meta: { width: img.width, height: img.height, size: file.size } })
    }
    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      resolve({ valid: false, error: "无法读取图片文件" })
    }
    img.src = URL.createObjectURL(file)
  })
}

async function imageUrlToFile(url: string) {
  const response = url.startsWith("http")
    ? await fetch(`/api/download?url=${encodeURIComponent(url)}`)
    : await fetch(url)

  if (!response.ok) {
    throw new Error("首帧图片下载失败")
  }

  const blob = await response.blob()
  return new File([blob], "first_frame.png", { type: blob.type || "image/png" })
}

function UploadSlot({ label, hint, preview, meta, inputRef, onChange, onDrop, onClear }: UploadSlotProps) {
  return (
    <div className="rounded-md border border-white/10 bg-white/[0.04] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <Label className="text-sm font-medium text-white">{label}</Label>
        {preview && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-md p-1 text-white/45 transition hover:bg-white/10 hover:text-white"
            aria-label={`清除${label}`}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <button
        type="button"
        className="group flex min-h-40 w-full items-center justify-center overflow-hidden rounded-md border border-dashed border-white/16 bg-black/20 text-left transition hover:border-[#8b5cf6]/70 hover:bg-[#8b5cf6]/10"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
      >
        {preview ? (
          <img src={preview} alt={label} className="max-h-48 w-full object-contain" />
        ) : (
          <div className="flex flex-col items-center px-5 text-center text-white/50">
            <Upload className="mb-3 h-7 w-7 text-white/55 transition group-hover:text-white" />
            <span className="text-sm text-white/75">{hint}</span>
            <span className="mt-2 text-xs text-white/35">支持拖拽上传</span>
          </div>
        )}
      </button>
      {meta && (
        <p className="mt-2 text-xs text-white/40">
          {meta.width} x {meta.height} · {(meta.size / 1024 / 1024).toFixed(1)}MB
        </p>
      )}
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept="image/jpeg,image/png,image/bmp,image/webp"
        onChange={onChange}
      />
    </div>
  )
}

export default function ClothingMotionPage() {
  const [searchParams] = useSearchParams()
  const previewMode = getPreviewMode(searchParams)
  const clothingRef = useRef<HTMLInputElement>(null)
  const modelRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLInputElement>(null)

  const [clothingFile, setClothingFile] = useState<File | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)
  const [clothingPreview, setClothingPreview] = useState<string | null>(null)
  const [modelPreview, setModelPreview] = useState<string | null>(null)
  const [clothingMeta, setClothingMeta] = useState<ImageMeta | null>(null)
  const [modelMeta, setModelMeta] = useState<ImageMeta | null>(null)
  const [prompt, setPrompt] = useState("")
  const [gender, setGender] = useState("")
  const [clothingType, setClothingType] = useState("")
  const [aspectRatio, setAspectRatio] = useState("3:4")
  const [resolution, setResolution] = useState("1024*1024")
  const [count, setCount] = useState(2)
  const [model, setModel] = useState("qwen-image-edit-plus")

  const [imageResults, setImageResults] = useState<string[]>([])
  const [selectedFrame, setSelectedFrame] = useState<string | null>(null)
  const [isGeneratingImage, setIsGeneratingImage] = useState(false)
  const [imageProgress, setImageProgress] = useState(0)

  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [animatePrompt, setAnimatePrompt] = useState("")
  const [negativePrompt, setNegativePrompt] = useState("")
  const [videoResolution, setVideoResolution] = useState("1080P")
  const [duration, setDuration] = useState(5)
  const [promptExtend, setPromptExtend] = useState(true)
  const [watermark, setWatermark] = useState(false)
  const [videoResult, setVideoResult] = useState<string | null>(null)
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false)
  const [videoProgress, setVideoProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loadedFrames, setLoadedFrames] = useState<Record<string, boolean>>({})
  const [previewFrame, setPreviewFrame] = useState<string | null>(null)
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 })
  const previewDragRef = useRef<{ active: boolean; startX: number; startY: number; originX: number; originY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  })
  const previewShowsFrames = previewMode === "results" || previewMode === "many" || previewMode === "video-loading" || previewMode === "video-results"
  const previewImageResults = previewMode === "many" ? mockManyImageResults : previewShowsFrames ? mockImageResults : []
  const displayImageResults = previewImageResults.length ? previewImageResults : previewMode ? [] : imageResults
  const displaySelectedFrame = previewImageResults[0] || selectedFrame
  const displayIsGeneratingImage = previewMode === "loading" || (!previewMode && isGeneratingImage)
  const displayIsGeneratingVideo = previewMode === "video-loading" || (!previewMode && isGeneratingVideo)
  const displayHasVideoResult = previewMode === "video-results" || (!previewMode && !!videoResult)
  const displayError = previewMode === "error" ? "预览错误：换衣首帧生成失败，请检查服装图和模特图。" : error

  const resetPreviewTransform = () => {
    setPreviewZoom(1)
    setPreviewPan({ x: 0, y: 0 })
    previewDragRef.current.active = false
  }

  const openPreview = (url: string) => {
    resetPreviewTransform()
    setPreviewFrame(url)
  }

  const closePreview = () => {
    setPreviewFrame(null)
    resetPreviewTransform()
  }

  const adjustPreviewZoom = (nextZoom: number) => {
    const clampedZoom = Math.min(4, Math.max(0.5, nextZoom))
    setPreviewZoom(clampedZoom)
    if (clampedZoom <= 1) {
      setPreviewPan({ x: 0, y: 0 })
    }
  }

  const handlePreviewWheel = (event: React.WheelEvent) => {
    event.preventDefault()
    adjustPreviewZoom(previewZoom + (event.deltaY < 0 ? 0.15 : -0.15))
  }

  const handlePreviewPointerDown = (event: React.PointerEvent) => {
    if (previewZoom <= 1) return
    previewDragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      originX: previewPan.x,
      originY: previewPan.y,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePreviewPointerMove = (event: React.PointerEvent) => {
    const drag = previewDragRef.current
    if (!drag.active) return
    setPreviewPan({
      x: drag.originX + event.clientX - drag.startX,
      y: drag.originY + event.clientY - drag.startY,
    })
  }

  const handlePreviewPointerUp = (event: React.PointerEvent) => {
    previewDragRef.current.active = false
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const previewTransform = {
    transform: `translate3d(${previewPan.x}px, ${previewPan.y}px, 0) scale(${previewZoom})`,
    cursor: previewZoom > 1 ? "grab" : "zoom-in",
  }

  const handleImageFile = async (
    file: File,
    setFile: (file: File | null) => void,
    setPreview: (url: string | null) => void,
    setMeta: (meta: ImageMeta | null) => void
  ) => {
    const result = await validateImage(file)
    if (!result.valid || !result.meta) {
      setError(result.error || "图片校验失败")
      return
    }

    setError(null)
    setFile(file)
    setPreview(URL.createObjectURL(file))
    setMeta(result.meta)
  }

  const handleDrop = (
    event: React.DragEvent,
    setFile: (file: File | null) => void,
    setPreview: (url: string | null) => void,
    setMeta: (meta: ImageMeta | null) => void
  ) => {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file) {
      void handleImageFile(file, setFile, setPreview, setMeta)
    }
  }

  const generateClothingFrame = async () => {
    if (!clothingFile || !modelFile) {
      setError("请先上传服装图和模特图")
      return
    }

    setIsGeneratingImage(true)
    setImageProgress(0)
    setError(null)
    setImageResults([])
    setSelectedFrame(null)
    setVideoResult(null)
    setLoadedFrames({})

    const timer = window.setInterval(() => {
      setImageProgress((value) => Math.min(value + 3, 92))
    }, 500)

    try {
      const response = await clothingMotion({
        clothingImage: clothingFile,
        modelImage: modelFile,
        prompt: prompt.trim() || undefined,
        resolution,
        aspectRatio,
        count,
        model,
        gender: gender || undefined,
        clothingType: clothingType || undefined,
      })

      window.clearInterval(timer)
      setImageProgress(100)
      const images = response.images || []
      setImageResults(images)
      setSelectedFrame(images[0] || null)
      if (!images.length) {
        setError("未获取到换衣结果")
      }
    } catch (err: unknown) {
      window.clearInterval(timer)
      setError(getErrorMessage(err, "换衣生成失败"))
    } finally {
      setIsGeneratingImage(false)
    }
  }

  const generateVideo = async () => {
    if (!selectedFrame) {
      setError("请先选择一张换衣结果作为视频首帧")
      return
    }

    setIsGeneratingVideo(true)
    setVideoProgress(0)
    setError(null)
    setVideoResult(null)

    const timer = window.setInterval(() => {
      setVideoProgress((value) => Math.min(value + 2, 90))
    }, 1000)

    try {
      const firstFrame = await imageUrlToFile(selectedFrame)
      const response = await animateImage({
        firstFrame,
        audio: audioFile || undefined,
        prompt: animatePrompt.trim() || undefined,
        negativePrompt: negativePrompt.trim() || undefined,
        resolution: videoResolution,
        duration,
        promptExtend,
        watermark,
      })

      window.clearInterval(timer)
      setVideoProgress(100)
      setVideoResult(response.videoUrl)
    } catch (err: unknown) {
      window.clearInterval(timer)
      setError(getErrorMessage(err, "视频生成失败"))
    } finally {
      setIsGeneratingVideo(false)
    }
  }

  const clearClothing = () => {
    setClothingFile(null)
    setClothingPreview(null)
    setClothingMeta(null)
  }

  const clearModel = () => {
    setModelFile(null)
    setModelPreview(null)
    setModelMeta(null)
  }

  return (
    <div className="ff-dark-workspace flex h-screen overflow-hidden bg-[#101216] pt-16 text-white">
      <SideNav items={subNavItems} activeId="clothing-motion" onChange={() => {}} variant="dark" />

      <main className="flex min-w-0 flex-1 overflow-hidden">
        <section className="flex w-[clamp(440px,25vw,480px)] shrink-0 flex-col border-r border-white/10 bg-[#171a20]">
          <div className="border-b border-white/10 px-6 py-5">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#8b5cf6]/35 bg-[#8b5cf6]/12 px-3 py-1 text-xs text-[#c4b5fd]">
              <Sparkles className="h-3.5 w-3.5" />
              复合工作流
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">换衣动起来</h1>
            <p className="mt-2 text-sm leading-6 text-white/55">先生成可用的换衣首帧，再把服装展示转成商品短视频。</p>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="mb-5 grid grid-cols-2 gap-3">
              <div className="rounded-md border border-[#8b5cf6]/40 bg-[#8b5cf6]/12 p-3">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Shirt className="h-4 w-4 text-[#c4b5fd]" />
                  Step 1
                </div>
                <p className="mt-1 text-xs text-white/48">服装替换</p>
              </div>
              <div className="rounded-md border border-white/10 bg-white/[0.04] p-3">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Play className="h-4 w-4 text-white/60" />
                  Step 2
                </div>
                <p className="mt-1 text-xs text-white/48">首帧成片</p>
              </div>
            </div>

            <div className="space-y-4">
              <UploadSlot
                label="服装图"
                hint="上传商品平铺图或真人穿搭图"
                preview={clothingPreview}
                meta={clothingMeta}
                inputRef={clothingRef}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void handleImageFile(file, setClothingFile, setClothingPreview, setClothingMeta)
                }}
                onDrop={(event) => handleDrop(event, setClothingFile, setClothingPreview, setClothingMeta)}
                onClear={clearClothing}
              />

              <UploadSlot
                label="模特图"
                hint="上传目标模特或人台参考图"
                preview={modelPreview}
                meta={modelMeta}
                inputRef={modelRef}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void handleImageFile(file, setModelFile, setModelPreview, setModelMeta)
                }}
                onDrop={(event) => handleDrop(event, setModelFile, setModelPreview, setModelMeta)}
                onClear={clearModel}
              />
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <Label className="text-sm text-white/78">补充要求</Label>
                <textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  maxLength={500}
                  placeholder="例如：保持服装版型真实，模特自然站姿，棚拍白底"
                  className="mt-2 min-h-20 w-full resize-none rounded-md border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/28 focus:border-[#8b5cf6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm text-white/78">性别</Label>
                  <Select value={gender} onChange={(event) => setGender(event.target.value)} className="mt-2">
                    <option value="">自动识别</option>
                    {genderOptions.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label className="text-sm text-white/78">服装类型</Label>
                  <Select value={clothingType} onChange={(event) => setClothingType(event.target.value)} className="mt-2">
                    <option value="">自动识别</option>
                    {clothingTypeOptions.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-sm text-white/78">比例</Label>
                  <Select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)} className="mt-2">
                    {aspectRatios.map((ratio) => (
                      <option key={ratio} value={ratio}>{ratio}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label className="text-sm text-white/78">清晰度</Label>
                  <Select value={resolution} onChange={(event) => setResolution(event.target.value)} className="mt-2">
                    <option value="720*720">720p</option>
                    <option value="1024*1024">1K</option>
                    <option value="2048*2048">2K</option>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm text-white/78">数量</Label>
                  <Select value={count} onChange={(event) => setCount(Number(event.target.value))} className="mt-2">
                    {counts.map((item) => (
                      <option key={item} value={item}>{item} 张</option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <Label className="text-sm text-white/78">图像模型</Label>
                <Select value={model} onChange={(event) => setModel(event.target.value)} className="mt-2">
                  <option value="qwen-image-edit-plus">qwen-image-edit-plus</option>
                  <option value="qwen-image-2.0">qwen-image-2.0</option>
                  <option value="qwen-image-2.0-pro">qwen-image-2.0-pro</option>
                  <option value="gpt-image-2-all">GPT-Image-2-All</option>
                  <option value="gpt-image-2-vip">GPT-Image-2-VIP</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 p-6">
            {displayIsGeneratingImage && <Progress value={previewMode === "loading" ? 56 : imageProgress} className="mb-4 h-1.5 bg-white/10" />}
            <Button
              className="h-11 w-full rounded-md bg-[#7c3aed] text-sm font-semibold hover:bg-[#6d28d9]"
              disabled={isGeneratingImage || !clothingFile || !modelFile}
              onClick={generateClothingFrame}
            >
              {isGeneratingImage ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
              {isGeneratingImage ? `生成首帧中 ${Math.round(imageProgress)}%` : "生成换衣首帧"}
            </Button>
          </div>
        </section>

        <section className="flex w-[clamp(300px,17vw,320px)] shrink-0 flex-col border-r border-white/10 bg-[#15181d]">
          <div className="border-b border-white/10 px-6 py-5">
            <h2 className="text-lg font-semibold">视频参数</h2>
            <p className="mt-2 text-sm text-white/50">选择右侧首帧结果后，设置动作、节奏和输出规格。</p>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="rounded-md border border-white/10 bg-white/[0.04] p-4">
              <Label className="text-sm text-white/78">已选首帧</Label>
              <div className="mt-3 flex min-h-56 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-black/25">
                {displaySelectedFrame ? (
                  <img src={displaySelectedFrame} alt="已选首帧" className="max-h-64 w-full object-contain" />
                ) : (
                  <div className="px-8 text-center text-sm text-white/42">
                    <ImagePlus className="mx-auto mb-3 h-8 w-8 text-white/38" />
                    先在右侧选择一张换衣结果
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-md border border-white/10 bg-white/[0.04] p-4">
              <Label className="text-sm text-white/78">驱动音频</Label>
              <button
                type="button"
                onClick={() => audioRef.current?.click()}
                className="mt-3 flex min-h-20 w-full items-center justify-center rounded-md border border-dashed border-white/16 bg-black/20 px-4 text-sm text-white/55 transition hover:border-[#8b5cf6]/70 hover:bg-[#8b5cf6]/10"
              >
                {audioFile ? audioFile.name : "可选上传 WAV / MP3"}
              </button>
              <input
                ref={audioRef}
                type="file"
                className="hidden"
                accept="audio/wav,audio/mp3,audio/mpeg"
                onChange={(event) => setAudioFile(event.target.files?.[0] || null)}
              />
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <Label className="text-sm text-white/78">动作描述</Label>
                <textarea
                  value={animatePrompt}
                  onChange={(event) => setAnimatePrompt(event.target.value)}
                  maxLength={1000}
                  placeholder="例如：模特轻微转身展示服装细节，镜头稳定，动作自然"
                  className="mt-2 min-h-24 w-full resize-none rounded-md border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/28 focus:border-[#8b5cf6]"
                />
              </div>

              <div>
                <Label className="text-sm text-white/78">反向提示词</Label>
                <Input
                  value={negativePrompt}
                  onChange={(event) => setNegativePrompt(event.target.value)}
                  placeholder="避免扭曲、手部错误、衣服变形"
                  className="mt-2 border-white/10 bg-black/20 text-white placeholder:text-white/28"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm text-white/78">分辨率</Label>
                  <Select value={videoResolution} onChange={(event) => setVideoResolution(event.target.value)} className="mt-2">
                    <option value="720P">720P</option>
                    <option value="1080P">1080P</option>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm text-white/78">时长</Label>
                  <Input
                    type="number"
                    min={2}
                    max={15}
                    value={duration}
                    onChange={(event) => setDuration(Number(event.target.value) || 5)}
                    className="mt-2 border-white/10 bg-black/20 text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-white/70">
                <input type="checkbox" checked={promptExtend} onChange={(event) => setPromptExtend(event.target.checked)} />
                智能改写提示词
              </label>
              <label className="flex items-center gap-2 text-sm text-white/70">
                <input type="checkbox" checked={watermark} onChange={(event) => setWatermark(event.target.checked)} />
                添加水印
              </label>
            </div>
          </div>

          <div className="border-t border-white/10 p-6">
            {isGeneratingVideo && <Progress value={videoProgress} className="mb-4 h-1.5 bg-white/10" />}
            <Button
              className="h-11 w-full rounded-md bg-white text-sm font-semibold text-[#111318] hover:bg-white/88"
              disabled={isGeneratingVideo || !selectedFrame}
              onClick={generateVideo}
            >
              {isGeneratingVideo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
              {isGeneratingVideo ? `生成视频中 ${Math.round(videoProgress)}%` : "生成动态视频"}
            </Button>
          </div>
        </section>

        <section className="flex min-w-0 flex-1 flex-col bg-[#111318]">
          <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
            <div>
              <h2 className="text-lg font-semibold">输出对比板</h2>
              <p className="mt-1 text-sm text-white/45">视频作为主结果，首帧图片作为生成依据和回退选择保留。</p>
            </div>
            <div className="rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/70">
              {displayHasVideoResult ? "视频已完成" : displayIsGeneratingVideo ? "视频生成中" : displaySelectedFrame ? "首帧已选择" : `${displayImageResults.length} 张结果`}
            </div>
          </div>

          {displayError && (
            <Alert className="mx-6 mt-5 border-red-500/25 bg-red-500/10 text-red-100">
              <AlertDescription>{displayError}</AlertDescription>
            </Alert>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <div className="flex h-full max-w-[1080px] flex-col gap-5">
              <div className="grid grid-cols-2 gap-3">
                <div className={`rounded-md border p-3 ${displayImageResults.length || displaySelectedFrame ? "border-emerald-400/30 bg-emerald-400/10" : "border-white/10 bg-white/[0.04]"}`}>
                  <div className="text-sm font-semibold text-white">Step 1 首帧</div>
                  <p className="mt-1 text-xs text-white/48">{displayIsGeneratingImage ? "生成中" : displayImageResults.length || displaySelectedFrame ? "已完成" : "待生成"}</p>
                </div>
                <div className={`rounded-md border p-3 ${displayHasVideoResult ? "border-emerald-400/30 bg-emerald-400/10" : displayIsGeneratingVideo ? "border-[#8b5cf6]/40 bg-[#8b5cf6]/12" : "border-white/10 bg-white/[0.04]"}`}>
                  <div className="text-sm font-semibold text-white">Step 2 视频</div>
                  <p className="mt-1 text-xs text-white/48">{displayHasVideoResult ? "已完成" : displayIsGeneratingVideo ? "生成中" : displaySelectedFrame ? "待生成" : "待选择首帧"}</p>
                </div>
              </div>

              <div className="min-h-[420px] flex-1 rounded-md border border-white/10 bg-white/[0.04] p-4">
                {displayHasVideoResult ? (
                  <div className="flex h-full flex-col gap-4">
                    {previewMode === "video-results" ? (
                      <div className="flex min-h-[300px] flex-1 items-center justify-center rounded-md bg-black text-white/60">
                        <div className="text-center">
                          <FileVideo className="mx-auto mb-3 h-12 w-12" />
                          <p className="text-base font-medium text-white/80">动态视频预览</p>
                          <p className="mt-2 text-sm text-white/42">这里会显示第二步生成的视频播放器</p>
                        </div>
                      </div>
                    ) : (
                      <video src={videoResult || undefined} controls className="min-h-[300px] flex-1 rounded-md bg-black object-contain" />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-white/10 bg-[#111318] px-4 py-3">
                      <div className="min-w-0 max-w-lg">
                        <p className="text-sm font-medium text-white">视频生成完成</p>
                        <p className="mt-1 text-xs text-white/42">首帧结果仍保留在下方，可重新选择后继续调整。</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          className="h-10 rounded-md bg-[#7c3aed] px-4 hover:bg-[#6d28d9]"
                          onClick={() => {
                            if (!videoResult) return
                            const link = document.createElement("a")
                            link.href = videoResult
                            link.download = `clothing-motion-${Date.now()}.mp4`
                            link.click()
                          }}
                        >
                          <Download className="mr-2 h-4 w-4" />
                          下载视频
                        </Button>
                        <Button className="h-10 rounded-md border border-white/12 bg-white/8 px-4 text-white hover:bg-white/12" onClick={() => setVideoResult(null)}>
                          继续调整
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : displayIsGeneratingVideo ? (
                  <div className="grid h-full gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                    <div className="rounded-md border border-white/10 bg-black/20 p-3">
                      {displaySelectedFrame && <img src={displaySelectedFrame} alt="视频首帧" className="h-full max-h-[320px] w-full rounded object-contain" />}
                    </div>
                    <div className="flex items-center justify-center text-center">
                      <div>
                        <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-[#8b5cf6]" />
                        <p className="text-base font-medium text-white">正在基于首帧生成动态视频</p>
                        <p className="mt-2 text-sm text-white/46">{Math.round(previewMode === "video-loading" ? 68 : videoProgress)}%</p>
                      </div>
                    </div>
                  </div>
                ) : displaySelectedFrame ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <button
                      type="button"
                      className="group flex aspect-[3/4] h-[min(52vh,420px)] max-h-full max-w-full appearance-none items-center justify-center overflow-hidden rounded-md border-0 bg-transparent p-0 [cursor:zoom-in]"
                      style={{ cursor: "zoom-in" }}
                      onClick={() => openPreview(displaySelectedFrame)}
                    >
                      <img src={displaySelectedFrame} alt="当前首帧" className="h-full w-full object-contain" />
                    </button>
                    <p className="mt-4 text-sm font-medium text-white">当前选中的首帧</p>
                    <p className="mt-1 text-xs text-white/42">设置视频参数后，点击左侧“生成动态视频”。</p>
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center text-center">
                    <div className="max-w-sm text-white/45">
                      {displayIsGeneratingImage ? (
                        <>
                          <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin text-[#8b5cf6]" />
                          <p className="text-white/75">正在生成换衣首帧</p>
                          <p className="mt-2 text-sm">{Math.round(previewMode === "loading" ? 56 : imageProgress)}%</p>
                        </>
                      ) : displayError ? (
                        <>
                          <ImagePlus className="mx-auto mb-4 h-10 w-10 text-red-100" />
                          <p className="text-white/75">换衣首帧生成失败</p>
                          <p className="mt-2 text-sm">{displayError}</p>
                        </>
                      ) : (
                        <>
                          <ImagePlus className="mx-auto mb-4 h-10 w-10" />
                          <p className="text-white/75">上传服装图和模特图后生成首帧</p>
                          <p className="mt-2 text-sm">首帧选定后会进入视频生产步骤。</p>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {displayImageResults.length > 0 && (
                <div className="mt-1 rounded-md border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-white">首帧结果</h3>
                      <p className="mt-1 text-xs text-white/42">这些图片会保留为视频生成依据，可随时重新选择。</p>
                    </div>
                    <span className="text-xs text-white/42">{displayImageResults.length} 张</span>
                  </div>
                  <div className="grid grid-cols-4 gap-3 xl:grid-cols-6">
                    {displayImageResults.map((url, index) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => setSelectedFrame(url)}
                        className={`group overflow-hidden rounded-md border bg-white/[0.04] text-left transition ${
                          displaySelectedFrame === url ? "border-[#8b5cf6] shadow-[0_0_0_1px_#8b5cf6]" : "border-white/10 hover:border-white/25"
                        }`}
                      >
                        <div className="relative flex aspect-[3/4] items-center justify-center bg-[#1b1e24]">
                            {!loadedFrames[url] && (
                              <div className="absolute inset-0 flex items-center justify-center bg-white/[0.04] text-xs text-white/42">
                                加载中
                              </div>
                            )}
                          <img
                            src={url}
                            alt={`换衣结果 ${index + 1}`}
                            className={`h-full w-full object-contain transition-opacity duration-200 ${loadedFrames[url] ? "opacity-100" : "opacity-0"}`}
                            onLoad={() => setLoadedFrames((previous) => ({ ...previous, [url]: true }))}
                          />
                          <button
                            type="button"
                            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-black/45 text-white/70 opacity-0 transition hover:bg-black/65 hover:text-white group-hover:opacity-100"
                            title="放大预览"
                            onClick={(event) => {
                              event.stopPropagation()
                              openPreview(url)
                            }}
                          >
                            <Expand className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="px-2 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-white">#{String(index + 1).padStart(2, "0")}</span>
                            <span className="text-xs text-emerald-300">{displaySelectedFrame === url ? "已选" : "选择"}</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {previewFrame && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-6" onClick={closePreview}>
          <div className="relative" onClick={(event) => event.stopPropagation()}>
            <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-md border border-white/12 bg-black/45 p-1">
              <button type="button" className="h-8 rounded px-3 text-sm text-white/78 transition-colors hover:bg-white/12 hover:text-white" onClick={() => adjustPreviewZoom(previewZoom - 0.25)}>-</button>
              <button type="button" className="h-8 rounded px-3 text-xs text-white/78 transition-colors hover:bg-white/12 hover:text-white" onClick={resetPreviewTransform}>{Math.round(previewZoom * 100)}%</button>
              <button type="button" className="h-8 rounded px-3 text-sm text-white/78 transition-colors hover:bg-white/12 hover:text-white" onClick={() => adjustPreviewZoom(previewZoom + 0.25)}>+</button>
            </div>
            <button
              type="button"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-black/45 text-white/78 transition-colors hover:bg-black/65 hover:text-white"
              title="关闭"
              onClick={closePreview}
            >
              <X className="h-4 w-4" />
            </button>
            <div
              className="flex max-h-[86vh] max-w-[88vw] items-center justify-center overflow-hidden"
              onWheel={handlePreviewWheel}
              onPointerDown={handlePreviewPointerDown}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={handlePreviewPointerUp}
              onPointerCancel={handlePreviewPointerUp}
            >
              <img src={previewFrame} alt="放大查看首帧" className="max-h-[86vh] max-w-[88vw] select-none object-contain transition-transform duration-75" draggable={false} style={previewTransform} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
