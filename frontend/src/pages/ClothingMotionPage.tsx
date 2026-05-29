import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { clothingMotion, animateImage } from "@/services/api"
import SideNav, { type NavItem } from "@/components/layout/SideNav"

const subNavItems: NavItem[] = [
  { id: 'motion', label: '动作克隆', icon: '/nav-icons.svg#nav-motion', path: '/video' },
  { id: 'animate', label: '照片动起来', icon: '/nav-icons.svg#nav-animate', path: '/video?tab=animate' },
  { id: 'clothing-motion', label: '换衣动起来', icon: '/nav-icons.svg#nav-clothing-motion', path: '/video/clothing-motion' },
  //{ id: 'face', label: '换脸视频', icon: '😊' },
  //{ id: 'style', label: '风格迁移', icon: '🎨' },
  //{ id: 'lip', label: '口型同步', icon: '👄' },
  //{ id: 'bg', label: '背景替换', icon: '🏞️' },
  { id: 'batch', label: '批量视频', icon: '/nav-icons.svg#nav-batch', path: '/video?tab=batch' },
]

interface ImageInfo {
  width: number
  height: number
  size: number
  type: string
}

function validateImage(file: File): Promise<{ valid: boolean; error?: string; info?: ImageInfo }> {
  return new Promise((resolve) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/bmp', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      resolve({ valid: false, error: '仅支持 JPG、PNG、BMP、WEBP 格式' })
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      resolve({ valid: false, error: '文件大小不能超过 10MB' })
      return
    }

    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      const width = img.width
      const height = img.height

      if (width < 200 || width > 4096 || height < 200 || height > 4096) {
        resolve({
          valid: false,
          error: `图片分辨率需在 200x200 到 4096x4096 之间`
        })
        return
      }

      const ratio = width / height
      if (ratio < 1/3 || ratio > 3) {
        resolve({
          valid: false,
          error: `宽高比需在 1:3 到 3:1 之间`
        })
        return
      }

      resolve({
        valid: true,
        info: { width, height, size: file.size, type: file.type }
      })
    }

    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      resolve({ valid: false, error: '无法读取图片文件' })
    }

    img.src = URL.createObjectURL(file)
  })
}

