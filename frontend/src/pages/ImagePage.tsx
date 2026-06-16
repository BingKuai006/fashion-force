import { useRef, useState } from "react"
import { useLocation, useSearchParams } from "react-router-dom"
import { Download, Expand, ImagePlus, Loader2, Sparkles, Trash2, Upload, Users, X } from "lucide-react"
import SideNav from "@/components/layout/SideNav"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select } from "@/components/ui/select"
import { getErrorMessage } from "@/lib/utils"
import { changeColor, changePose, clothingToFlat, downloadImage, generateImage, generateMultiImage, getModels, upscaleImage as apiUpscaleImage, type ModelCard } from "@/services/api"
import { getPreviewMode, mockImageInfo, mockImageResults, mockManyImageResults } from "@/shared/previewMocks"
import { imageSubNavItems } from "@/shared/sideNavConfig"

type ImageMode = "clothing" | "color" | "flat" | "upscale" | "multi" | "pose" | "batch"
type UpscaleMode = "white_bg" | "upscale" | "white_bg_upscale"

interface ImageInfo {
  width: number
  height: number
  size: number
  type: string
}

interface OutputState {
  isGenerating: boolean
  progress: number
  results: string[]
  resultsInfo: (ImageInfo | null)[]
  error: string | null
}

interface UploadSlotProps {
  label: string
  hint?: string
  preview: string | null
  info: ImageInfo | null
  originLabel?: string | null
  error?: string | null
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  onDrop: (event: React.DragEvent) => void
  onClear?: () => void
  onSelectModel?: () => void
}

const modelOptions = [
  ["qwen-image-2.0", "qwen-image-2.0"],
  ["qwen-image-2.0-pro", "qwen-image-2.0-pro"],
  ["qwen-image-edit-plus", "qwen-image-edit-plus"],
  ["gpt-image-2-all", "GPT-Image-2-All"],
  ["gpt-image-2-vip", "GPT-Image-2-VIP"],
]

const aspectRatioOptions = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "9:16", "16:9", "21:9"]
const genderOptions = ["女装", "男装"]
const ageOptions = ["老人", "成人", "青少年", "大童", "中童", "小童", "幼童"]
const clothingTypeOptions = ["上装", "下装", "套装", "连体衣", "连衣裙"]
const upscaleModeOptions: Array<{ value: UpscaleMode; label: string; description: string }> = [
  { value: "white_bg", label: "白底处理", description: "保留主体，清理背景" },
  { value: "upscale", label: "高清超分", description: "提升清晰度，不改背景" },
  { value: "white_bg_upscale", label: "白底 + 超分", description: "一键输出上架图" },
]

const emptyOutputState = (): OutputState => ({
  isGenerating: false,
  progress: 0,
  results: [],
  resultsInfo: [],
  error: null,
})

const createOutputStateByMode = (): Record<ImageMode, OutputState> => ({
  clothing: emptyOutputState(),
  color: emptyOutputState(),
  flat: emptyOutputState(),
  upscale: emptyOutputState(),
  multi: emptyOutputState(),
  pose: emptyOutputState(),
  batch: emptyOutputState(),
})

const modeCopy: Record<ImageMode, { title: string; description: string; action: string; empty: string }> = {
  clothing: {
    title: "商品图生成",
    description: "上传服装、场景和模特素材，生成可直接上架的商品图。",
    action: "立即生成",
    empty: "上传素材后即可生成商品图",
  },
  color: {
    title: "同款换色",
    description: "保持款式和模特不变，快速生成同款不同颜色表现。",
    action: "开始换色",
    empty: "上传服装图和模特图后即可生成换色结果",
  },
  flat: {
    title: "服装转平铺",
    description: "将模特穿着图转为更适合商品列表和详情页的平铺素材。",
    action: "生成平铺图",
    empty: "上传模特图后即可生成平铺图",
  },
  upscale: {
    title: "白底超分",
    description: "对商品图进行放大、清晰化和白底质感优化。",
    action: "开始超分",
    empty: "上传图片后即可进行超分处理",
  },
  batch: {
    title: "批量出图",
    description: "批量商品图生产入口，适合多 SKU 素材统一处理。",
    action: "批量生成",
    empty: "批量能力将沿用当前生产台结构",
  },
  multi: {
    title: "多件换衣",
    description: "组合多件服装、模特和场景，一次生成完整搭配效果。",
    action: "生成搭配图",
    empty: "上传多件服装、场景和模特图后即可生成搭配图",
  },
  pose: {
    title: "同款换姿势",
    description: "保持人物与服装风格，生成不同姿势和构图版本。",
    action: "生成姿势图",
    empty: "上传模特图并描述姿势后即可生成",
  },
}

