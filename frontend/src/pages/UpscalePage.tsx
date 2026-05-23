import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card } from "@/components/ui/card"
import { Trash2, Upload } from "lucide-react"
import { upscaleImage as apiUpscaleImage, downloadImage } from "@/services/api"

const subNavItems = [
  { id: 'clothing', label: '模特换衣', icon: '👕' },
  { id: 'multi', label: '多件换衣', icon: '👔' },
  { id: 'double', label: '双人换衣', icon: '👫' },
  { id: 'set', label: '套图', icon: '📦' },
  { id: 'flat', label: '服装转平铺', icon: '👚' },
  { id: '3d', label: '服装3D', icon: '🎽' },
  { id: 'batch', label: '批量出图', icon: '📋' },
  { id: 'upscale', label: '图像超分', icon: '📷' },
]

interface ImageInfo {
  width: number
  height: number
  size: number
  type: string
}

export default function UpscalePage() {
  const [preview, setPreview] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [imageInfo, setImageInfo] = useState<ImageInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [upscaleFactor, setUpscaleFactor] = useState(2)
  const [count, setCount] = useState(1)
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<string[]>([])
  const [resultsInfo, setResultsInfo] = useState<(ImageInfo | null)[]>([])
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [previewScale, setPreviewScale] = useState(1)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [imageOffset, setImageOffset] = useState({ x: 0, y: 0 })
  const navigate = useNavigate()
  const [activeSubNav, setActiveSubNav] = useState('upscale')

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
  }

  const formatAspectRatio = (width: number, height: number): string => {
    const ratio = width / height
    const tolerance = 0.1
    if (Math.abs(ratio - 1) < tolerance) return '1:1 (正方形)'
    if (Math.abs(ratio - 4 / 3) < tolerance) return '4:3 (横图)'
    if (Math.abs(ratio - 3 / 4) < tolerance) return '3:4 (竖图)'
    if (Math.abs(ratio - 16 / 9) < tolerance) return '16:9 (横图)'
    if (Math.abs(ratio - 9 / 16) < tolerance) return '9:16 (竖图)'
    return width > height ? `${ratio.toFixed(2)} (横图)` : `${ratio.toFixed(2)} (竖图)`
  }

  const validateImage = (file: File): Promise<{ valid: boolean; error?: string; info?: ImageInfo }> => {
    return new Promise((resolve) => {
      const allowedTypes = ['image/jpeg', 'image/png']
      if (!allowedTypes.includes(file.type)) {
        resolve({ valid: false, error: '仅支持 JPG/PNG 格式' })
        return
      }
      const maxSize = 10 * 1024 * 1024
      if (file.size > maxSize) {
        resolve({ valid: false, error: '文件大小不能超过 10MB' })
        return
      }
      const img = new Image()
      img.onload = () => {
        const width = img.width
        const height = img.height
        const minDimension = 512
        if (width < minDimension || height < minDimension) {
          resolve({ valid: false, error: `图片尺寸过小，最小需要 ${minDimension}x${minDimension}` })
          return
        }
        const maxDimension = 4096
        if (width > maxDimension || height > maxDimension) {
          resolve({ valid: false, error: `图片尺寸过大，最大支持 ${maxDimension}x${maxDimension}` })
          return
        }
        resolve({ valid: true, info: { width, height, size: file.size, type: file.type } })
      }
      img.onerror = () => resolve({ valid: false, error: '图片加载失败，请重试' })
      img.src = URL.createObjectURL(file)
    })
  }

  const validateResultImage = (url: string): Promise<{ valid: boolean; error?: string; info?: ImageInfo }> => {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve({ valid: true, info: { width: img.width, height: img.height, size: 0, type: 'image/png' } })
      img.onerror = () => resolve({ valid: false, error: '生成图片加载失败' })
      img.src = url
    })
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) {
      const result = await validateImage(f)
      if (!result.valid || !result.info) {
        setError(result.error || '图片校验失败')
        return
      }
      setError(null)
      setPreview(URL.createObjectURL(f))
      setFile(f)
      setImageInfo(result.info)
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const f = e.dataTransfer.files?.[0]
    if (f) {
      const result = await validateImage(f)
      if (!result.valid || !result.info) {
        setError(result.error || '图片校验失败')
        return
      }
      setError(null)
      setPreview(URL.createObjectURL(f))
      setFile(f)
      setImageInfo(result.info)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const clearUpload = () => {
    setPreview(null)
    setFile(null)
    setImageInfo(null)
  }

  const handleGenerate = async () => {
    if (!file) {
      setError('请上传需要超分的图片')
      return
    }

    setError(null)
    setIsGenerating(true)
    setProgress(0)
    setResults([])

    const interval = setInterval(() => {
      setProgress(p => Math.min(p + 2, 90))
    }, 500)

    try {
      const response = await apiUpscaleImage({
        baseImage: file,
        upscaleFactor,
        n: count
      })

      clearInterval(interval)
      setProgress(100)

      if (response.images && response.images.length > 0) {
        setResults(response.images)
        const infos = await Promise.all(response.images.map((url: string) => validateResultImage(url)))
        setResultsInfo(infos.map(info => info.info || null))
      } else {
        setError('未获取到生成结果')
      }
    } catch (err: any) {
      clearInterval(interval)
      setError(err.response?.data?.error?.message || err.message || '超分失败')
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="h-[calc(100vh-64px)] flex bg-gray-50 overflow-hidden">
      {/* 左侧功能导航栏 */}
      <div className="w-20 bg-white border-r border-gray-200 flex flex-col py-4 flex-shrink-0">
        {subNavItems.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              if (item.id === 'multi' || item.id === 'upscale') {
                navigate(item.id === 'multi' ? '/image/multi' : '/image/upscale')
              } else {
                setActiveSubNav(item.id)
              }
            }}
            className={`flex flex-col items-center py-3 px-2 text-xs transition-colors ${
              activeSubNav === item.id
                ? 'bg-blue-50 text-blue-600 border-r-2 border-blue-500'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <span className="text-xl mb-1">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* 左侧：表单上传区域 */}
      <div className="w-1/3 bg-white border-r border-gray-200 flex flex-col flex-shrink-0 h-full">
        <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <h1 className="text-lg font-bold">图像超分</h1>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
          {/* 图片上传 */}
          <div>
            <Label>上传图片 *</Label>
            {error && (
              <Alert variant="destructive" className="mt-2 py-2">
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}
            <div
              className="border-2 border-dashed border-gray-300 rounded-lg p-3 mt-2 text-center cursor-pointer hover:border-gray-400 transition-colors"
              onClick={() => document.getElementById('upscale-input')?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
            >
              {preview ? (
                <div className="grid min-h-40 grid-cols-[minmax(0,1fr)_44px] items-center gap-2">
                  <img src={preview} alt="超分图片" className="max-h-40 w-full rounded object-contain" />
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      className="w-9 h-9 rounded-full bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-600 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 transition-colors"
                      onClick={(e) => { e.stopPropagation(); document.getElementById('upscale-input')?.click() }}
                    >
                      <Upload className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      className="w-9 h-9 rounded-full bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                      onClick={(e) => { e.stopPropagation(); clearUpload() }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-40 flex-col items-center justify-center gap-3">
                  <span className="text-gray-500 text-sm">拖拽或点击上传 JPG/PNG，≤10MB</span>
                </div>
              )}
            </div>
            {imageInfo && (
              <div className="mt-2 text-xs text-gray-500 space-y-1">
                <p>尺寸: {imageInfo.width} x {imageInfo.height} px</p>
                <p>大小: {formatFileSize(imageInfo.size)}</p>
                <p>格式: {imageInfo.type === 'image/jpeg' ? 'JPG' : 'PNG'}</p>
                <p>比例: {formatAspectRatio(imageInfo.width, imageInfo.height)}</p>
              </div>
            )}
            <input
              id="upscale-input"
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              onChange={(e) => { handleFileChange(e); e.currentTarget.value = '' }}
            />
          </div>

          {/* 放大倍数 */}
          <div>
            <Label className="text-sm font-medium">放大倍数</Label>
            <Select className="mt-2 h-10" value={upscaleFactor} onChange={(e) => setUpscaleFactor(Number(e.target.value))}>
              <option value={1}>1x 保持原尺寸</option>
              <option value={2}>2x 放大</option>
              <option value={3}>3x 放大</option>
              <option value={4}>4x 放大</option>
            </Select>
          </div>

          {/* 生成数量 */}
          <div>
            <Label className="text-sm font-medium">生成数量</Label>
            <Select className="mt-2 h-10" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={1}>1 张</option>
              <option value={2}>2 张</option>
              <option value={4}>4 张</option>
            </Select>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="p-5 border-t border-gray-100 flex-shrink-0">
          {isGenerating && <Progress value={progress} className="mb-3 h-1" />}
          <Button
            className="w-full h-11 text-base font-medium bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600"
            disabled={isGenerating}
            onClick={handleGenerate}
          >
            {isGenerating ? `处理中... ${Math.round(progress)}%` : '开始超分'}
          </Button>
        </div>
      </div>

      {/* 右侧：生成结果预览区域 */}
      <div className="flex-1 bg-gray-50 p-6 overflow-hidden h-full relative">
        {previewImage && (
          <div
            className="fixed inset-0 bg-black bg-opacity-80 z-50 flex flex-col items-center justify-center"
            onClick={() => { setPreviewImage(null); setPreviewScale(1); setImageOffset({ x: 0, y: 0 }) }}
          >
            <button
              onClick={(e) => { e.stopPropagation(); setPreviewImage(null); setPreviewScale(1); setImageOffset({ x: 0, y: 0 }) }}
              className="absolute top-6 right-6 w-10 h-10 bg-gray-800 hover:bg-gray-700 rounded-full flex items-center justify-center text-white text-2xl transition-colors z-[60]"
            >
              ×
            </button>
            <div
              className="mb-auto cursor-grab active:cursor-grabbing"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => { e.stopPropagation(); setIsDragging(true); setDragStart({ x: e.clientX - imageOffset.x, y: e.clientY - imageOffset.y }) }}
              onMouseMove={(e) => { if (isDragging) { e.stopPropagation(); setImageOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y }) } }}
              onMouseUp={(e) => { e.stopPropagation(); setIsDragging(false) }}
              onMouseLeave={(e) => { e.stopPropagation(); setIsDragging(false) }}
              onWheel={(e) => { e.stopPropagation(); const delta = e.deltaY > 0 ? -0.1 : 0.1; setPreviewScale(s => Math.max(0.25, Math.min(3, s + delta))) }}
            >
              <img
                src={previewImage}
                alt="放大查看"
                className="max-w-[90vw] max-h-[75vh] object-contain bg-white transition-transform duration-200 mt-20 select-none"
                style={{ transform: `scale(${previewScale}) translate(${imageOffset.x / previewScale}px, ${imageOffset.y / previewScale}px)`, transition: isDragging ? 'none' : 'transform 0.2s' }}
                draggable={false}
              />
            </div>
            {previewScale !== 1 && <div className="mb-2 text-sm text-gray-400 z-[60]">{Math.round(previewScale * 100)}%</div>}
            <div className="flex gap-2 mb-8 bg-gray-800 rounded-full px-4 py-2 z-[60]" onClick={(e) => e.stopPropagation()}>
              {results.length > 1 && (
                <button
                  onClick={() => { const i = results.indexOf(previewImage); setPreviewImage(results[(i + 1) % results.length]); setPreviewScale(1); setImageOffset({ x: 0, y: 0 }) }}
                  className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors"
                >
                  ⇝
                </button>
              )}
              <button onClick={() => setPreviewScale(s => Math.max(0.25, s - 0.25))} className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors text-xl font-bold">−</button>
              <button onClick={() => setPreviewScale(s => Math.min(3, s + 0.25))} className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors text-xl font-bold">+</button>
              <button
                onClick={() => { const i = results.indexOf(previewImage); downloadImage(previewImage, `超分结果_${i >= 0 ? i + 1 : ''}_${Date.now()}.png`) }}
                className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors text-xl"
              >
                ⬇
              </button>
            </div>
          </div>
        )}

        {!previewImage && (
          <div className="h-full flex flex-col">
            <h2 className="text-lg font-bold mb-4 flex-shrink-0">生成结果</h2>
            <div className="flex-1 overflow-y-auto min-h-0">
              {results.length === 0 && !isGenerating && (
                <div className="text-center text-gray-400 py-32">
                  <div className="text-5xl mb-3">🖼</div>
                  <p className="text-base">等待生成...</p>
                </div>
              )}
              {results.length >= 1 && (
                <div className="flex flex-wrap justify-start gap-4">
                  {results.map((url, i) => (
                    <Card
                      key={i}
                      className="w-64 overflow-hidden cursor-zoom-in hover:-translate-y-0.5 hover:shadow-lg transition-all border-none"
                      onClick={() => setPreviewImage(url)}
                    >
                      <div className="bg-gray-50 overflow-hidden">
                        <img src={url} alt={`结果 ${i + 1}`} className="w-full object-contain" />
                      </div>
                      <div className="p-3">
                        {resultsInfo[i] && (
                          <div className="text-xs text-gray-500 space-y-1">
                            <p>尺寸: {resultsInfo[i]!.width} x {resultsInfo[i]!.height} px</p>
                            <p>比例: {formatAspectRatio(resultsInfo[i]!.width, resultsInfo[i]!.height)}</p>
                          </div>
                        )}
                        <div className="mt-2">
                          <Button className="w-full text-sm" size="sm" onClick={(e) => { e.stopPropagation(); downloadImage(url, `超分结果_${i + 1}_${Date.now()}.png`) }}>
                            下载
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
              {isGenerating && (
                <div className="text-center py-32">
                  <div className="animate-spin text-5xl mb-3">⏳</div>
                  <p className="text-gray-500 text-base">正在处理中，请稍候... {Math.round(progress)}%</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}