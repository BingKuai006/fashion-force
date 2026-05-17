import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateVideo } from "@/services/api"

// 视频校验结果
interface VideoValidation {
  width: number
  height: number
  duration: number
  valid: boolean
  error?: string
}

// 图片校验结果
interface ImageValidation {
  width: number
  height: number
  valid: boolean
  error?: string
}

// 校验图片格式、分辨率、文件大小
function validateImage(file: File): Promise<ImageValidation> {
  return new Promise((resolve) => {
    // 检查文件格式
    const allowedTypes = ['image/jpeg', 'image/png', 'image/bmp', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      resolve({
        width: 0, height: 0,
        valid: false,
        error: '仅支持 JPG、JPEG、PNG、BMP、WEBP 格式'
      })
      return
    }

    // 检查文件大小 (5MB)
    if (file.size > 5 * 1024 * 1024) {
      resolve({
        width: 0, height: 0,
        valid: false,
        error: '文件大小不能超过 5MB'
      })
      return
    }

    // 读取图片元数据检查分辨率
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      const width = img.width
      const height = img.height

      // 检查分辨率范围 [200, 4096]
      if (width < 200 || width > 4096 || height < 200 || height > 4096) {
        resolve({
          width, height,
          valid: false,
          error: `图片分辨率需在 200x200 到 4096x4096 之间，当前为 ${width}x${height}`
        })
        return
      }

      // 检查宽高比 [1:3, 3:1]
      const ratio = width / height
      if (ratio < 1/3 || ratio > 3) {
        resolve({
          width, height,
          valid: false,
          error: `宽高比需在 1:3 到 3:1 之间，当前为 ${ratio.toFixed(2)}`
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
        error: '无法读取图片文件，请确认是有效的图片格式'
      })
    }

    img.src = URL.createObjectURL(file)
  })
}

// 校验视频格式、分辨率、时长、文件大小
function validateVideo(file: File): Promise<VideoValidation> {
  return new Promise((resolve) => {
    // 检查文件格式
    const allowedTypes = ['video/mp4', 'video/quicktime', 'video/x-msvideo']
    if (!allowedTypes.includes(file.type)) {
      resolve({
        width: 0, height: 0, duration: 0,
        valid: false,
        error: '仅支持 MP4、AVI、MOV 格式'
      })
      return
    }

    // 检查文件大小 (200MB)
    if (file.size > 200 * 1024 * 1024) {
      resolve({
        width: 0, height: 0, duration: 0,
        valid: false,
        error: '文件大小不能超过 200MB'
      })
      return
    }

    // 读取视频元数据检查分辨率和时长
    const video = document.createElement('video')
    video.preload = 'metadata'

    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src)
      const width = video.videoWidth
      const height = video.videoHeight
      const duration = video.duration

      // 检查分辨率范围 [200, 2048]
      if (width < 200 || width > 2048 || height < 200 || height > 2048) {
        resolve({
          width, height, duration,
          valid: false,
          error: `分辨率需在 200x200 到 2048x2048 之间，当前为 ${width}x${height}`
        })
        return
      }

      // 检查宽高比 [1:3, 3:1]
      const ratio = width / height
      if (ratio < 1/3 || ratio > 3) {
        resolve({
          width, height, duration,
          valid: false,
          error: `宽高比需在 1:3 到 3:1 之间，当前为 ${ratio.toFixed(2)}`
        })
        return
      }

      // 检查时长 [2, 30] 秒
      if (duration < 2) {
        resolve({
          width, height, duration,
          valid: false,
          error: `视频时长需至少 2 秒，当前为 ${duration.toFixed(1)} 秒`
        })
        return
      }

      if (duration > 30) {
        resolve({
          width, height, duration,
          valid: false,
          error: `视频时长不能超过 30 秒，当前为 ${duration.toFixed(1)} 秒`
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
        error: '无法读取视频文件，请确认是有效的 MP4、AVI 或 MOV 格式'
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
  const [prompt, setPrompt] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const modelRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)

  const handleModelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // 校验图片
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

    // 校验视频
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
      // 图片拖拽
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
      // 视频拖拽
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
      <Label>{label}</Label>
      <div
        className="border-2 border-dashed border-gray-300 rounded-lg p-6 mt-2 text-center cursor-pointer hover:border-gray-400 transition-colors"
        onClick={() => inputRef.current?.click()}
        onDrop={onDrop}
        onDragOver={onDragOver}
      >
        {preview ? (
          type === 'video' ? (
            <div>
              <video src={preview} className="max-h-32 mx-auto rounded object-contain" />
              {meta && 'duration' in meta && (
                <p className="text-xs text-gray-500 mt-1">
                  {(meta as any).width}x{(meta as any).height} | {(meta as any).duration}
                </p>
              )}
            </div>
          ) : (
            <div>
              <img src={preview} alt={label} className="max-h-32 mx-auto rounded object-contain" />
              {meta && !('duration' in meta) && (
                <p className="text-xs text-gray-500 mt-1">
                  {(meta as any).width}x{(meta as any).height}
                </p>
              )}
            </div>
          )
        ) : (
          <span className="text-gray-500 text-sm">{hint}</span>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={onChange}
        accept={type === 'image' ? 'image/jpeg,image/png' : 'video/mp4,video/quicktime,video/x-msvideo'}
      />
    </div>
  )

  return (
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-3xl font-bold mb-8">制作视频 - 克隆动作功能</h1>

      <div className="grid grid-cols-2 gap-8">
        {/* 左侧：输入表单 */}
        <Card>
          <CardHeader>
            <CardTitle>上传素材</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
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
              <Label>提示词（选填）</Label>
              <Input
                placeholder="补充描述，最多500字符"
                className="mt-2"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={500}
              />
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button
              className="w-full"
              disabled={isGenerating || !modelFile || !videoFile}
              onClick={handleSubmit}
            >
              {isGenerating ? `生成中... ${Math.round(progress)}%` : '开始生成'}
            </Button>

            {isGenerating && <Progress value={progress} className="mt-4" />}
          </CardContent>
        </Card>

        {/* 右侧：结果展示 */}
        <Card>
          <CardHeader>
            <CardTitle>生成结果</CardTitle>
          </CardHeader>
          <CardContent>
            {!result && !isGenerating && (
              <div className="text-center text-gray-400 py-12">
                等待生成...
              </div>
            )}
            {result && (
              <div className="space-y-4">
                <video
                  src={result}
                  controls
                  className="w-full rounded-lg"
                />
                <Button className="w-full">下载视频</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}