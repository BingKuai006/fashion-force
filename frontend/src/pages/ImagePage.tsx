import { useState, useRef, useEffect } from "react"
import { useLocation, useSearchParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Card } from "@/components/ui/card"
import { X, Trash2, Upload, Users } from "lucide-react"
import { generateImage, downloadImage, getModels, upscaleImage as apiUpscaleImage, changeColor, clothingToFlat, type ModelCard } from "@/services/api"
import SideNav from "@/components/layout/SideNav"
import { imageSubNavItems } from "@/shared/sideNavConfig"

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
  const [classificationError, setClassificationError] = useState<string | null>(null)
  const [clothingError, setClothingError] = useState<string | null>(null)
  const [sceneError, setSceneError] = useState<string | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)
  const [prompt, setPrompt] = useState("")
  const [model, setModel] = useState("qwen-image-edit-plus")
  const [resolution, setResolution] = useState("1024*1024")
  const [aspectRatio, setAspectRatio] = useState("3:4")
  const [count, setCount] = useState(1)
  const [activeSubNav, setActiveSubNav] = useState('clothing')
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [previewScale, setPreviewScale] = useState(1)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [imageOffset, setImageOffset] = useState({ x: 0, y: 0 })
  const [resultsInfo, setResultsInfo] = useState<(ImageInfo | null)[]>([])
  const [isModelLibraryOpen, setIsModelLibraryOpen] = useState(false)
  const [modelLibrary, setModelLibrary] = useState<ModelCard[]>([])
  const [modelLibraryLoading, setModelLibraryLoading] = useState(false)
  const [modelLibraryError, setModelLibraryError] = useState<string | null>(null)
  const [activeModelCategory, setActiveModelCategory] = useState('所有模特')
  const [upscalePreview, setUpscalePreview] = useState<string | null>(null)
  const [upscaleFile, setUpscaleFile] = useState<File | null>(null)
  const [upscaleInfo, setUpscaleInfo] = useState<ImageInfo | null>(null)
  const [upscaleError, setUpscaleError] = useState<string | null>(null)
  const [upscaleFactor, setUpscaleFactor] = useState(2)
  const [upscaleCount, setUpscaleCount] = useState(1)

  const location = useLocation()
  const [searchParams] = useSearchParams()

  // 根据URL路径和查询参数设置activeSubNav
  useEffect(() => {
    const path = location.pathname
    const tab = searchParams.get('tab')
    if (path === '/image/color') {
      setActiveSubNav('color')
    } else if (path === '/image/pose') {
      setActiveSubNav('pose')
    } else if (path === '/image/multi') {
      setActiveSubNav('multi')
    } else if (tab === 'flat') {
      setActiveSubNav('flat')
    } else {
      setActiveSubNav('clothing')
    }
  }, [location, searchParams])

  const modelCategories = ['所有模特', '可爱活泼']
  const filteredModelLibrary = activeModelCategory === '所有模特'
    ? modelLibrary
    : modelLibrary.filter(modelItem => modelItem.tags.includes(activeModelCategory))

  const genderOptions = ['女装', '男装']
  const ageOptions = ['老人', '成人', '青少年', '大童', '中童', '小童', '幼童']
  const clothingTypeOptions = ['上装', '下装', '套装', '连体衣', '连衣裙']
  const [selectedGender, setSelectedGender] = useState<string | null>(null)
  const [selectedAge, setSelectedAge] = useState<string | null>(null)
  const [selectedClothingType, setSelectedClothingType] = useState<string | null>(null)
  const modelLibraryEmptyText = modelLibrary.length === 0
    ? '暂无可选模特，请将图片放入服务器模特目录'
    : `暂无${activeModelCategory}分类模特`

  // 将宽高转换为标准比例格式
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
    errorSetter: (error: string | null) => void
  ) => {
    const file = e.target.files?.[0]
    console.log(`[ImagePage] File selected:`, file?.name, file?.size)

    if (file) {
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
    if (file) {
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
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const clearUpload = (
    setter: (url: string | null) => void,
    fileSetter: (file: File | null) => void,
    infoSetter: (info: ImageInfo | null) => void
  ) => {
    setter(null)
    fileSetter(null)
    infoSetter(null)
  }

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
    if (modelPreview) URL.revokeObjectURL(modelPreview)
    setModelPreview(URL.createObjectURL(file))
    setModelInfo(result.info)
    setIsModelLibraryOpen(false)
  } catch (err: any) {
    setError(err.response?.data?.error?.message || err.message || '选择模特失败')
  }
}

  const handleGenerate = async () => {
    if (!clothingFile || !sceneFile || !modelFile) {
      setError('请上传所有必填图片')
      return
    }

    if (!selectedGender || !selectedAge || !selectedClothingType) {
      setClassificationError('请选择完整的分类（性别、年龄、服装类型）')
      return
    }

    setClassificationError(null)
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
        count,
        model,
        gender: selectedGender || undefined,
        age: selectedAge || undefined,
        clothingType: selectedClothingType || undefined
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

  const handleUpscale = async () => {
    if (!upscaleFile) {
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
        baseImage: upscaleFile,
        upscaleFactor,
        n: upscaleCount
      })

      clearInterval(interval)
      setProgress(100)

      if (response.images && response.images.length > 0) {
        setResults(response.images)
        const infos = await Promise.all(
          response.images.map((url: string) => validateResultImage(url))
        )
        setResultsInfo(infos.map(info => info.info || null))
      } else {
        setError('未获取到生成结果')
      }
    } catch (err: any) {
      clearInterval(interval)
      console.error('[ImagePage] Upscale error:', err)
      setError(err.response?.data?.error?.message || err.message || '超分失败')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleColor = async () => {
    if (!clothingFile || !modelFile) {
      setError('请上传衣服实拍图和模特图')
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
      const response = await changeColor({
        clothingImage: clothingFile,
        modelImage: modelFile,
        prompt,
        resolution,
        aspectRatio,
        count,
        model,
      })

      clearInterval(interval)
      setProgress(100)

      if (response.images && response.images.length > 0) {
        setResults(response.images)
        const infos = await Promise.all(
          response.images.map((url: string) => validateResultImage(url))
        )
        setResultsInfo(infos.map(info => info.info || null))
      } else {
        setError('未获取到生成结果')
      }
    } catch (err: any) {
      clearInterval(interval)
      console.error('[ImagePage] Color error:', err)
      setError(err.response?.data?.error?.message || err.message || '生成失败')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleClothingToFlat = async () => {
    if (!modelFile) {
      setError('请上传模特图')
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
      const response = await clothingToFlat({
        modelImage: modelFile,
        prompt,
        resolution,
        aspectRatio,
        count,
        model,
        clothingType: selectedClothingType || undefined,
        gender: selectedGender || undefined,
      })

      clearInterval(interval)
      setProgress(100)

      if (response.images && response.images.length > 0) {
        setResults(response.images)
        const infos = await Promise.all(
          response.images.map((url: string) => validateResultImage(url))
        )
        setResultsInfo(infos.map(info => info.info || null))
      } else {
        setError('未获取到生成结果')
      }
    } catch (err: any) {
      clearInterval(interval)
      console.error('[ImagePage] ClothingToFlat error:', err)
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
    error,
    onChange,
    onDrop,
    onDragOver,
    onClear,
    onSelectModel
  }: {
    label: string
    preview: string | null
    imageInfo: ImageInfo | null
    error?: string | null
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
    onDrop: (e: React.DragEvent) => void
    onDragOver: (e: React.DragEvent) => void
    onClear?: () => void
    onSelectModel?: () => void
  }) => {
    const inputRef = useRef<HTMLInputElement>(null)
    return (
      <div>
        <Label>{label}</Label>
        {error && (
          <Alert variant="destructive" className="mt-2 py-2">
            <AlertDescription className="text-sm">{error}</AlertDescription>
          </Alert>
        )}
        <div
          className="border-2 border-dashed border-gray-300 rounded-lg p-3 mt-2 text-center cursor-pointer hover:border-gray-400 transition-colors"
          onClick={() => inputRef.current?.click()}
          onDrop={onDrop}
          onDragOver={onDragOver}
        >
          {preview ? (
            <div className="grid min-h-40 grid-cols-[minmax(0,1fr)_44px] items-center gap-2">
              <img src={preview} alt={label} className="max-h-40 w-full rounded object-contain" />
              {onClear && (
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    className="w-9 h-9 rounded-full bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-600 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 transition-colors"
                    title="重新上传"
                    aria-label="重新上传"
                    onClick={(e) => {
                      e.stopPropagation()
                      inputRef.current?.click()
                    }}
                  >
                    <Upload className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    className="w-9 h-9 rounded-full bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                    title="删除"
                    aria-label="删除"
                    onClick={(e) => {
                      e.stopPropagation()
                      onClear()
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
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
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          onChange={(e) => {
            onChange(e)
            e.currentTarget.value = ''
          }}
        />
      </div>
    )
  }

  return (
    <div className="h-[calc(100vh-64px)] flex bg-gray-50 overflow-hidden">
      <Dialog open={isModelLibraryOpen} onOpenChange={setIsModelLibraryOpen}>
        <DialogContent className="w-screen h-screen max-w-none m-0 rounded-none">
          <DialogHeader className="border-b border-gray-100 px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <DialogTitle className="text-white">选择模特</DialogTitle>
              <button
                type="button"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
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
                  aria-pressed={activeModelCategory === category}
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

          <div className="max-h-[calc(100vh-120px)] overflow-y-auto px-3 py-4">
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
              <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(256px, 1fr))' }}>
                {filteredModelLibrary.map(modelItem => (
                  <Card
                    key={modelItem.id}
                    role="button"
                    tabIndex={0}
                    className="w-64 overflow-hidden cursor-pointer hover:-translate-y-0.5 hover:shadow-lg transition-all"
                    onClick={() => handleSelectModel(modelItem)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectModel(modelItem)
                      }
                    }}
                  >
                    <div className="aspect-[12/16] bg-gray-50 overflow-hidden">
                      <img
                        src={modelItem.imageUrl}
                        alt={modelItem.name}
                        className="w-full h-full object-contain"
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

      <SideNav items={imageSubNavItems} activeId={activeSubNav} onChange={setActiveSubNav} variant="purple" />

      {/* 主内容区域 - 左右两大模块 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧：表单上传区域 */}
        <div className="w-1/3 bg-white border-r border-gray-100 flex flex-col flex-shrink-0 h-full">
          <div className="px-5 py-4 border-b border-gray-100 flex-shrink-0">
            <h1 className="text-lg font-bold">{imageSubNavItems.find(i => i.id === activeSubNav)?.label}</h1>
          </div>

          {activeSubNav === 'upscale' ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
              <UploadZone
                label="上传图片 *"
                preview={upscalePreview}
                imageInfo={upscaleInfo}
                error={upscaleError}
                onChange={(e) => handleFileChange(e, setUpscalePreview, setUpscaleFile, setUpscaleInfo, setUpscaleError)}
                onDrop={(e) => handleDrop(e, setUpscalePreview, setUpscaleFile, setUpscaleInfo, setUpscaleError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setUpscalePreview, setUpscaleFile, setUpscaleInfo)}
              />

              <div>
                <Label className="text-sm font-medium">放大倍数</Label>
                <Select className="mt-2 h-10" value={upscaleFactor} onChange={(e) => setUpscaleFactor(Number(e.target.value))}>
                  <option value={1}>1x 保持原尺寸</option>
                  <option value={2}>2x 放大</option>
                  <option value={3}>3x 放大</option>
                  <option value={4}>4x 放大</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">生成数量</Label>
                <Select className="mt-2 h-10" value={upscaleCount} onChange={(e) => setUpscaleCount(Number(e.target.value))}>
                  <option value={1}>1 张</option>
                  <option value={2}>2 张</option>
                  <option value={4}>4 张</option>
                </Select>
              </div>
            </div>
          ) : activeSubNav === 'color' ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
              <UploadZone
                label="衣服实拍图 *"
                preview={clothingPreview}
                imageInfo={clothingInfo}
                error={clothingError}
                onChange={(e) => handleFileChange(e, setClothingPreview, setClothingFile, setClothingInfo, setClothingError)}
                onDrop={(e) => handleDrop(e, setClothingPreview, setClothingFile, setClothingInfo, setClothingError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setClothingPreview, setClothingFile, setClothingInfo)}
              />

              <UploadZone
                label="模特图 *"
                preview={modelPreview}
                imageInfo={modelInfo}
                error={modelError}
                onChange={(e) => handleFileChange(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
                onDrop={(e) => handleDrop(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo)}
                onSelectModel={openModelLibrary}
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
                <Label className="text-sm font-medium">模型选择</Label>
                <Select className="mt-2 h-10" value={model} onChange={(e) => setModel(e.target.value)}>
                  <option value="qwen-image-2.0">qwen-image-2.0 (DashScope)</option>
                  <option value="qwen-image-2.0-pro">qwen-image-2.0-pro (DashScope)</option>
                  <option value="qwen-image-edit-plus">qwen-image-edit-plus (DashScope)</option>
                  <option value="gpt-image-2-all">GPT-Image-2-All (APIYI)</option>
                  <option value="gpt-image-2-vip">GPT-Image-2-VIP (APIYI)</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">清晰度</Label>
                <Select className="mt-2 h-10" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                  <option value="720*720">720p (720×720)</option>
                  <option value="1024*1024">1K (1024×1024)</option>
                  <option value="2048*2048">2K (2048×2048)</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">尺寸比例</Label>
                <Select className="mt-2 h-10" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)}>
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

              <div>
                <Label className="text-sm font-medium">生成数量</Label>
                <Select className="mt-2 h-10" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  <option value={1}>1 张</option>
                  <option value={2}>2 张</option>
                  <option value={4}>4 张</option>
                </Select>
              </div>
            </div>
          ) : activeSubNav === 'flat' ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
              <UploadZone
                label="模特图 *"
                preview={modelPreview}
                imageInfo={modelInfo}
                error={modelError}
                onChange={(e) => handleFileChange(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
                onDrop={(e) => handleDrop(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo)}
              />

              <div className="space-y-3">
                <Label className="text-sm font-medium">请选择分类（选填）</Label>
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-gray-500 mb-1.5">性别</div>
                    <div className="flex flex-wrap gap-2">
                      {genderOptions.map(option => (
                        <button
                          key={option}
                          type="button"
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors border ${
                            selectedGender === option
                              ? 'bg-blue-50 border-blue-500 text-blue-600'
                              : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                          }`}
                          onClick={() => setSelectedGender(selectedGender === option ? null : option)}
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
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors border ${
                            selectedClothingType === option
                              ? 'bg-blue-50 border-blue-500 text-blue-600'
                              : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                          }`}
                          onClick={() => setSelectedClothingType(selectedClothingType === option ? null : option)}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <Label className="text-sm font-medium">提示词（选填）</Label>
                <Input
                  placeholder="补充描述，如领口样式、口袋位置等，最多500字符"
                  className="mt-2 h-10"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  maxLength={500}
                />
              </div>

              <div>
                <Label className="text-sm font-medium">模型选择</Label>
                <Select className="mt-2 h-10" value={model} onChange={(e) => setModel(e.target.value)}>
                  <option value="qwen-image-2.0">qwen-image-2.0 (DashScope)</option>
                  <option value="qwen-image-2.0-pro">qwen-image-2.0-pro (DashScope)</option>
                  <option value="qwen-image-edit-plus">qwen-image-edit-plus (DashScope)</option>
                  <option value="gpt-image-2-all">GPT-Image-2-All (APIYI)</option>
                  <option value="gpt-image-2-vip">GPT-Image-2-VIP (APIYI)</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">清晰度</Label>
                <Select className="mt-2 h-10" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                  <option value="720*720">720p (720×720)</option>
                  <option value="1024*1024">1K (1024×1024)</option>
                  <option value="2048*2048">2K (2048×2048)</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">尺寸比例</Label>
                <Select className="mt-2 h-10" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)}>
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

              <div>
                <Label className="text-sm font-medium">生成数量</Label>
                <Select className="mt-2 h-10" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  <option value={1}>1 张</option>
                  <option value={2}>2 张</option>
                  <option value={4}>4 张</option>
                </Select>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
              <UploadZone
                label="服装实拍图 *"
                preview={clothingPreview}
                imageInfo={clothingInfo}
                error={clothingError}
                onChange={(e) => handleFileChange(e, setClothingPreview, setClothingFile, setClothingInfo, setClothingError)}
                onDrop={(e) => handleDrop(e, setClothingPreview, setClothingFile, setClothingInfo, setClothingError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setClothingPreview, setClothingFile, setClothingInfo)}
              />

              <div className="space-y-3">
                <Label className="text-sm font-medium">请选择分类</Label>
                {classificationError && (
                  <Alert variant="destructive" className="py-2">
                    <AlertDescription className="text-sm">{classificationError}</AlertDescription>
                  </Alert>
                )}
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-gray-500 mb-1.5">性别</div>
                    <div className="flex flex-wrap gap-2">
                      {genderOptions.map(option => (
                        <button
                          key={option}
                          type="button"
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors border ${
                            selectedGender === option
                              ? 'bg-blue-50 border-blue-500 text-blue-600'
                              : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                          }`}
                          onClick={() => { setSelectedGender(option); setClassificationError(null) }}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1.5">年龄</div>
                    <div className="flex flex-wrap gap-2">
                      {ageOptions.map(option => (
                        <button
                          key={option}
                          type="button"
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors border ${
                            selectedAge === option
                              ? 'bg-blue-50 border-blue-500 text-blue-600'
                              : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                          }`}
                          onClick={() => { setSelectedAge(option); setClassificationError(null) }}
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
                          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors border ${
                            selectedClothingType === option
                              ? 'bg-blue-50 border-blue-500 text-blue-600'
                              : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                          }`}
                          onClick={() => { setSelectedClothingType(option); setClassificationError(null) }}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <UploadZone
                label="场景参考图 *"
                preview={scenePreview}
                imageInfo={sceneInfo}
                error={sceneError}
                onChange={(e) => handleFileChange(e, setScenePreview, setSceneFile, setSceneInfo, setSceneError)}
                onDrop={(e) => handleDrop(e, setScenePreview, setSceneFile, setSceneInfo, setSceneError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setScenePreview, setSceneFile, setSceneInfo)}
              />

              <UploadZone
                label="模特图 *"
                preview={modelPreview}
                imageInfo={modelInfo}
                error={modelError}
                onChange={(e) => handleFileChange(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
                onDrop={(e) => handleDrop(e, setModelPreview, setModelFile, setModelInfo, setModelError)}
                onDragOver={handleDragOver}
                onClear={() => clearUpload(setModelPreview, setModelFile, setModelInfo)}
                onSelectModel={openModelLibrary}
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
                <Label className="text-sm font-medium">模型选择</Label>
                <Select className="mt-2 h-10" value={model} onChange={(e) => setModel(e.target.value)}>
                  <option value="qwen-image-2.0">qwen-image-2.0 (DashScope)</option>
                  <option value="qwen-image-2.0-pro">qwen-image-2.0-pro (DashScope)</option>
                  <option value="qwen-image-edit-plus">qwen-image-edit-plus (DashScope)</option>
                  <option value="gpt-image-2-all">GPT-Image-2-All (APIYI)</option>
                  <option value="gpt-image-2-vip">GPT-Image-2-VIP (APIYI)</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">清晰度</Label>
                <Select className="mt-2 h-10" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                  <option value="720*720">720p (720×720)</option>
                  <option value="1024*1024">1K (1024×1024)</option>
                  <option value="2048*2048">2K (2048×2048)</option>
                  <option value="4096*4096">4K (4096×4096)</option>
                </Select>
              </div>

              <div>
                <Label className="text-sm font-medium">尺寸比例</Label>
                <Select className="mt-2 h-10" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)}>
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

              <div>
                <Label className="text-sm font-medium">生成数量</Label>
                <Select className="mt-2 h-10" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  <option value={1}>1 张</option>
                  <option value={2}>2 张</option>
                  <option value={4}>4 张</option>
                </Select>
              </div>
            </div>
          )}

          {/* 底部生成按钮 */}
          <div className="p-5 border-t border-gray-100 flex-shrink-0">
            {error && (
              <Alert variant="destructive" className="mb-3 py-2">
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}
            {isGenerating && <Progress value={progress} className="mb-3 h-1" />}
            <Button
              className="w-full h-11 text-base font-medium bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600"
              disabled={isGenerating}
              onClick={activeSubNav === 'upscale' ? handleUpscale : activeSubNav === 'color' ? handleColor : activeSubNav === 'flat' ? handleClothingToFlat : handleGenerate}
            >
              {isGenerating ? `处理中... ${Math.round(progress)}%` : activeSubNav === 'upscale' ? '开始超分' : activeSubNav === 'color' ? '开始生成' : activeSubNav === 'flat' ? '开始生成' : '开始生成'}
            </Button>
          </div>
        </div>

        {/* 右侧：生成结果预览区域 */}
        <div className="flex-1 bg-gray-50 p-6 overflow-hidden h-full relative">
          {/* 全屏图片预览模态框 */}
          {previewImage && (
            <div
              className="fixed inset-0 bg-black bg-opacity-80 z-50 flex flex-col items-center justify-center"
              onClick={() => {
                setPreviewImage(null)
                setPreviewScale(1)
                setImageOffset({ x: 0, y: 0 })
              }}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setPreviewImage(null)
                  setPreviewScale(1)
                  setImageOffset({ x: 0, y: 0 })
                }}
                className="absolute top-6 right-6 w-10 h-10 bg-gray-800 hover:bg-gray-700 rounded-full flex items-center justify-center text-white text-2xl transition-colors z-[60]"
              >
                ×
              </button>
              <div
                className="mb-auto cursor-grab active:cursor-grabbing"
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  setIsDragging(true)
                  setDragStart({ x: e.clientX - imageOffset.x, y: e.clientY - imageOffset.y })
                }}
                onMouseMove={(e) => {
                  if (isDragging) {
                    e.stopPropagation()
                    setImageOffset({
                      x: e.clientX - dragStart.x,
                      y: e.clientY - dragStart.y
                    })
                  }
                }}
                onMouseUp={(e) => {
                  e.stopPropagation()
                  setIsDragging(false)
                }}
                onMouseLeave={(e) => {
                  e.stopPropagation()
                  setIsDragging(false)
                }}
                onWheel={(e) => {
                  e.stopPropagation()
                  const delta = e.deltaY > 0 ? -0.1 : 0.1
                  setPreviewScale(s => Math.max(0.25, Math.min(3, s + delta)))
                }}
              >
                <img
                  src={previewImage}
                  alt="放大查看"
                  className="max-w-[90vw] max-h-[75vh] object-contain bg-white transition-transform duration-200 mt-20 select-none"
                  style={{
                    transform: `scale(${previewScale}) translate(${imageOffset.x / previewScale}px, ${imageOffset.y / previewScale}px)`,
                    transition: isDragging ? 'none' : 'transform 0.2s'
                  }}
                  draggable={false}
                />
              </div>
              {/* 缩放比例提示 */}
              {previewScale !== 1 && (
                <div className="mb-2 text-sm text-gray-400 z-[60]">
                  {Math.round(previewScale * 100)}%
                </div>
              )}
              <div className="flex gap-2 mb-8 bg-gray-800 rounded-full px-4 py-2 z-[60]" onClick={(e) => e.stopPropagation()}>
                {/* 下一张（多图时显示） */}
                {results.length > 1 && (
                  <button
                    onClick={() => {
                      const currentIndex = results.indexOf(previewImage)
                      const nextIndex = (currentIndex + 1) % results.length
                      setPreviewImage(results[nextIndex])
                      setPreviewScale(1)
                      setImageOffset({ x: 0, y: 0 })
                    }}
                    className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors"
                    title="下一张"
                  >
                    ⇝
                  </button>
                )}
                {/* 缩小 */}
                <button
                  onClick={() => setPreviewScale(s => Math.max(0.25, s - 0.25))}
                  className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors text-xl font-bold"
                  title="缩小"
                >
                  −
                </button>
                {/* 放大 */}
                <button
                  onClick={() => setPreviewScale(s => Math.min(3, s + 0.25))}
                  className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors text-xl font-bold"
                  title="放大"
                >
                  +
                </button>
                {/* 下载 */}
                <button
                  onClick={() => {
                    const index = results.indexOf(previewImage)
                    downloadImage(previewImage, `生成结果_${index >= 0 ? index + 1 : ''}_${Date.now()}.png`)
                  }}
                  className="w-10 h-10 flex items-center justify-center text-white hover:bg-gray-700 rounded-full transition-colors text-xl"
                  title="下载"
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

                {(results.length >= 1) && (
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
                            <Button
                              className="w-full text-sm"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                downloadImage(url, `生成结果_${i + 1}_${Date.now()}.png`)
                              }}
                            >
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