function resolveImageMode(tab: string | null, pathname: string): ImageMode {
  if (tab === "color" || pathname === "/image/color") return "color"
  if (tab === "upscale" || pathname === "/image/upscale") return "upscale"
  if (tab === "multi" || pathname === "/image/multi") return "multi"
  if (tab === "pose" || pathname === "/image/pose") return "pose"
  if (tab === "flat") return "flat"
  if (tab === "batch") return "batch"
  return "clothing"
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatAspectRatio(width: number, height: number) {
  const ratio = width / height
  if (Math.abs(ratio - 1) < 0.08) return "1:1"
  if (Math.abs(ratio - 3 / 4) < 0.08) return "3:4"
  if (Math.abs(ratio - 4 / 3) < 0.08) return "4:3"
  if (Math.abs(ratio - 9 / 16) < 0.08) return "9:16"
  if (Math.abs(ratio - 16 / 9) < 0.08) return "16:9"
  return ratio > 1 ? `${ratio.toFixed(2)} 横图` : `${ratio.toFixed(2)} 竖图`
}

function validateImage(file: File): Promise<{ valid: boolean; error?: string; info?: ImageInfo }> {
  return new Promise((resolve) => {
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      resolve({ valid: false, error: "仅支持 JPG / PNG 格式" })
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      resolve({ valid: false, error: "文件大小不能超过 10MB" })
      return
    }

    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      if (img.width < 512 || img.height < 512) {
        resolve({ valid: false, error: "图片尺寸至少需要 512 x 512" })
        return
      }

      if (img.width > 4096 || img.height > 4096) {
        resolve({ valid: false, error: "图片尺寸不能超过 4096 x 4096" })
        return
      }

      resolve({
        valid: true,
        info: { width: img.width, height: img.height, size: file.size, type: file.type },
      })
    }
    img.onerror = () => resolve({ valid: false, error: "图片读取失败，请重新上传" })
    img.src = URL.createObjectURL(file)
  })
}

function validateResultImage(url: string): Promise<{ info?: ImageInfo }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ info: { width: img.width, height: img.height, size: 0, type: "image/png" } })
    img.onerror = () => resolve({})
    img.src = url
  })
}

