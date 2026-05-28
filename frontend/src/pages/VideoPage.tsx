import { useState, useRef, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateVideo, animateImage } from "@/services/api"
import SideNav, { type NavItem } from "@/components/layout/SideNav"

const subNavItems: NavItem[] = [
  { id: 'motion', label: '动作克隆', icon: '/nav-icons.svg#nav-motion' },
  { id: 'animate', label: '照片动起来', icon: '/nav-icons.svg#nav-animate' },
  { id: 'clothing-motion', label: '换衣动起来', icon: '/nav-icons.svg#nav-clothing-motion', path: '/video/clothing-motion' },
  //{ id: 'face', label: '换脸视频', icon: '😊' },
  //{ id: 'style', label: '风格迁移', icon: '🎨' },
  //{ id: 'lip', label: '口型同步', icon: '👄' },
  //{ id: 'bg', label: '背景替换', icon: '🏞️' },
  { id: 'batch', label: '批量视频', icon: '/nav-icons.svg#nav-batch' },
]

interface ImageValidation {
  width: number
  height: number
  valid: boolean
  error?: string
}

interface VideoValidation {
  width: number
  height: number
  duration: number
  valid: boolean
  error?: string
}

function validateImage(file: File): Promise<ImageValidation> {
  return new Promise((resolve) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/bmp', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      resolve({
        width: 0, height: 0,
        valid: false,
        error: '仅支持 JPG、JPEG、PNG、BMP、WEBP 格式'
      })
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      resolve({
        width: 0, height: 0,
        valid: false,
        error: '文件大小不能超过 5MB'
      })
      return
    }

    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      const width = img.width
      const height = img.height

      if (width < 200 || width > 4096 || height < 200 || height > 4096) {
        resolve({
          width, height,
          valid: false,
          error: `图片分辨率需在 200x200 到 4096x4096 之间`
        })
        return
      }

      const ratio = width / height
      if (ratio < 1/3 || ratio > 3) {
        resolve({
          width, height,
          valid: false,
          error: `宽高比需在 1:3 到 3:1 之间`
        })
        return
      }

      resolve({ width, height, valid: true })
    }

    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      resolve({
        width: 0, height: 0,
        valid: false,
        error: '无法读取图片文件'
      })
    }

    img.src = URL.createObjectURL(file)
  })
}

function validateVideo(file: File): Promise<VideoValidation> {
  return new Promise((resolve) => {
    const allowedTypes = ['video/mp4', 'video/quicktime', 'video/x-msvideo']
    if (!allowedTypes.includes(file.type)) {
      resolve({
        width: 0, height: 0, duration: 0,
        valid: false,
        error: '仅支持 MP4、AVI、MOV 格式'
      })
      return
    }

    if (file.size > 200 * 1024 * 1024) {
      resolve({
        width: 0, height: 0, duration: 0,
        valid: false,
        error: '文件大小不能超过 200MB'
      })
      return
    }

    const video = document.createElement('video')
    video.preload = 'metadata'

    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src)
      const width = video.videoWidth
      const height = video.videoHeight
      const duration = video.duration

      if (width < 200 || width > 2048 || height < 200 || height > 2048) {
        resolve({
          width, height, duration,
          valid: false,
          error: `分辨率需在 200x200 到 2048x2048 之间`
        })
        return
      }

      const ratio = width / height
      if (ratio < 1/3 || ratio > 3) {
        resolve({
          width, height, duration,
          valid: false,
          error: `宽高比需在 1:3 到 3:1 之间`
        })
        return
      }

      if (duration < 2) {
        resolve({
          width, height, duration,
          valid: false,
          error: `视频时长需至少 2 秒`
        })
        return
      }

      if (duration > 30) {
        resolve({
          width, height, duration,
          valid: false,
          error: `视频时长不能超过 30 秒`
        })
        return
      }

      resolve({ width, height, duration, valid: true })
    }

    video.onerror = () => {
      URL.revokeObjectURL(video.src)
      resolve({
        width: 0, height: 0, duration: 0,
        valid: false,
        error: '无法读取视频文件'
      })
    }

    video.src = URL.createObjectURL(file)
  })
}