export default function ClothingMotionPage() {
  const [activeSubNav, setActiveSubNav] = useState('clothing-motion')

  // 左侧换衣区域状态
  const [clothingPreview, setClothingPreview] = useState<string | null>(null)
  const [modelPreview, setModelPreview] = useState<string | null>(null)
  const [clothingFile, setClothingFile] = useState<File | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)
  const [clothingInfo, setClothingInfo] = useState<ImageInfo | null>(null)
  const [modelInfo, setModelInfo] = useState<ImageInfo | null>(null)
  const [clothingError, setClothingError] = useState<string | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)

  // 换衣表单状态
  const [prompt, setPrompt] = useState("")
  const [resolution, setResolution] = useState("1024*1024")
  const [aspectRatio, setAspectRatio] = useState("3:4")
  const [count, setCount] = useState(1)
  const [gender, setGender] = useState<string | null>(null)
  const [clothingType, setClothingType] = useState<string | null>(null)
  const [model, setModel] = useState("qwen-image-edit-plus")

  // 换衣结果状态
  const [clothingResults, setClothingResults] = useState<string[]>([])
  const [selectedClothingResult, setSelectedClothingResult] = useState<string | null>(null)
  const [isGeneratingClothing, setIsGeneratingClothing] = useState(false)
  const [clothingProgress, setClothingProgress] = useState(0)

  // 中间动起来区域状态
  const [firstFramePreview, setFirstFramePreview] = useState<string | null>(null)
  const [audioPreview, setAudioPreview] = useState<string | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [animatePrompt, setAnimatePrompt] = useState("")
  const [animateNegativePrompt, setAnimateNegativePrompt] = useState("")
  const [animateResolution, setAnimateResolution] = useState("1080P")
  const [animateDuration, setAnimateDuration] = useState(5)
  const [animatePromptExtend, setAnimatePromptExtend] = useState(true)
  const [animateWatermark, setAnimateWatermark] = useState(false)

  // 右侧结果区域状态
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false)
  const [videoProgress, setVideoProgress] = useState(0)
  const [videoResult, setVideoResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // 图片预览状态
  const [previewImage, setPreviewImage] = useState<string | null>(null)

  const clothingRef = useRef<HTMLInputElement>(null)
  const modelRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLInputElement>(null)

  const genderOptions = ['女装', '男装']
  const clothingTypeOptions = ['上装', '下装', '套装', '连体衣', '连衣裙']

  const handleClothingFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const result = await validateImage(file)
    if (!result.valid || !result.info) {
      setClothingError(result.error || '图片校验失败')
      return
    }

    setClothingError(null)
    setClothingPreview(URL.createObjectURL(file))
    setClothingFile(file)
    setClothingInfo(result.info)
  }

  const handleModelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const result = await validateImage(file)
    if (!result.valid || !result.info) {
      setModelError(result.error || '图片校验失败')
      return
    }

    setModelError(null)
    setModelPreview(URL.createObjectURL(file))
    setModelFile(file)
    setModelInfo(result.info)
  }

  const handleAudioChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAudioPreview(URL.createObjectURL(file))
    setAudioFile(file)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = async (
    e: React.DragEvent,
    setter: (url: string | null) => void,
    fileSetter: (file: File | null) => void,
    infoSetter: (info: ImageInfo | null) => void,
    errorSetter: (error: string | null) => void
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (!file) return

    const result = await validateImage(file)
    if (!result.valid || !result.info) {
      errorSetter(result.error || '图片校验失败')
      return
    }

    errorSetter(null)
    setter(URL.createObjectURL(file))
    fileSetter(file)
    infoSetter(result.info)
  }

  const handleClothingSubmit = async () => {
    if (!clothingFile || !modelFile) {
      setError('请上传服装实拍图和模特图')
      return
    }

    setIsGeneratingClothing(true)
    setClothingProgress(0)
    setError(null)
    setClothingResults([])
    setSelectedClothingResult(null)
    setVideoResult(null)

    const interval = setInterval(() => {
      setClothingProgress(p => Math.min(p + 2, 90))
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

      clearInterval(interval)
      setClothingProgress(100)

      if (response.images && response.images.length > 0) {
        setClothingResults(response.images)
      } else {
        setError('未获取到生成结果')
      }
    } catch (err: any) {
      clearInterval(interval)
      setError(err.response?.data?.error?.message || err.message || '换衣生成失败')
    } finally {
      setIsGeneratingClothing(false)
    }
  }

  const handleSelectClothingResult = (url: string) => {
    setSelectedClothingResult(url)
    setFirstFramePreview(url)
  }

  const handleVideoSubmit = async () => {
    if (!firstFramePreview) {
      setError('请先选择首帧图片')
      return
    }

    console.log('[Step2] firstFramePreview:', firstFramePreview)

    // firstFramePreview 可能是外部 URL，通过后端代理下载
    let firstFrameFile: File
    if (firstFramePreview.startsWith('http')) {
      // 通过后端 /api/download 代理下载，避免 CORS 问题
      const downloadResp = await fetch(`/api/download?url=${encodeURIComponent(firstFramePreview)}`)
      if (!downloadResp.ok) throw new Error('图片下载失败')
      const blob = await downloadResp.blob()
      firstFrameFile = new File([blob], 'first_frame.png', { type: 'image/png' })
    } else {
      // 原本的 data URL 处理逻辑
      const response = await fetch(firstFramePreview)
      const blob = await response.blob()
      firstFrameFile = new File([blob], 'first_frame.png', { type: 'image/png' })
    }

    console.log('[Step2] firstFrameFile:', firstFrameFile.name, firstFrameFile.type, firstFrameFile.size)

    setIsGeneratingVideo(true)
    setVideoProgress(0)
    setError(null)
    setVideoResult(null)

    console.log('[Step2] Starting video generation')
    console.log('[Step2] firstFrameFile:', firstFrameFile.name, firstFrameFile.type, firstFrameFile.size)

    const interval = setInterval(() => {
      setVideoProgress(p => Math.min(p + 2, 90))
    }, 1000)

    try {
      console.log('[Step2] Calling animateImage API...')
      const data = await animateImage({
        firstFrame: firstFrameFile,
        audio: audioFile || undefined,
        prompt: animatePrompt.trim() || undefined,
        negativePrompt: animateNegativePrompt.trim() || undefined,
        resolution: animateResolution,
        duration: animateDuration,
        promptExtend: animatePromptExtend,
        watermark: animateWatermark,
      })

      console.log('[Step2] animateImage returned:', data)
      clearInterval(interval)
      setVideoProgress(100)
      setVideoResult(data.videoUrl)
    } catch (err: any) {
      console.error('[Step2] animateImage error:', err)
      clearInterval(interval)
      setError(err.response?.data?.error?.message || err.message || '视频生成失败')
    } finally {
      setIsGeneratingVideo(false)
    }
  }

  const UploadZone = ({
    label,
    preview,
    info,
    error,
    inputRef,
    onChange,
    onDrop,
    onDragOver,
    hint,
    onPreview
  }: {
    label: string
    preview: string | null
    info: ImageInfo | null
    error: string | null
    inputRef: React.RefObject<HTMLInputElement | null>
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
    onDrop: (e: React.DragEvent) => void
    onDragOver: (e: React.DragEvent) => void
    hint: string
    onPreview?: (url: string) => void
  }) => (
    <div>
      <Label className="text-sm font-medium text-gray-700">{label}</Label>
      {error && (
        <Alert className="mt-2 py-2 rounded-xl bg-red-50 border-red-100">
          <AlertDescription className="text-sm text-red-600">{error}</AlertDescription>
        </Alert>
      )}
      <div
        className="border-2 border-dashed border-gray-200 rounded-xl p-4 mt-2 text-center cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-all duration-200"
        onClick={() => inputRef.current?.click()}
        onDrop={onDrop}
        onDragOver={onDragOver}
      >
        {preview ? (
          <div
            onClick={(e) => {
              e.stopPropagation()
              onPreview?.(preview)
            }}
            className="cursor-zoom-in"
          >
            <img src={preview} alt={label} className="max-h-32 mx-auto rounded-lg object-contain" />
            {info && (
              <p className="text-xs text-gray-500 mt-2">{info.width} × {info.height}</p>
            )}
            <p className="text-xs text-gray-400 mt-1">点击查看大图</p>
          </div>
        ) : (
          <div className="text-gray-400 text-sm">
            <div className="text-2xl mb-1">🖼️</div>
            <p>{hint}</p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={onChange}
        accept="image/jpeg,image/png,image/bmp,image/webp"
      />
    </div>
  )

  return (
    <div className="h-[calc(100vh-64px)] flex bg-[#fafafa]">
      <SideNav items={subNavItems} activeId={activeSubNav} onChange={setActiveSubNav} variant="purple" />

      {/* 主内容区域 - 三列 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧：换衣区域 */}
        <div className="w-1/3 bg-white border-r border-gray-100 flex flex-col flex-shrink-0 h-full">
          <div className="px-6 py-5 border-b border-gray-50 flex-shrink-0">
            <h1 className="text-xl font-semibold text-gray-800">换衣动起来</h1>
            <p className="text-sm text-gray-500 mt-1">Step 1: 换衣</p>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5 min-h-0">
            <UploadZone
              label="服装实拍图 *"
              preview={clothingPreview}
              info={clothingInfo}
              error={clothingError}
              inputRef={clothingRef}
              onChange={handleClothingFileChange}
              onDrop={(e) => handleDrop(e, setClothingPreview, setClothingFile, setClothingInfo, setClothingError)}
              onDragOver={handleDragOver}
              hint="拖拽或点击上传 JPG、PNG、BMP、WEBP，≤10MB"
              onPreview={setPreviewImage}
            />

            <UploadZone
              label="模特图 *"
              preview={modelPreview}
              info={modelInfo}
              error={modelError}
              inputRef={modelRef}
              onChange={handleModelFileChange}
              onDrop={(e) => handleDrop(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
              onDragOver={handleDragOver}
              hint="拖拽或点击上传 JPG、PNG、BMP、WEBP，≤10MB"
              onPreview={setPreviewImage}
            />

            <div className="space-y-3">
              <Label className="text-sm font-medium text-gray-700">请选择分类（选填）</Label>
              <div className="space-y-2">
                <div>
                  <div className="text-xs text-gray-500 mb-1.5">性别</div>
                  <div className="flex flex-wrap gap-2">
                    {genderOptions.map(option => (
                      <button
                        key={option}
                        type="button"
                        className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                          gender === option
                            ? 'bg-purple-50 border-purple-500 text-purple-600'
                            : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                        }`}
                        onClick={() => setGender(gender === option ? null : option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1.5">服装类型</div>
                  <div className="flex flex-wrap gap-2">
                    {clothingTypeOptions.map(option => (
                      <button
                        key={option}
                        type="button"
                        className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${
                          clothingType === option
                            ? 'bg-purple-50 border-purple-500 text-purple-600'
                            : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                        }`}
                        onClick={() => setClothingType(clothingType === option ? null : option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">模型选择</Label>
              <Select
                className="mt-2 h-10 rounded-xl border border-gray-200 bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#863bff]"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                <option value="qwen-image-2.0">qwen-image-2.0 (DashScope)</option>
                <option value="qwen-image-2.0-pro">qwen-image-2.0-pro (DashScope)</option>
                <option value="qwen-image-edit-plus">qwen-image-edit-plus (DashScope)</option>
                <option value="gpt-image-2-all">GPT-Image-2-All (APIYI)</option>
                  <option value="gpt-image-2-vip">GPT-Image-2-VIP (APIYI)</option>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">提示词（选填）</Label>
              <Input
                placeholder="补充描述，最多500字符"
                className="mt-2 h-10 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={500}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">清晰度</Label>
                <Select
                  className="mt-2 h-10 rounded-xl border border-gray-200 bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#863bff]"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                >
                  <option value="720*720">720p</option>
                  <option value="1024*1024">1K</option>
                  <option value="2048*2048">2K</option>
                </Select>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">尺寸比例</Label>
                <Select
                  className="mt-2 h-10 rounded-xl border border-gray-200 bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#863bff]"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                >
                  <option value="1:1">1:1 (方形)</option>
                  <option value="1:4">1:4 (超竖)</option>
                  <option value="4:1">4:1 (超横)</option>
                  <option value="1:8">1:8 (极竖)</option>
                  <option value="8:1">8:1 (极横)</option>
                  <option value="2:3">2:3 (竖图)</option>
                  <option value="3:2">3:2 (横图)</option>
                  <option value="3:4">3:4 (竖图)</option>
                  <option value="4:3">4:3 (横图)</option>
                  <option value="4:5">4:5 (竖图)</option>
                  <option value="5:4">5:4 (横图)</option>
                  <option value="9:16">9:16 (竖屏)</option>
                  <option value="16:9">16:9 (宽屏)</option>
                  <option value="21:9">21:9 (全景)</option>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">生成数量</Label>
              <Select
                className="mt-2 h-10 rounded-xl border border-gray-200 bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#863bff]"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              >
                <option value={1}>1 张</option>
                <option value={2}>2 张</option>
                <option value={4}>4 张</option>
              </Select>
            </div>
          </div>

          <div className="p-6 border-t border-gray-50 flex-shrink-0">
            {isGeneratingClothing && <Progress value={clothingProgress} className="mb-4 h-1.5 rounded-full bg-gray-100" />}
            <Button
              className="w-full h-11 text-base font-medium rounded-xl bg-[#863bff] hover:bg-[#7a35e6] transition-all duration-200 shadow-sm hover:shadow-md"
              disabled={isGeneratingClothing || !clothingFile || !modelFile}
              onClick={handleClothingSubmit}
            >
              {isGeneratingClothing ? `换衣中... ${Math.round(clothingProgress)}%` : '开始换衣'}
            </Button>
          </div>
        </div>

        {/* 中间：动起来区域 */}
        <div className="w-1/3 bg-white border-r border-gray-100 flex flex-col flex-shrink-0 h-full">
          <div className="px-6 py-5 border-b border-gray-50 flex-shrink-0">
            <h1 className="text-xl font-semibold text-gray-800">照片动起来</h1>
            <p className="text-sm text-gray-500 mt-1">Step 2: 生成视频</p>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5 min-h-0">
            <div>
              <Label className="text-sm font-medium text-gray-700">首帧图片 *（点击右侧选择）</Label>
              <div className="border-2 border-dashed border-gray-200 rounded-xl p-4 mt-2 text-center">
                {firstFramePreview ? (
                  <img src={firstFramePreview} alt="首帧" className="max-h-32 mx-auto rounded-lg object-contain" />
                ) : (
                  <div className="text-gray-400 text-sm py-4">
                    <div className="text-2xl mb-1">🖼️</div>
                    <p>请在右侧选择换衣结果作为首帧</p>
                  </div>
                )}
              </div>
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">驱动音频（可选）</Label>
              <div
                className="border-2 border-dashed border-gray-200 rounded-xl p-4 mt-2 text-center cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-all duration-200"
                onClick={() => audioRef.current?.click()}
              >
                {audioPreview ? (
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-2xl">🎵</span>
                    <span className="text-sm text-gray-600">{audioFile?.name}</span>
                  </div>
                ) : (
                  <div className="text-gray-400 text-sm">
                    <div className="text-2xl mb-1">🎵</div>
                    <p>拖拽或点击上传 WAV、MP3，≤15MB</p>
                  </div>
                )}
              </div>
              <input
                ref={audioRef}
                type="file"
                className="hidden"
                onChange={handleAudioChange}
                accept="audio/wav,audio/mp3,audio/mpeg"
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">提示词</Label>
              <Input
                placeholder="描述期望的视频画面，最多5000字符"
                className="mt-2 h-20 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1 resize-none"
                value={animatePrompt}
                onChange={(e) => setAnimatePrompt(e.target.value)}
                maxLength={5000}
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">反向提示词</Label>
              <Input
                placeholder="描述不希望出现的画面，最多500字符"
                className="mt-2 h-10 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                value={animateNegativePrompt}
                onChange={(e) => setAnimateNegativePrompt(e.target.value)}
                maxLength={500}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium text-gray-700">分辨率</Label>
                <select
                  className="mt-2 h-10 w-full rounded-xl border border-gray-200 bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#863bff]"
                  value={animateResolution}
                  onChange={(e) => setAnimateResolution(e.target.value)}
                >
                  <option value="720P">720P</option>
                  <option value="1080P">1080P</option>
                </select>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700">时长（秒）</Label>
                <Input
                  type="number"
                  min={2}
                  max={15}
                  className="mt-2 h-10 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                  value={animateDuration}
                  onChange={(e) => setAnimateDuration(parseInt(e.target.value) || 5)}
                />
              </div>
            </div>

            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={animatePromptExtend}
                  onChange={(e) => setAnimatePromptExtend(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 text-[#863bff] focus:ring-[#863bff]"
                />
                <span className="text-sm text-gray-700">智能改写提示词</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={animateWatermark}
                  onChange={(e) => setAnimateWatermark(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 text-[#863bff] focus:ring-[#863bff]"
                />
                <span className="text-sm text-gray-700">添加水印</span>
              </label>
            </div>
          </div>

          <div className="p-6 border-t border-gray-50 flex-shrink-0">
            {isGeneratingVideo && <Progress value={videoProgress} className="mb-4 h-1.5 rounded-full bg-gray-100" />}
            <Button
              className="w-full h-11 text-base font-medium rounded-xl bg-[#863bff] hover:bg-[#7a35e6] transition-all duration-200 shadow-sm hover:shadow-md"
              disabled={isGeneratingVideo || !firstFramePreview}
              onClick={handleVideoSubmit}
            >
              {isGeneratingVideo ? `生成中... ${Math.round(videoProgress)}%` : '开始生成视频'}
            </Button>
          </div>
        </div>

        {/* 右侧：结果区域 */}
        <div className="flex-1 bg-[#fafafa] p-6 overflow-hidden h-full flex flex-col">
          <h2 className="text-xl font-semibold text-gray-800 mb-4 flex-shrink-0">
            {videoResult ? '生成结果' : '换衣结果'}
          </h2>

          <div className="flex-1 overflow-y-auto">
            {!videoResult && (
              <div>
                <p className="text-sm text-gray-500 mb-3">点击选择首帧</p>
                {clothingResults.length === 0 && !isGeneratingClothing && (
                  <div className="text-center text-gray-400 py-32">
                    <div className="text-5xl mb-3">🖼️</div>
                    <p>换衣后将显示结果</p>
                  </div>
                )}
                {isGeneratingClothing && (
                  <div className="text-center py-32">
                    <div className="animate-spin text-5xl mb-3 text-[#863bff]">⏳</div>
                    <p className="text-gray-500">换衣生成中... {Math.round(clothingProgress)}%</p>
                  </div>
                )}
                {clothingResults.length > 0 && (
                  <div className="flex flex-wrap justify-start gap-3">
                    {clothingResults.map((url, i) => (
                      <Card
                        key={i}
                        className={`w-40 overflow-hidden transition-all ${
                          selectedClothingResult === url
                            ? 'ring-4 ring-[#863bff] shadow-lg'
                            : 'hover:shadow-md'
                        }`}
                      >
                        <div
                          className="bg-white overflow-hidden cursor-zoom-in"
                          onClick={() => setPreviewImage(url)}
                        >
                          <img src={url} alt={`结果 ${i + 1}`} className="w-full object-contain" />
                        </div>
                        <div className="p-2 flex gap-1">
                          <button
                            className={`flex-1 py-1.5 text-xs rounded-md transition-colors ${
                              selectedClothingResult === url
                                ? 'bg-[#863bff] text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                            onClick={() => handleSelectClothingResult(url)}
                          >
                            选择
                          </button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {videoResult && (
              <div className="flex flex-col items-center">
                <video
                  src={videoResult}
                  controls
                  className="w-full max-w-md rounded-lg"
                />
                <div className="flex gap-4 mt-6">
                  <Button
                    className="px-8 h-11 rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 transition-all duration-200"
                    onClick={() => {
                      const link = document.createElement('a')
                      link.href = videoResult
                      link.download = `换衣动起来_${Date.now()}.mp4`
                      link.click()
                    }}
                  >
                    下载视频
                  </Button>
                  <Button
                    className="px-8 h-11 rounded-xl bg-[#863bff] hover:bg-[#7a35e6] transition-all duration-200"
                    onClick={() => {
                      setVideoResult(null)
                      setSelectedClothingResult(null)
                      setFirstFramePreview(null)
                    }}
                  >
                    重新开始
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 图片预览弹窗 */}
      <Dialog open={!!previewImage} onOpenChange={() => setPreviewImage(null)}>
        <DialogContent className="max-w-[90vw] max-h-[90vh] p-0 rounded-lg">
          {previewImage && (
            <img
              src={previewImage}
              alt="预览"
              className="max-w-full max-h-[90vh] object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}