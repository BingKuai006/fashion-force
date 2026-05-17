import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateImage } from "@/services/api"

const subNavItems = [
  { id: 'clothing', label: '模特换衣', icon: '👕' },
  { id: 'multi', label: '多件换衣', icon: '👔' },
  { id: 'double', label: '双人换衣', icon: '👫' },
  { id: 'set', label: '套图', icon: '📦' },
  { id: 'flat', label: '服装转平铺', icon: '👚' },
  { id: '3d', label: '服装3D', icon: '🎽' },
  { id: 'batch', label: '批量出图', icon: '📋' },
]

interface ImageInfo {
  width: number
  height: number
  size: number
  type: string
}

export default function ImagePage() {
  const [clothingPreview, setClothingPreview] = useState<string | null>(null)
  const [scenePreview, setScenePreview] = useState<string | null>(null)
  const [modelPreview, setModelPreview] = useState<string | null>(null)
  const [clothingFile, setClothingFile] = useState<File | null>(null)
  const [sceneFile, setSceneFile] = useState<File | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)
  const [clothingInfo, setClothingInfo] = useState<ImageInfo | null>(null)
  const [sceneInfo, setSceneInfo] = useState<ImageInfo | null>(null)
  const [modelInfo, setModelInfo] = useState<ImageInfo | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [prompt, setPrompt] = useState("")
  const [resolution, setResolution] = useState("1024*1024")
  const [aspectRatio, setAspectRatio] = useState("16:9")
  const [count, setCount] = useState(1)
  const [activeSubNav, setActiveSubNav] = useState('clothing')
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [resultsInfo, setResultsInfo] = useState<(ImageInfo | null)[]>([])

  const validateResultImage = (url: string): Promise<{ valid: boolean; error?: string; info?: ImageInfo }> => {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        resolve({
          valid: true,
          info: {
            width: img.width,
            height: img.height,
            size: 0, // 远程图片无法直接获取大小
            type: 'image/png' // 默认假设为PNG
          }
        })
      }
      img.onerror = () => {
        resolve({ valid: false, error: '生成图片加载失败' })
      }
      img.src = url
    })
  }

  const validateImage = (file: File): Promise<{ valid: boolean; error?: string; info?: ImageInfo }> => {
    return new Promise((resolve) => {
      // 格式校验
      const allowedTypes = ['image/jpeg', 'image/png']
      if (!allowedTypes.includes(file.type)) {
        resolve({ valid: false, error: '仅支持 JPG/PNG 格式' })
        return
      }

      // 大小校验 (10MB)
      const maxSize = 10 * 1024 * 1024
      if (file.size > maxSize) {
        resolve({ valid: false, error: '文件大小不能超过 10MB' })
        return
      }

      // 加载图片获取尺寸
      const img = new Image()
      img.onload = () => {
        const width = img.width
        const height = img.height

        // 最小尺寸校验
        const minDimension = 512
        if (width < minDimension || height < minDimension) {
          resolve({
            valid: false,
            error: `图片尺寸过小，最小需要 ${minDimension}x${minDimension}`
          })
          return
        }

        // 最大尺寸校验
        const maxDimension = 4096
        if (width > maxDimension || height > maxDimension) {
          resolve({
            valid: false,
            error: `图片尺寸过大，最大支持 ${maxDimension}x${maxDimension}`
          })
          return
        }

        resolve({
          valid: true,
          info: {
            width,
            height,
            size: file.size,
            type: file.type
          }
        })
      }

      img.onerror = () => {
        resolve({ valid: false, error: '图片加载失败，请重试' })
      }

      img.src = URL.createObjectURL(file)
    })
  }

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string | null) => void,
    fileSetter: (file: File | null) => void,
    infoSetter: (info: ImageInfo | null) => void,
    fieldName: string
  ) => {
    const file = e.target.files?.[0]
    console.log(`[ImagePage] File selected for ${fieldName}:`, file?.name, file?.size)

    if (file) {
      const result = await validateImage(file)

      if (!result.valid || !result.info) {
        setError(result.error || '图片校验失败')
        return
      }

      setError(null)
      setter(URL.createObjectURL(file))
      fileSetter(file)
      infoSetter(result.info)
    }
  }

  const handleDrop = async (
    e: React.DragEvent,
    setter: (url: string | null) => void,
    fileSetter: (file: File | null) => void,
    infoSetter: (info: ImageInfo | null) => void
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (file) {
      const result = await validateImage(file)

      if (!result.valid || !result.info) {
        setError(result.error || '图片校验失败')
        return
      }

      setError(null)
      setter(URL.createObjectURL(file))
      fileSetter(file)
      infoSetter(result.info)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleGenerate = async () => {
    if (!clothingFile || !sceneFile || !modelFile) {
      setError('请上传所有必填图片')
      return
    }

    setIsGenerating(true)
    setProgress(0)
    setError(null)
    setResults([])

    const interval = setInterval(() => {
      setProgress(p => Math.min(p + 2, 90))
    }, 500)

    try {
      const response = await generateImage({
        clothingImage: clothingFile,
        sceneImage: sceneFile,
        modelImage: modelFile,
        prompt,
        resolution,
        aspectRatio,
        count
      })

      clearInterval(interval)
      setProgress(100)

      if (response.images && response.images.length > 0) {
        setResults(response.images)

        // 校验生成的图片并获取信息
        const infos = await Promise.all(
          response.images.map((url: string) => validateResultImage(url))
        )
        setResultsInfo(infos.map(info => info.info || null))
      } else {
        setError('未获取到生成结果')
      }
    } catch (err: any) {
      clearInterval(interval)
      console.error('[ImagePage] Generate error:', err)
      setError(err.response?.data?.error?.message || err.message || '生成失败')
    } finally {
      setIsGenerating(false)
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
  }

  const UploadZone = ({
    label,
    preview,
    imageInfo,
    onChange,
    onDrop,
    onDragOver
  }: {
    label: string
    preview: string | null
    imageInfo: ImageInfo | null
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
    onDrop: (e: React.DragEvent) => void
    onDragOver: (e: React.DragEvent) => void
  }) => {
    const inputRef = useRef<HTMLInputElement>(null)
    return (
      <div>
        <Label>{label}</Label>
        <div
          className="border-2 border-dashed border-gray-300 rounded-lg p-6 mt-2 text-center cursor-pointer hover:border-gray-400 transition-colors"
          onClick={() => inputRef.current?.click()}
          onDrop={onDrop}
          onDragOver={onDragOver}
        >
          {preview ? (
            <img src={preview} alt={label} className="max-h-32 mx-auto rounded object-contain" />
          ) : (
            <span className="text-gray-500 text-sm">拖拽或点击上传 JPG/PNG，≤10MB</span>
          )}
        </div>
        {imageInfo && (
          <div className="mt-2 text-xs text-gray-500 space-y-1">
            <p>尺寸: {imageInfo.width} x {imageInfo.height} px</p>
            <p>大小: {formatFileSize(imageInfo.size)}</p>
            <p>格式: {imageInfo.type === 'image/jpeg' ? 'JPG' : 'PNG'}</p>
            <p>比例: {(imageInfo.width / imageInfo.height).toFixed(2)} ({imageInfo.width > imageInfo.height ? '横图' : imageInfo.width < imageInfo.height ? '竖图' : '正方形'})</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          onChange={onChange}
        />
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-64px)] flex bg-gray-50 overflow-hidden">
      {/* 左侧功能导航栏 */}
      <div className="w-20 bg-white border-r border-gray-200 flex flex-col py-4 flex-shrink-0">
        {subNavItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveSubNav(item.id)}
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

      {/* 主内容区域 - 左右两大模块 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧：表单上传区域 */}
        <div className="w-96 bg-white border-r border-gray-200 flex flex-col flex-shrink-0 h-full">
          <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
            <h1 className="text-lg font-bold">制作图片 - {subNavItems.find(i => i.id === activeSubNav)?.label}</h1>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
            <UploadZone
              label="服装实拍图 *"
              preview={clothingPreview}
              imageInfo={clothingInfo}
              onChange={(e) => handleFileChange(e, setClothingPreview, setClothingFile, setClothingInfo, 'clothingImage')}
              onDrop={(e) => handleDrop(e, setClothingPreview, setClothingFile, setClothingInfo)}
              onDragOver={handleDragOver}
            />

            <UploadZone
              label="场景参考图 *"
              preview={scenePreview}
              imageInfo={sceneInfo}
              onChange={(e) => handleFileChange(e, setScenePreview, setSceneFile, setSceneInfo, 'sceneImage')}
              onDrop={(e) => handleDrop(e, setScenePreview, setSceneFile, setSceneInfo)}
              onDragOver={handleDragOver}
            />

            <UploadZone
              label="模特图 *"
              preview={modelPreview}
              imageInfo={modelInfo}
              onChange={(e) => handleFileChange(e, setModelPreview, setModelFile, setModelInfo, 'modelImage')}
              onDrop={(e) => handleDrop(e, setModelPreview, setModelFile, setModelInfo)}
              onDragOver={handleDragOver}
            />

            <div>
              <Label className="text-sm font-medium">提示词（选填）</Label>
              <Input
                placeholder="补充描述，最多500字符"
                className="mt-2 h-10"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={500}
              />
            </div>

            <div>
              <Label className="text-sm font-medium">清晰度</Label>
              <Select className="mt-2 h-10" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                <option value="720*720">720p (720×720)</option>
                <option value="1024*1024">1080p (1024×1024)</option>
                <option value="2048*2048">2K (2048×2048)</option>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-medium">尺寸比例</Label>
              <Select className="mt-2 h-10" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)}>
                <option value="1:1">1:1 (方形)</option>
                <option value="16:9">16:9 (宽屏)</option>
                <option value="9:16">9:16 (竖屏)</option>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-medium">生成数量</Label>
              <Select className="mt-2 h-10" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                <option value={1}>1 张</option>
                <option value={2}>2 张</option>
                <option value={4}>4 张</option>
              </Select>
            </div>
          </div>

          {/* 底部生成按钮 */}
          <div className="p-5 border-t border-gray-100 flex-shrink-0">
            {error && (
              <Alert className="mb-3 py-2">
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}
            {isGenerating && <Progress value={progress} className="mb-3 h-1" />}
            <Button
              className="w-full h-11 text-base font-medium bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600"
              disabled={isGenerating}
              onClick={handleGenerate}
            >
              {isGenerating ? `生成中... ${Math.round(progress)}%` : '开始生成'}
            </Button>
          </div>
        </div>

        {/* 右侧：生成结果预览区域 */}
        <div className="flex-1 bg-gray-50 p-6 overflow-hidden h-full">
          {previewImage ? (
            <div className="h-full flex flex-col">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold">查看大图</h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreviewImage(null)}
                >
                  返回结果
                </Button>
              </div>
              <div className="flex-1 flex flex-col items-center justify-center overflow-hidden">
                <img
                  src={previewImage}
                  alt="放大查看"
                  className="max-w-full max-h-[calc(100%-60px)] object-contain rounded-lg shadow-lg"
                />
                {(() => {
                  const index = results.indexOf(previewImage)
                  const info = index >= 0 ? resultsInfo[index] : null
                  if (info) {
                    return (
                      <div className="mt-4 text-sm text-gray-500 text-center space-y-1">
                        <p>尺寸: {info.width} x {info.height} px</p>
                        <p>比例: {(info.width / info.height).toFixed(2)} ({info.width > info.height ? '横图' : info.width < info.height ? '竖图' : '正方形'})</p>
                      </div>
                    )
                  }
                  return null
                })()}
              </div>
              <div className="flex justify-center mt-4">
                <Button
                  onClick={() => {
                    const link = document.createElement('a')
                    link.href = previewImage
                    link.download = `生成结果_${Date.now()}.png`
                    link.click()
                  }}
                >
                  下载图片
                </Button>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col">
              <h2 className="text-lg font-bold mb-4">生成结果</h2>

              <div className="flex-1 flex items-start justify-center">
                {results.length === 0 && !isGenerating && (
                  <div className="text-center text-gray-400 py-32">
                    <div className="text-5xl mb-3">🖼</div>
                    <p className="text-base">等待生成...</p>
                  </div>
                )}

                {results.length === 1 && (
                  <div className="flex flex-col items-center">
                    <div className="bg-white rounded-xl shadow-lg p-4 max-w-md">
                      <img src={results[0]} alt="生成结果" className="w-full rounded-lg" />
                    </div>
                    {resultsInfo[0] && (
                      <div className="mt-3 text-xs text-gray-500 text-center space-y-1">
                        <p>尺寸: {resultsInfo[0].width} x {resultsInfo[0].height} px</p>
                        <p>比例: {(resultsInfo[0].width / resultsInfo[0].height).toFixed(2)} ({resultsInfo[0].width > resultsInfo[0].height ? '横图' : resultsInfo[0].width < resultsInfo[0].height ? '竖图' : '正方形'})</p>
                      </div>
                    )}
                    <div className="flex gap-3 mt-4">
                      <Button
                        className="px-6"
                        onClick={() => setPreviewImage(results[0])}
                      >
                        放大查看
                      </Button>
                      <Button
                        className="px-6"
                        onClick={() => {
                          const link = document.createElement('a')
                          link.href = results[0]
                          link.download = `生成结果_${Date.now()}.png`
                          link.click()
                        }}
                      >
                        下载图片
                      </Button>
                    </div>
                  </div>
                )}

                {results.length > 1 && (
                  <div className="flex flex-wrap gap-4 justify-center w-full">
                    {results.map((url, i) => (
                      <div key={i} className="bg-white rounded-xl shadow-lg p-3 w-64">
                        <img src={url} alt={`结果 ${i + 1}`} className="w-full rounded-lg" />
                        {resultsInfo[i] && (
                          <div className="mt-2 text-xs text-gray-500 text-center space-y-1">
                            <p>尺寸: {resultsInfo[i]!.width} x {resultsInfo[i]!.height} px</p>
                            <p>比例: {(resultsInfo[i]!.width / resultsInfo[i]!.height).toFixed(2)}</p>
                          </div>
                        )}
                        <div className="flex gap-2 mt-2">
                          <Button
                            className="flex-1 text-sm"
                            size="sm"
                            onClick={() => setPreviewImage(url)}
                          >
                            放大查看
                          </Button>
                          <Button
                            className="flex-1 text-sm"
                            size="sm"
                            onClick={() => {
                              const link = document.createElement('a')
                              link.href = url
                              link.download = `生成结果_${i + 1}_${Date.now()}.png`
                              link.click()
                            }}
                          >
                            下载
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {isGenerating && (
                  <div className="text-center py-32">
                    <div className="animate-spin text-5xl mb-3">⏳</div>
                    <p className="text-gray-500 text-base">正在生成中，请稍候... {Math.round(progress)}%</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