export default function VideoPage() {
  const [modelPreview, setModelPreview] = useState<string | null>(null)
  const [videoPreview, setVideoPreview] = useState<string | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [modelMeta, setModelMeta] = useState<{ width: number; height: number } | null>(null)
  const [videoMeta, setVideoMeta] = useState<{ width: number; height: number; duration: string } | null>(null)

  // 照片动起来状态
  const [firstFramePreview, setFirstFramePreview] = useState<string | null>(null)
  const [lastFramePreview, setLastFramePreview] = useState<string | null>(null)
  const [audioPreview, setAudioPreview] = useState<string | null>(null)
  const [firstFrameFile, setFirstFrameFile] = useState<File | null>(null)
  const [lastFrameFile, setLastFrameFile] = useState<File | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [animatePrompt, setAnimatePrompt] = useState("")
  const [animateNegativePrompt, setAnimateNegativePrompt] = useState("")
  const [animateResolution, setAnimateResolution] = useState("1080P")
  const [animateDuration, setAnimateDuration] = useState(5)
  const [animatePromptExtend, setAnimatePromptExtend] = useState(true)
  const [animateWatermark, setAnimateWatermark] = useState(false)

  const [prompt, setPrompt] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const [activeSubNav, setActiveSubNav] = useState<'motion' | 'animate' | 'clothing-motion' | 'batch'>(tabParam && ['motion', 'animate', 'clothing-motion', 'batch'].includes(tabParam) ? tabParam as any : 'motion')

  const modelRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const firstFrameRef = useRef<HTMLInputElement>(null)
  const lastFrameRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLInputElement>(null)

  const handleModelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const validation = await validateImage(file)
    if (!validation.valid) {
      setError(validation.error || '图片校验失败')
      return
    }

    setError(null)
    setModelPreview(URL.createObjectURL(file))
    setModelFile(file)
    setModelMeta({ width: validation.width, height: validation.height })
  }

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const validation = await validateVideo(file)
    if (!validation.valid) {
      setError(validation.error || '视频校验失败')
      return
    }

    setError(null)
    setVideoPreview(URL.createObjectURL(file))
    setVideoFile(file)
    setVideoMeta({
      width: validation.width,
      height: validation.height,
      duration: validation.duration.toFixed(1) + '秒'
    })
  }

  const handleDrop = async (e: React.DragEvent, type: 'image' | 'video') => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (!file) return

    if (type === 'image') {
      const validation = await validateImage(file)
      if (!validation.valid) {
        setError(validation.error || '图片校验失败')
        return
      }
      setError(null)
      setModelPreview(URL.createObjectURL(file))
      setModelFile(file)
      setModelMeta({ width: validation.width, height: validation.height })
    } else {
      const validation = await validateVideo(file)
      if (!validation.valid) {
        setError(validation.error || '视频校验失败')
        return
      }
      setError(null)
      setVideoPreview(URL.createObjectURL(file))
      setVideoFile(file)
      setVideoMeta({
        width: validation.width,
        height: validation.height,
        duration: validation.duration.toFixed(1) + '秒'
      })
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  // 照片动起来 handlers
  const handleFirstFrameChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    setFirstFramePreview(URL.createObjectURL(file))
    setFirstFrameFile(file)
  }

  const handleLastFrameChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    setLastFramePreview(URL.createObjectURL(file))
    setLastFrameFile(file)
  }

  const handleAudioChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    setAudioPreview(URL.createObjectURL(file))
    setAudioFile(file)
  }

  const handleAnimateDrop = async (e: React.DragEvent, type: 'firstFrame' | 'lastFrame' | 'audio') => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    setError(null)
    if (type === 'firstFrame') {
      setFirstFramePreview(URL.createObjectURL(file))
      setFirstFrameFile(file)
    } else if (type === 'lastFrame') {
      setLastFramePreview(URL.createObjectURL(file))
      setLastFrameFile(file)
    } else {
      setAudioPreview(URL.createObjectURL(file))
      setAudioFile(file)
    }
  }

  const handleAnimateSubmit = async () => {
    if (!firstFrameFile) {
      setError('请上传首帧图片')
      return
    }

    setIsGenerating(true)
    setProgress(0)
    setError(null)
    setResult(null)

    const progressInterval = setInterval(() => {
      setProgress((p) => Math.min(p + 2, 90))
    }, 1000)

    try {
      const data = await animateImage({
        firstFrame: firstFrameFile,
        lastFrame: lastFrameFile || undefined,
        audio: audioFile || undefined,
        prompt: animatePrompt.trim() || undefined,
        negativePrompt: animateNegativePrompt.trim() || undefined,
        resolution: animateResolution,
        duration: animateDuration,
        promptExtend: animatePromptExtend,
        watermark: animateWatermark
      })
      clearInterval(progressInterval)
      setProgress(100)
      setResult(data.videoUrl)
    } catch (err: any) {
      clearInterval(progressInterval)
      setError(err.response?.data?.error?.message || err.message || '照片动起来生成失败')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleSubmit = async () => {
    if (!modelFile || !videoFile) {
      setError('请上传模特图和动作参考视频')
      return
    }

    setIsGenerating(true)
    setProgress(0)
    setError(null)
    setResult(null)

    const progressInterval = setInterval(() => {
      setProgress((p) => Math.min(p + 2, 90))
    }, 1000)

    try {
      const data = await generateVideo({
        modelImage: modelFile,
        motionReference: videoFile,
        prompt: prompt.trim() || undefined,
      })
      clearInterval(progressInterval)
      setProgress(100)
      setResult(data.videoUrl)
    } catch (err: any) {
      clearInterval(progressInterval)
      setError(err.response?.data?.error?.message || err.message || '视频生成失败')
    } finally {
      setIsGenerating(false)
    }
  }

  const UploadZone = ({
    label,
    preview,
    inputRef,
    onChange,
    onDrop,
    onDragOver,
    hint,
    meta,
    type
  }: {
    label: string
    preview: string | null
    inputRef: React.RefObject<HTMLInputElement | null>
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
    onDrop: (e: React.DragEvent) => void
    onDragOver: (e: React.DragEvent) => void
    hint: string
    meta?: { width: number; height: number; duration?: string }
    type: 'image' | 'video'
  }) => (
    <div>
      <Label className="text-sm font-medium text-gray-700">{label}</Label>
      <div
        className="border-2 border-dashed border-gray-200 rounded-xl p-6 mt-2 text-center cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-all duration-200"
        onClick={() => inputRef.current?.click()}
        onDrop={onDrop}
        onDragOver={onDragOver}
      >
        {preview ? (
          type === 'video' ? (
            <div>
              <video src={preview} className="max-h-32 mx-auto rounded-lg object-contain" />
              {meta && 'duration' in meta && (
                <p className="text-xs text-gray-500 mt-2">
                  {(meta as any).width} × {(meta as any).height} | {(meta as any).duration}
                </p>
              )}
            </div>
          ) : (
            <div>
              <img src={preview} alt={label} className="max-h-32 mx-auto rounded-lg object-contain" />
              {meta && !('duration' in meta) && (
                <p className="text-xs text-gray-500 mt-2">
                  {(meta as any).width} × {(meta as any).height}
                </p>
              )}
            </div>
          )
        ) : (
          <div className="text-gray-400 text-sm">
            <div className="text-2xl mb-2">{type === 'image' ? '🖼️' : '🎥'}</div>
            <p>{hint}</p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={onChange}
        accept={type === 'image' ? 'image/jpeg,image/png,image/bmp,image/webp' : 'video/mp4,video/quicktime,video/x-msvideo'}
      />
    </div>
  )

  return (
    <div className="h-[calc(100vh-64px)] flex bg-[#fafafa]">
      <SideNav items={subNavItems} activeId={activeSubNav} onChange={setActiveSubNav} variant="purple" />

      {/* 主内容区域 - 左右两大模块 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧：表单上传区域 */}
        <div className="w-1/3 bg-white border-r border-gray-100 flex flex-col flex-shrink-0 h-full">
          <div className="px-6 py-5 border-b border-gray-50 flex-shrink-0">
            <h1 className="text-xl font-semibold text-gray-800">制作视频</h1>
            <p className="text-sm text-gray-500 mt-1">
              {subNavItems.find(i => i.id === activeSubNav)?.label}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6 min-h-0">
            {activeSubNav === 'animate' ? (
              <>
                <UploadZone
                  label="首帧图片 *"
                  preview={firstFramePreview}
                  inputRef={firstFrameRef}
                  onChange={handleFirstFrameChange}
                  onDrop={(e) => handleAnimateDrop(e, 'firstFrame')}
                  onDragOver={handleDragOver}
                  hint="拖拽或点击上传 JPG、PNG、BMP、WEBP，≤20MB，240x240~8000x8000，宽高比 1:8~8:1"
                  type="image"
                />

                <UploadZone
                  label="尾帧图片（可选）"
                  preview={lastFramePreview}
                  inputRef={lastFrameRef}
                  onChange={handleLastFrameChange}
                  onDrop={(e) => handleAnimateDrop(e, 'lastFrame')}
                  onDragOver={handleDragOver}
                  hint="拖拽或点击上传 JPG、PNG、BMP、WEBP，≤20MB"
                  type="image"
                />

                <div>
                  <Label className="text-sm font-medium text-gray-700">驱动音频（可选）</Label>
                  <div
                    className="border-2 border-dashed border-gray-200 rounded-xl p-4 mt-2 text-center cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-all duration-200"
                    onClick={() => audioRef.current?.click()}
                    onDrop={(e) => handleAnimateDrop(e, 'audio')}
                    onDragOver={handleDragOver}
                  >
                    {audioPreview ? (
                      <div className="flex items-center justify-center gap-2">
                        <span className="text-2xl">🎵</span>
                        <span className="text-sm text-gray-600">{audioFile?.name}</span>
                      </div>
                    ) : (
                      <div className="text-gray-400 text-sm">
                        <div className="text-2xl mb-1">🎵</div>
                        <p>拖拽或点击上传 WAV、MP3，≤15MB，2~30秒</p>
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
                    className="mt-2 h-11 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                    value={animateNegativePrompt}
                    onChange={(e) => setAnimateNegativePrompt(e.target.value)}
                    maxLength={500}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm font-medium text-gray-700">分辨率</Label>
                    <select
                      className="mt-2 h-11 w-full rounded-xl border border-gray-200 bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#863bff]"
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
                      className="mt-2 h-11 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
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
              </>
            ) : (
              <>
                <UploadZone
                  label="模特图 *"
                  preview={modelPreview}
                  inputRef={modelRef}
                  onChange={handleModelFileChange}
                  onDrop={(e) => handleDrop(e, 'image')}
                  onDragOver={handleDragOver}
                  hint="拖拽或点击上传 JPG、JPEG、PNG、BMP、WEBP，≤5MB，200x200~4096x4096，内容：画面中仅有一人，正对镜头，人脸完整无遮挡，人物在画面中占比适中。"
                  meta={modelMeta || undefined}
                  type="image"
                />

                <UploadZone
                  label="动作视频 *"
                  preview={videoPreview}
                  inputRef={videoRef}
                  onChange={handleVideoFileChange}
                  onDrop={(e) => handleDrop(e, 'video')}
                  onDragOver={handleDragOver}
                  hint="拖拽或点击上传 MP4/AVI/MOV，≤200MB，2-30秒，200x200~2048x2048，内容：画面中仅有一人，正对镜头，人脸完整无遮挡，人物在画面中占比适中。"
                  meta={videoMeta || undefined}
                  type="video"
                />

                <div>
                  <Label className="text-sm font-medium text-gray-700">提示词（选填）</Label>
                  <Input
                    placeholder="补充描述，最多500字符"
                    className="mt-2 h-11 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    maxLength={500}
                  />
                </div>
              </>
            )}
          </div>

          {/* 底部生成按钮 */}
          <div className="p-6 border-t border-gray-50 flex-shrink-0">
            {error && (
              <Alert className="mb-4 py-3 rounded-xl bg-red-50 border-red-100 text-red-700">
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}
            {isGenerating && <Progress value={progress} className="mb-4 h-1.5 rounded-full bg-gray-100" />}
            <Button
              className="w-full h-12 text-base font-medium rounded-xl bg-[#863bff] hover:bg-[#7a35e6] transition-all duration-200 shadow-sm hover:shadow-md"
              disabled={isGenerating || (activeSubNav === 'animate' ? !firstFrameFile : (!modelFile || !videoFile))}
              onClick={activeSubNav === 'animate' ? handleAnimateSubmit : handleSubmit}
            >
              {isGenerating ? `生成中... ${Math.round(progress)}%` : '开始生成'}
            </Button>
          </div>
        </div>

        {/* 右侧：生成结果预览区域 */}
        <div className="flex-1 bg-[#fafafa] p-8 overflow-hidden h-full">
          <div className="h-full flex flex-col">
            <h2 className="text-xl font-semibold text-gray-800 mb-6">生成结果</h2>

            <div className="flex-1 flex items-start justify-center">
              {!result && !isGenerating && (
                <div className="text-center text-gray-400 py-32">
                  <div className="text-6xl mb-4 opacity-50">🎥</div>
                  <p className="text-base">上传素材后即可生成视频</p>
                </div>
              )}

              {result && (
                <div className="flex flex-col items-center w-full" style={{ maxWidth: '360px' }}>
                  <video
                    src={result}
                    controls
                    className="w-full rounded-lg"
                  />
                  <div className="flex gap-4 mt-6">
                    <Button
                      className="px-8 h-11 rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 transition-all duration-200"
                      onClick={() => {
                        const link = document.createElement('a')
                        link.href = result
                        link.download = `生成结果_${Date.now()}.mp4`
                        link.click()
                      }}
                    >
                      下载视频
                    </Button>
                  </div>
                </div>
              )}

              {isGenerating && (
                <div className="text-center py-32">
                  <div className="animate-spin text-6xl mb-4 text-[#863bff]">⏳</div>
                  <p className="text-gray-500 text-base">正在生成中，请稍候... {Math.round(progress)}%</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