function UploadSlot({ label, hint = "拖拽或点击上传 JPG / PNG，最大 10MB", preview, info, originLabel, error, onChange, onDrop, onClear, onSelectModel }: UploadSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <Label className="text-sm font-medium text-white/82">{label}</Label>
        {preview && <span className="text-xs text-emerald-400">{originLabel ? `沿用自 ${originLabel}` : "已上传"}</span>}
      </div>
      {error && (
        <Alert variant="destructive" className="mt-2 rounded-md py-2">
          <AlertDescription className="text-sm">{error}</AlertDescription>
        </Alert>
      )}
      <div
        className="mt-2 cursor-pointer rounded-md border border-dashed border-white/16 bg-white/[0.03] p-3 transition-colors hover:border-[var(--color-accent)] hover:bg-white/[0.06]"
        onClick={() => inputRef.current?.click()}
        onDrop={onDrop}
        onDragOver={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {preview ? (
          <div className="grid min-h-36 grid-cols-[minmax(0,1fr)_40px] items-center gap-3">
            <img src={preview} alt={label} className="max-h-40 w-full rounded object-contain" />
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
              {onClear && (
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/70 transition-colors hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200"
                  title="删除"
                  onClick={(event) => {
                    event.stopPropagation()
                    onClear()
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-h-36 flex-col items-center justify-center gap-3 text-center">
            <ImagePlus className="h-8 w-8 text-white/50" />
            <div>
              <p className="text-sm text-white/70">{hint}</p>
              <p className="mt-1 text-xs text-white/38">建议使用清晰、无遮挡的商品素材</p>
            </div>
            {onSelectModel && (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/8 px-4 py-2 text-sm font-medium text-white/78 transition-colors hover:bg-white/12 hover:text-white"
                onClick={(event) => {
                  event.stopPropagation()
                  onSelectModel()
                }}
              >
                <Users className="h-4 w-4" />
                从模特库选择
              </button>
            )}
          </div>
        )}
      </div>
      {info && (
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-white/42">
          <span>{info.width} x {info.height}px</span>
          <span>{formatFileSize(info.size)}</span>
          <span>{info.type === "image/jpeg" ? "JPG" : "PNG"}</span>
          <span>{formatAspectRatio(info.width, info.height)}</span>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        onChange={(event) => {
          onChange(event)
          event.currentTarget.value = ""
        }}
      />
    </section>
  )
}

export default function ImagePage() {
  const [clothingPreview, setClothingPreview] = useState<string | null>(null)
  const [scenePreview, setScenePreview] = useState<string | null>(null)
  const [modelPreview, setModelPreview] = useState<string | null>(null)
  const [upscalePreview, setUpscalePreview] = useState<string | null>(null)
  const [secondClothingPreview, setSecondClothingPreview] = useState<string | null>(null)
  const [clothingFile, setClothingFile] = useState<File | null>(null)
  const [sceneFile, setSceneFile] = useState<File | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)
  const [upscaleFile, setUpscaleFile] = useState<File | null>(null)
  const [secondClothingFile, setSecondClothingFile] = useState<File | null>(null)
  const [clothingInfo, setClothingInfo] = useState<ImageInfo | null>(null)
  const [sceneInfo, setSceneInfo] = useState<ImageInfo | null>(null)
  const [modelInfo, setModelInfo] = useState<ImageInfo | null>(null)
  const [upscaleInfo, setUpscaleInfo] = useState<ImageInfo | null>(null)
  const [secondClothingInfo, setSecondClothingInfo] = useState<ImageInfo | null>(null)
  const [clothingOrigin, setClothingOrigin] = useState<ImageMode | null>(null)
  const [sceneOrigin, setSceneOrigin] = useState<ImageMode | null>(null)
  const [modelOrigin, setModelOrigin] = useState<ImageMode | null>(null)
  const [upscaleOrigin, setUpscaleOrigin] = useState<ImageMode | null>(null)
  const [secondClothingOrigin, setSecondClothingOrigin] = useState<ImageMode | null>(null)
  const [clothingError, setClothingError] = useState<string | null>(null)
  const [sceneError, setSceneError] = useState<string | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)
  const [upscaleError, setUpscaleError] = useState<string | null>(null)
  const [secondClothingError, setSecondClothingError] = useState<string | null>(null)
  const [classificationError, setClassificationError] = useState<string | null>(null)
  const [prompt, setPrompt] = useState("")
  const [model, setModel] = useState("qwen-image-edit-plus")
  const [resolution, setResolution] = useState("1024*1024")
  const [aspectRatio, setAspectRatio] = useState("3:4")
  const [count, setCount] = useState(1)
  const [upscaleFactor, setUpscaleFactor] = useState(2)
  const [upscaleCount, setUpscaleCount] = useState(1)
  const [upscaleMode, setUpscaleMode] = useState<UpscaleMode>("white_bg_upscale")
  const [bgModel, setBgModel] = useState("qwen-image-edit-plus")
  const [upscaleModel, setUpscaleModel] = useState("wanx2.1-imageedit")
  const [selectedGender, setSelectedGender] = useState<string | null>(null)
  const [selectedAge, setSelectedAge] = useState<string | null>(null)
  const [selectedClothingType, setSelectedClothingType] = useState<string | null>(null)
  const [outputsByMode, setOutputsByMode] = useState<Record<ImageMode, OutputState>>(createOutputStateByMode)
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 })
  const previewDragRef = useRef<{ active: boolean; startX: number; startY: number; originX: number; originY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  })
  const [isModelLibraryOpen, setIsModelLibraryOpen] = useState(false)
  const [modelLibrary, setModelLibrary] = useState<ModelCard[]>([])
  const [modelLibraryLoading, setModelLibraryLoading] = useState(false)
  const [modelLibraryError, setModelLibraryError] = useState<string | null>(null)

  const location = useLocation()
  const [searchParams] = useSearchParams()
  const activeSubNav = resolveImageMode(searchParams.get("tab"), location.pathname)
  const previewMode = getPreviewMode(searchParams)
  const currentOutput = outputsByMode[activeSubNav]
  const previewResults = previewMode === "many" ? mockManyImageResults : previewMode === "results" ? mockImageResults : []
  const displayResults = previewResults.length ? previewResults : previewMode ? [] : currentOutput.results
  const displayResultsInfo = previewResults.length ? previewResults.map(() => mockImageInfo) : previewMode ? [] : currentOutput.resultsInfo
  const displayIsGenerating = previewMode === "loading" || (!previewMode && currentOutput.isGenerating)
  const displayError = previewMode === "error" ? "预览错误：生成服务返回异常，请调整素材或稍后重试。" : currentOutput.error
  const copy = modeCopy[activeSubNav]
  const inheritedFrom = (origin: ImageMode | null) => origin && origin !== activeSubNav ? modeCopy[origin].title : null

  const updateOutput = (mode: ImageMode, patch: Partial<OutputState>) => {
    setOutputsByMode((previous) => ({
      ...previous,
      [mode]: { ...previous[mode], ...patch },
    }))
  }

  const setCurrentError = (message: string | null) => {
    updateOutput(activeSubNav, { error: message })
  }

  const applyImage = async (
    file: File,
    setPreview: (value: string | null) => void,
    setFile: (value: File | null) => void,
    setInfo: (value: ImageInfo | null) => void,
    setUploadError: (value: string | null) => void,
    setOrigin?: (value: ImageMode | null) => void
  ) => {
    const validation = await validateImage(file)
    if (!validation.valid || !validation.info) {
      setUploadError(validation.error || "图片校验失败")
      return
    }

    setUploadError(null)
    setPreview(URL.createObjectURL(file))
    setFile(file)
    setInfo(validation.info)
    setOrigin?.(activeSubNav)
  }

  const handleFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    setPreview: (value: string | null) => void,
    setFile: (value: File | null) => void,
    setInfo: (value: ImageInfo | null) => void,
    setUploadError: (value: string | null) => void,
    setOrigin?: (value: ImageMode | null) => void
  ) => {
    const file = event.target.files?.[0]
    if (file) void applyImage(file, setPreview, setFile, setInfo, setUploadError, setOrigin)
  }

  const handleDrop = (
    event: React.DragEvent,
    setPreview: (value: string | null) => void,
    setFile: (value: File | null) => void,
    setInfo: (value: ImageInfo | null) => void,
    setUploadError: (value: string | null) => void,
    setOrigin?: (value: ImageMode | null) => void
  ) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer.files?.[0]
    if (file) void applyImage(file, setPreview, setFile, setInfo, setUploadError, setOrigin)
  }

  const clearUpload = (setPreview: (value: string | null) => void, setFile: (value: File | null) => void, setInfo: (value: ImageInfo | null) => void, setOrigin?: (value: ImageMode | null) => void) => {
    setPreview(null)
    setFile(null)
    setInfo(null)
    setOrigin?.(null)
  }

  const resetPreviewTransform = () => {
    setPreviewZoom(1)
    setPreviewPan({ x: 0, y: 0 })
    previewDragRef.current.active = false
  }

  const openPreview = (url: string) => {
    resetPreviewTransform()
    setPreviewImage(url)
  }

  const closePreview = () => {
    setPreviewImage(null)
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

  const runWithProgress = async (task: () => Promise<{ images?: string[] }>) => {
    const mode = activeSubNav
    updateOutput(mode, { isGenerating: true, progress: 0, error: null, results: [], resultsInfo: [] })

    const interval = window.setInterval(() => {
      setOutputsByMode((previous) => ({
        ...previous,
        [mode]: {
          ...previous[mode],
          progress: Math.min(previous[mode].progress + 2, 90),
        },
      }))
    }, 500)
    try {
      const response = await task()
      window.clearInterval(interval)
      const images = response.images || []
      const infos = await Promise.all(images.map((url) => validateResultImage(url)))
      updateOutput(mode, {
        progress: 100,
        results: images,
        resultsInfo: infos.map((item) => item.info || null),
        error: images.length ? null : "未获取到生成结果",
      })
    } catch (err: unknown) {
      window.clearInterval(interval)
      updateOutput(mode, { error: getErrorMessage(err, "生成失败") })
    } finally {
      updateOutput(mode, { isGenerating: false })
    }
  }

  const handleGenerate = () => {
    if (activeSubNav === "upscale") {
      if (!upscaleFile) {
        setCurrentError("请上传需要超分的图片")
        return
      }
      void runWithProgress(() => apiUpscaleImage({
        baseImage: upscaleFile,
        mode: upscaleMode,
        upscaleFactor: upscaleMode === "white_bg" ? undefined : upscaleFactor,
        n: upscaleCount,
        bgModel: upscaleMode === "upscale" ? undefined : bgModel,
        upscaleModel: upscaleMode === "white_bg" ? undefined : upscaleModel,
      }))
      return
    }

    if (activeSubNav === "color") {
      if (!clothingFile || !modelFile) {
        setCurrentError("请上传服装图和模特图")
        return
      }
      void runWithProgress(() => changeColor({ clothingImage: clothingFile, modelImage: modelFile, prompt, resolution, aspectRatio, count, model }))
      return
    }

    if (activeSubNav === "flat") {
      if (!modelFile) {
        setCurrentError("请上传模特图")
        return
      }
      void runWithProgress(() => clothingToFlat({ modelImage: modelFile, prompt, resolution, aspectRatio, count, model, clothingType: selectedClothingType || undefined, gender: selectedGender || undefined }))
      return
    }

    if (activeSubNav === "pose") {
      if (!modelFile) {
        setCurrentError("请上传模特图")
        return
      }
      void runWithProgress(() => changePose({ modelImage: modelFile, prompt, resolution, aspectRatio, count, model }))
      return
    }

    if (activeSubNav === "multi") {
      const clothingImages = [clothingFile, secondClothingFile].filter((file): file is File => Boolean(file))
      if (clothingImages.length < 2 || !sceneFile || !modelFile) {
        setCurrentError("请上传至少 2 张服装图、场景图和模特图")
        return
      }
      if (!selectedGender || !selectedAge) {
        setClassificationError("请选择性别和年龄分类")
        return
      }
      setClassificationError(null)
      void runWithProgress(() =>
        generateMultiImage({
          clothingImages,
          sceneImage: sceneFile,
          modelImage: modelFile,
          prompt,
          resolution,
          aspectRatio,
          count,
          model,
          gender: selectedGender,
          age: selectedAge,
          outfitStructure: "上装和下装",
          clothingTypes: ["上装", "下装"],
        })
      )
      return
    }

    if (!clothingFile || !sceneFile || !modelFile) {
      setCurrentError("请上传服装图、场景图和模特图")
      return
    }
    if (!selectedGender || !selectedAge || !selectedClothingType) {
      setClassificationError("请选择完整分类：性别、年龄、服装类型")
      return
    }

    setClassificationError(null)
    void runWithProgress(() =>
      generateImage({
        clothingImage: clothingFile,
        sceneImage: sceneFile,
        modelImage: modelFile,
        prompt,
        resolution,
        aspectRatio,
        count,
        model,
        gender: selectedGender,
        age: selectedAge,
        clothingType: selectedClothingType,
      })
    )
  }

  const openModelLibrary = async () => {
    setIsModelLibraryOpen(true)
    if (modelLibrary.length) return
    setModelLibraryLoading(true)
    setModelLibraryError(null)

    try {
      setModelLibrary(await getModels())
    } catch (err: unknown) {
      setModelLibraryError(getErrorMessage(err, "模特库加载失败"))
    } finally {
      setModelLibraryLoading(false)
    }
  }

  const handleSelectModel = async (modelItem: ModelCard) => {
    try {
      const response = await fetch(modelItem.imageUrl)
      if (!response.ok) throw new Error("模特图片下载失败")
      const blob = await response.blob()
      const file = new File([blob], `${modelItem.name}.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type || "image/jpeg" })
      await applyImage(file, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)
      setIsModelLibraryOpen(false)
    } catch (err: unknown) {
      setCurrentError(getErrorMessage(err, "选择模特失败"))
    }
  }

  const renderClassification = (optional = false) => (
    <section className="space-y-3">
      <Label className="text-sm font-medium text-white/82">服装分类{optional ? "（选填）" : ""}</Label>
      {classificationError && (
        <Alert variant="destructive" className="py-2">
          <AlertDescription className="text-sm">{classificationError}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-3">
        {[
          ["性别", genderOptions, selectedGender, setSelectedGender],
          ["年龄", ageOptions, selectedAge, setSelectedAge],
          ["服装类型", clothingTypeOptions, selectedClothingType, setSelectedClothingType],
        ].map(([label, options, value, setter]) => {
          if (optional && label === "年龄") return null
          return (
            <div key={label as string}>
              <p className="mb-1.5 text-xs text-white/42">{label as string}</p>
              <div className="flex flex-wrap gap-2">
                {(options as string[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                      value === option ? "border-[var(--color-accent)] bg-[var(--color-accent)]/18 text-white" : "border-white/12 bg-white/[0.04] text-white/62 hover:bg-white/[0.08] hover:text-white"
                    }`}
                    onClick={() => {
                      ;(setter as React.Dispatch<React.SetStateAction<string | null>>)(value === option && optional ? null : option)
                      setClassificationError(null)
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )

  const renderCommonSettings = () => (
    <>
      <section>
        <div className="flex items-center justify-between gap-3">
          <Label className="text-sm font-medium text-white/82">生成要求</Label>
          <span className="text-xs text-white/34">{prompt.length}/500</span>
        </div>
        <textarea
          className="mt-2 min-h-28 w-full resize-y rounded-md border border-white/12 bg-black/18 px-3 py-3 text-sm leading-6 text-white outline-none transition-colors placeholder:text-white/28 focus:border-[var(--color-accent)]"
          placeholder="补充描述风格、光线、动作、构图或细节要求"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          maxLength={500}
        />
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div>
          <Label className="text-sm font-medium text-white/82">模型</Label>
          <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={model} onChange={(event) => setModel(event.target.value)}>
            {modelOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-sm font-medium text-white/82">清晰度</Label>
            <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={resolution} onChange={(event) => setResolution(event.target.value)}>
              <option value="720*720">720p</option>
              <option value="1024*1024">1K</option>
              <option value="2048*2048">2K</option>
              <option value="4096*4096">4K</option>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-medium text-white/82">数量</Label>
            <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={count} onChange={(event) => setCount(Number(event.target.value))}>
              <option value={1}>1 张</option>
              <option value={2}>2 张</option>
              <option value={4}>4 张</option>
            </Select>
          </div>
        </div>
      </section>
      <section>
        <Label className="text-sm font-medium text-white/82">画面比例</Label>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {aspectRatioOptions.map((option) => (
            <button
              key={option}
              type="button"
              className={`rounded-md border px-2 py-2 text-sm transition-colors ${aspectRatio === option ? "border-[var(--color-accent)] bg-[var(--color-accent)]/18 text-white" : "border-white/12 bg-white/[0.04] text-white/62 hover:bg-white/[0.08]"}`}
              onClick={() => setAspectRatio(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </section>
    </>
  )

  const renderForm = () => {
	    if (activeSubNav === "upscale") {
	      return (
	        <>
	          <UploadSlot label="上传图片 *" preview={upscalePreview} info={upscaleInfo} originLabel={inheritedFrom(upscaleOrigin)} error={upscaleError} onChange={(event) => handleFileChange(event, setUpscalePreview, setUpscaleFile, setUpscaleInfo, setUpscaleError, setUpscaleOrigin)} onDrop={(event) => handleDrop(event, setUpscalePreview, setUpscaleFile, setUpscaleInfo, setUpscaleError, setUpscaleOrigin)} onClear={() => clearUpload(setUpscalePreview, setUpscaleFile, setUpscaleInfo, setUpscaleOrigin)} />
	          <section>
	            <Label className="text-sm font-medium text-white/82">处理方式</Label>
	            <div className="mt-2 grid gap-2">
	              {upscaleModeOptions.map((option) => (
	                <button
	                  key={option.value}
	                  type="button"
	                  className={`rounded-md border p-3 text-left transition-colors ${upscaleMode === option.value ? "border-[var(--color-accent)] bg-[var(--color-accent)]/16 text-white" : "border-white/12 bg-white/[0.04] text-white/64 hover:bg-white/[0.08] hover:text-white"}`}
	                  onClick={() => setUpscaleMode(option.value)}
	                >
	                  <span className="block text-sm font-medium">{option.label}</span>
	                  <span className="mt-1 block text-xs text-white/42">{option.description}</span>
	                </button>
	              ))}
	            </div>
	          </section>
	          {upscaleMode !== "upscale" && (
	            <section>
	              <Label className="text-sm font-medium text-white/82">背景处理模型</Label>
	              <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={bgModel} onChange={(event) => setBgModel(event.target.value)}>
	                <option value="qwen-image-edit-plus">qwen-image-edit-plus</option>
	                <option value="qwen-image-2.0">qwen-image-2.0</option>
	                <option value="qwen-image-2.0-pro">qwen-image-2.0-pro</option>
	              </Select>
	            </section>
	          )}
	          {upscaleMode !== "white_bg" && (
	            <section>
	              <Label className="text-sm font-medium text-white/82">超分模型</Label>
	              <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={upscaleModel} onChange={(event) => setUpscaleModel(event.target.value)}>
	                <option value="wanx2.1-imageedit">wanx2.1-imageedit</option>
	              </Select>
	            </section>
	          )}
	          <section className="grid grid-cols-2 gap-3">
	            {upscaleMode !== "white_bg" && (
	              <div>
	                <Label className="text-sm font-medium text-white/82">放大倍数</Label>
	                <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={upscaleFactor} onChange={(event) => setUpscaleFactor(Number(event.target.value))}>
	                  <option value={1}>1x 保持原尺寸</option>
	                  <option value={2}>2x 放大</option>
	                  <option value={3}>3x 放大</option>
	                  <option value={4}>4x 放大</option>
	                </Select>
	              </div>
	            )}
	            <div className={upscaleMode === "white_bg" ? "col-span-2" : undefined}>
	              <Label className="text-sm font-medium text-white/82">生成数量</Label>
	              <Select className="mt-2 h-10 rounded-md border-white/12 bg-black/18 text-white" value={upscaleCount} onChange={(event) => setUpscaleCount(Number(event.target.value))}>
	                <option value={1}>1 张</option>
	                <option value={2}>2 张</option>
	                <option value={4}>4 张</option>
	              </Select>
	            </div>
	          </section>
	        </>
	      )
	    }

    if (activeSubNav === "pose") {
      return (
        <>
          <UploadSlot label="模特图 *" preview={modelPreview} info={modelInfo} originLabel={inheritedFrom(modelOrigin)} error={modelError} onChange={(event) => handleFileChange(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onDrop={(event) => handleDrop(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo, setModelOrigin)} onSelectModel={openModelLibrary} />
          {renderCommonSettings()}
        </>
      )
    }

    if (activeSubNav === "multi") {
      return (
        <>
          <UploadSlot label="服装图 01 *" preview={clothingPreview} info={clothingInfo} originLabel={inheritedFrom(clothingOrigin)} error={clothingError} onChange={(event) => handleFileChange(event, setClothingPreview, setClothingFile, setClothingInfo, setClothingError, setClothingOrigin)} onDrop={(event) => handleDrop(event, setClothingPreview, setClothingFile, setClothingInfo, setClothingError, setClothingOrigin)} onClear={() => clearUpload(setClothingPreview, setClothingFile, setClothingInfo, setClothingOrigin)} />
          <UploadSlot label="服装图 02 *" preview={secondClothingPreview} info={secondClothingInfo} originLabel={inheritedFrom(secondClothingOrigin)} error={secondClothingError} onChange={(event) => handleFileChange(event, setSecondClothingPreview, setSecondClothingFile, setSecondClothingInfo, setSecondClothingError, setSecondClothingOrigin)} onDrop={(event) => handleDrop(event, setSecondClothingPreview, setSecondClothingFile, setSecondClothingInfo, setSecondClothingError, setSecondClothingOrigin)} onClear={() => clearUpload(setSecondClothingPreview, setSecondClothingFile, setSecondClothingInfo, setSecondClothingOrigin)} />
          {renderClassification(true)}
          <UploadSlot label="场景参考图 *" preview={scenePreview} info={sceneInfo} originLabel={inheritedFrom(sceneOrigin)} error={sceneError} onChange={(event) => handleFileChange(event, setScenePreview, setSceneFile, setSceneInfo, setSceneError, setSceneOrigin)} onDrop={(event) => handleDrop(event, setScenePreview, setSceneFile, setSceneInfo, setSceneError, setSceneOrigin)} onClear={() => clearUpload(setScenePreview, setSceneFile, setSceneInfo, setSceneOrigin)} />
          <UploadSlot label="模特图 *" preview={modelPreview} info={modelInfo} originLabel={inheritedFrom(modelOrigin)} error={modelError} onChange={(event) => handleFileChange(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onDrop={(event) => handleDrop(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo, setModelOrigin)} onSelectModel={openModelLibrary} />
          {renderCommonSettings()}
        </>
      )
    }

    if (activeSubNav === "color") {
      return (
        <>
          <UploadSlot label="服装实拍图 *" preview={clothingPreview} info={clothingInfo} originLabel={inheritedFrom(clothingOrigin)} error={clothingError} onChange={(event) => handleFileChange(event, setClothingPreview, setClothingFile, setClothingInfo, setClothingError, setClothingOrigin)} onDrop={(event) => handleDrop(event, setClothingPreview, setClothingFile, setClothingInfo, setClothingError, setClothingOrigin)} onClear={() => clearUpload(setClothingPreview, setClothingFile, setClothingInfo, setClothingOrigin)} />
          <UploadSlot label="模特图 *" preview={modelPreview} info={modelInfo} originLabel={inheritedFrom(modelOrigin)} error={modelError} onChange={(event) => handleFileChange(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onDrop={(event) => handleDrop(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo, setModelOrigin)} onSelectModel={openModelLibrary} />
          {renderCommonSettings()}
        </>
      )
    }

    if (activeSubNav === "flat") {
      return (
        <>
          <UploadSlot label="模特图 *" preview={modelPreview} info={modelInfo} originLabel={inheritedFrom(modelOrigin)} error={modelError} onChange={(event) => handleFileChange(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onDrop={(event) => handleDrop(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo, setModelOrigin)} onSelectModel={openModelLibrary} />
          {renderClassification(true)}
          {renderCommonSettings()}
        </>
      )
    }

    return (
      <>
        <UploadSlot label="服装实拍图 *" preview={clothingPreview} info={clothingInfo} originLabel={inheritedFrom(clothingOrigin)} error={clothingError} onChange={(event) => handleFileChange(event, setClothingPreview, setClothingFile, setClothingInfo, setClothingError, setClothingOrigin)} onDrop={(event) => handleDrop(event, setClothingPreview, setClothingFile, setClothingInfo, setClothingError, setClothingOrigin)} onClear={() => clearUpload(setClothingPreview, setClothingFile, setClothingInfo, setClothingOrigin)} />
        {renderClassification()}
        <UploadSlot label="场景参考图 *" preview={scenePreview} info={sceneInfo} originLabel={inheritedFrom(sceneOrigin)} error={sceneError} onChange={(event) => handleFileChange(event, setScenePreview, setSceneFile, setSceneInfo, setSceneError, setSceneOrigin)} onDrop={(event) => handleDrop(event, setScenePreview, setSceneFile, setSceneInfo, setSceneError, setSceneOrigin)} onClear={() => clearUpload(setScenePreview, setSceneFile, setSceneInfo, setSceneOrigin)} />
        <UploadSlot label="模特图 *" preview={modelPreview} info={modelInfo} originLabel={inheritedFrom(modelOrigin)} error={modelError} onChange={(event) => handleFileChange(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onDrop={(event) => handleDrop(event, setModelPreview, setModelFile, setModelInfo, setModelError, setModelOrigin)} onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo, setModelOrigin)} onSelectModel={openModelLibrary} />
        {renderCommonSettings()}
      </>
    )
  }

  return (
    <div className="ff-dark-workspace flex h-screen overflow-hidden bg-[#16191d] pt-16 text-white">
      <Dialog open={isModelLibraryOpen} onOpenChange={setIsModelLibraryOpen}>
        <DialogContent className="h-screen w-screen max-w-none rounded-none bg-[#181b20] p-0 text-white">
          <DialogHeader className="flex-row items-center justify-between space-y-0 border-b border-white/10 px-5 py-4 text-left">
            <DialogTitle>选择模特</DialogTitle>
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/70 transition-colors hover:bg-white/12 hover:text-white"
              title="关闭"
              onClick={() => setIsModelLibraryOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </DialogHeader>
          <div className="h-[calc(100vh-65px)] overflow-y-auto p-5">
            {modelLibraryLoading && <div className="py-16 text-center text-sm text-white/50">正在加载模特库...</div>}
            {!modelLibraryLoading && modelLibraryError && (
              <div className="py-16 text-center">
                <p className="mb-4 text-sm text-red-300">{modelLibraryError}</p>
                <Button size="sm" onClick={openModelLibrary}>重试</Button>
              </div>
            )}
            {!modelLibraryLoading && !modelLibraryError && !modelLibrary.length && <div className="py-16 text-center text-sm text-white/42">暂无可选模特</div>}
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {modelLibrary.map((item) => (
                <Card key={item.id} className="cursor-pointer overflow-hidden rounded-md border border-white/12 bg-white/[0.04] transition-all hover:-translate-y-0.5 hover:bg-white/[0.07]" onClick={() => void handleSelectModel(item)}>
                  <div className="aspect-[3/4] bg-white/5">
                    <img src={item.imageUrl} alt={item.name} className="h-full w-full object-contain" />
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-medium text-white">{item.name}</p>
                    {item.tags.length > 0 && <p className="mt-1 truncate text-xs text-white/42">{item.tags.join(" / ")}</p>}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <SideNav items={imageSubNavItems} activeId={activeSubNav} onChange={() => undefined} variant="dark" />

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
            {displayIsGenerating && <Progress value={previewMode === "loading" ? 62 : currentOutput.progress} className="mb-3 h-1.5 rounded-full bg-white/10" />}
            <Button className="h-12 w-full rounded-md text-base font-medium" disabled={currentOutput.isGenerating || activeSubNav === "batch"} onClick={handleGenerate}>
              {currentOutput.isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  处理中... {Math.round(currentOutput.progress)}%
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {copy.action}
                </>
              )}
            </Button>
            <div className="mt-3 flex items-center justify-between text-xs text-white/42">
              <span>预计 2 分钟</span>
              <span>消耗 {activeSubNav === "upscale" ? upscaleCount : count} 积分</span>
            </div>
          </footer>
        </section>

        <section className="relative h-full flex-1 overflow-hidden bg-[#181b20] p-7">
          {previewImage && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-6" onClick={closePreview}>
              {activeSubNav === "upscale" && upscalePreview ? (
                <div className="grid h-full max-h-[calc(100vh-48px)] w-full max-w-[1440px] grid-cols-2 overflow-hidden rounded-md border border-white/12 bg-[#111318] shadow-2xl" onClick={(event) => event.stopPropagation()}>
                  <div className="flex min-w-0 flex-col border-r border-white/10">
                    <div className="flex h-12 flex-shrink-0 items-center justify-between border-b border-white/10 px-4">
                      <span className="text-sm font-medium text-white">原图</span>
                      <span className="text-xs text-white/42">{Math.round(previewZoom * 100)}%</span>
                    </div>
                    <div
                      className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#f3f3f0] p-5"
                      onWheel={handlePreviewWheel}
                      onPointerDown={handlePreviewPointerDown}
                      onPointerMove={handlePreviewPointerMove}
                      onPointerUp={handlePreviewPointerUp}
                      onPointerCancel={handlePreviewPointerUp}
                    >
                      <div className="flex aspect-[3/4] h-full max-h-full max-w-full items-center justify-center">
                        <img src={upscalePreview} alt="原图" className="max-h-full max-w-full select-none object-contain transition-transform duration-75" draggable={false} style={previewTransform} />
                      </div>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <div className="flex h-12 flex-shrink-0 items-center justify-between border-b border-white/10 px-4">
                      <span className="text-sm font-medium text-white">结果</span>
                      <div className="flex items-center gap-2">
                        <button type="button" className="h-8 rounded-md border border-white/12 bg-white/8 px-3 text-sm text-white/70 transition-colors hover:bg-white/12 hover:text-white" onClick={() => adjustPreviewZoom(previewZoom - 0.25)}>-</button>
                        <button type="button" className="h-8 rounded-md border border-white/12 bg-white/8 px-3 text-xs text-white/70 transition-colors hover:bg-white/12 hover:text-white" onClick={resetPreviewTransform}>重置</button>
                        <button type="button" className="h-8 rounded-md border border-white/12 bg-white/8 px-3 text-sm text-white/70 transition-colors hover:bg-white/12 hover:text-white" onClick={() => adjustPreviewZoom(previewZoom + 0.25)}>+</button>
                        <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/70 transition-colors hover:bg-white/12 hover:text-white" title="关闭" onClick={closePreview}>
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div
                      className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-white p-5"
                      onWheel={handlePreviewWheel}
                      onPointerDown={handlePreviewPointerDown}
                      onPointerMove={handlePreviewPointerMove}
                      onPointerUp={handlePreviewPointerUp}
                      onPointerCancel={handlePreviewPointerUp}
                    >
                      <div className="flex aspect-[3/4] h-full max-h-full max-w-full items-center justify-center">
                        <img src={previewImage} alt="结果" className="max-h-full max-w-full select-none object-contain transition-transform duration-75" draggable={false} style={previewTransform} />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative" onClick={(event) => event.stopPropagation()}>
                  <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-md border border-white/12 bg-black/45 p-1">
                    <button type="button" className="h-8 rounded px-3 text-sm text-white/78 transition-colors hover:bg-white/12 hover:text-white" onClick={() => adjustPreviewZoom(previewZoom - 0.25)}>-</button>
                    <button type="button" className="h-8 rounded px-3 text-xs text-white/78 transition-colors hover:bg-white/12 hover:text-white" onClick={resetPreviewTransform}>{Math.round(previewZoom * 100)}%</button>
                    <button type="button" className="h-8 rounded px-3 text-sm text-white/78 transition-colors hover:bg-white/12 hover:text-white" onClick={() => adjustPreviewZoom(previewZoom + 0.25)}>+</button>
                  </div>
                  <button
                    type="button"
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-black/45 text-white/78 transition-colors hover:bg-black/65 hover:text-white"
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
                    <img src={previewImage} alt="放大查看" className="max-h-[86vh] max-w-[88vw] select-none object-contain transition-transform duration-75" draggable={false} style={previewTransform} />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex h-full max-w-[1120px] flex-col">
            <header className="mb-6 flex flex-shrink-0 items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-white">输出对比板 · {copy.title}</h2>
                <p className="mt-1 text-sm text-white/50">生成结果会在这里集中预览、放大和下载。</p>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                {displayResults.length > 0 && (
                  <span className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300">
                    {displayResults.length} 张已完成
                  </span>
                )}
                <span className="rounded-md bg-white/10 px-3 py-2 text-xs text-white/70">网格视图</span>
                <span className="rounded-md px-3 py-2 text-xs text-white/38">列表视图</span>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {!displayResults.length && !displayIsGenerating && !displayError && (
                <div className="flex h-full min-h-[420px] items-center justify-center text-center">
                  <div>
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/8 text-white/68 ring-1 ring-white/10">
                      <ImagePlus className="h-7 w-7" />
                    </div>
                    <p className="text-base font-medium text-white">{copy.empty}</p>
                    <p className="mt-2 max-w-sm text-sm leading-6 text-white/46">完成左侧素材上传和参数设置后，结果会以多版本卡片展示。</p>
                  </div>
                </div>
              )}

              {displayIsGenerating && (
                <div className="flex h-full min-h-[420px] items-center justify-center text-center">
                  <div>
                    <Loader2 className="mx-auto mb-4 h-9 w-9 animate-spin text-[var(--color-accent)]" />
                    <p className="text-base font-medium text-white">正在生成图片...</p>
                    <p className="mt-2 text-sm text-white/46">{Math.round(previewMode === "loading" ? 62 : currentOutput.progress)}%</p>
                  </div>
                </div>
              )}

              {displayError && !displayResults.length && !displayIsGenerating && (
                <div className="flex h-full min-h-[420px] items-center justify-center text-center">
                  <div className="max-w-sm">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-500/12 text-red-100 ring-1 ring-red-400/20">
                      <ImagePlus className="h-7 w-7" />
                    </div>
                    <p className="text-base font-medium text-white">生成失败</p>
                    <p className="mt-2 text-sm leading-6 text-white/46">{displayError}</p>
                  </div>
                </div>
              )}

              {displayResults.length > 0 && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
	                  {displayResults.map((url, index) => (
                    <Card key={`${url}-${index}`} className="overflow-hidden rounded-md border border-white/12 bg-white/[0.04] transition-all hover:-translate-y-0.5 hover:bg-white/[0.07]">
                      <button type="button" className="block aspect-[3/4] w-full cursor-zoom-in bg-white/92" onClick={() => openPreview(url)}>
                        <img src={url} alt={`生成结果 ${index + 1}`} className="h-full w-full object-contain" />
                      </button>
                      <div className="border-t border-white/10 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="rounded bg-white/88 px-2 py-1 text-xs font-semibold text-[#2a2d34]">{String(index + 1).padStart(2, "0")}</span>
                          <span className="text-xs text-emerald-400">已完成</span>
                        </div>
                        {displayResultsInfo[index] && (
                          <p className="text-xs text-white/42">
                            {displayResultsInfo[index]!.width} x {displayResultsInfo[index]!.height} px · {formatAspectRatio(displayResultsInfo[index]!.width, displayResultsInfo[index]!.height)}
                          </p>
                        )}
                        <div className="mt-3 flex gap-2">
                          <Button variant="outline" size="sm" className="h-9 flex-1 rounded-md border-white/14 bg-white/6 text-white hover:bg-white/10" onClick={() => openPreview(url)}>
                            <Expand className="h-4 w-4" />
                            预览
                          </Button>
                          <Button size="sm" className="h-9 flex-1 rounded-md" onClick={() => downloadImage(url, `生成结果_${index + 1}_${Date.now()}.png`)}>
                            <Download className="h-4 w-4" />
                            下载
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
