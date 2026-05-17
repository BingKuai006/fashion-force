import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateImage } from "@/services/api"

export default function ImagePage() {
  const [clothingPreview, setClothingPreview] = useState<string | null>(null)
  const [scenePreview, setScenePreview] = useState<string | null>(null)
  const [modelPreview, setModelPreview] = useState<string | null>(null)

  // 存储文件对象（不只是 preview URL）
  const [clothingFile, setClothingFile] = useState<File | null>(null)
  const [sceneFile, setSceneFile] = useState<File | null>(null)
  const [modelFile, setModelFile] = useState<File | null>(null)

  const [isGenerating, setIsGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const [prompt, setPrompt] = useState("")
  const [resolution, setResolution] = useState("1024*1024")
  const [aspectRatio, setAspectRatio] = useState("16:9")
  const [count, setCount] = useState(1)

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string | null) => void,
    fileSetter: (file: File | null) => void,
    fieldName: string
  ) => {
    const file = e.target.files?.[0]
    console.log(`[ImagePage] File selected for ${fieldName}:`, file?.name, file?.size)
    if (file) {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        setError('仅支持 JPG/PNG 格式')
        return
      }
      if (file.size > 10 * 1024 * 1024) {
        setError('文件大小不能超过 10MB')
        return
      }
      setError(null)
      setter(URL.createObjectURL(file))
      fileSetter(file)
    }
  }

  const handleDrop = (
    e: React.DragEvent,
    setter: (url: string | null) => void,
    fileSetter: (file: File | null) => void
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (file) {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        setError('仅支持 JPG/PNG 格式')
        return
      }
      if (file.size > 10 * 1024 * 1024) {
        setError('文件大小不能超过 10MB')
        return
      }
      setError(null)
      setter(URL.createObjectURL(file))
      fileSetter(file)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleGenerate = async () => {
    console.log('[ImagePage] Files:', {
      clothing: clothingFile?.name,
      scene: sceneFile?.name,
      model: modelFile?.name
    })

    if (!clothingFile || !sceneFile || !modelFile) {
      setError('请上传所有必填图片')
      return
    }

    setIsGenerating(true)
    setProgress(0)
    setError(null)
    setResults([])

    // 模拟进度条（真实 API 不支持进度回调，这里做 UX 处理）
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

  const UploadZone = ({
    label,
    preview,
    onChange,
    onDrop,
    onDragOver
  }: {
    label: string
    preview: string | null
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
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-3xl font-bold mb-8">制作图片 - 换衣功能</h1>

      <div className="grid grid-cols-2 gap-8">
        {/* 左侧：输入表单 */}
        <Card>
          <CardHeader>
            <CardTitle>上传图片</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <UploadZone
              label="服装实拍图 *"
              preview={clothingPreview}
              onChange={(e) => handleFileChange(e, setClothingPreview, setClothingFile, 'clothingImage')}
              onDrop={(e) => handleDrop(e, setClothingPreview, setClothingFile)}
              onDragOver={handleDragOver}
            />

            <UploadZone
              label="场景参考图 *"
              preview={scenePreview}
              onChange={(e) => handleFileChange(e, setScenePreview, setSceneFile, 'sceneImage')}
              onDrop={(e) => handleDrop(e, setScenePreview, setSceneFile)}
              onDragOver={handleDragOver}
            />

            <UploadZone
              label="模特图 *"
              preview={modelPreview}
              onChange={(e) => handleFileChange(e, setModelPreview, setModelFile, 'modelImage')}
              onDrop={(e) => handleDrop(e, setModelPreview, setModelFile)}
              onDragOver={handleDragOver}
            />

            {/* 提示词 */}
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

            {/* 清晰度 */}
            <div>
              <Label>清晰度</Label>
              <Select className="mt-2" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                <option value="720*720">720p (720×720)</option>
                <option value="1024*1024">1080p (1024×1024)</option>
                <option value="2048*2048">2K (2048×2048)</option>
              </Select>
            </div>

            {/* 尺寸比例 */}
            <div>
              <Label>尺寸比例</Label>
              <Select className="mt-2" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)}>
                <option value="1:1">1:1 (方形)</option>
                <option value="16:9">16:9 (宽屏)</option>
                <option value="9:16">9:16 (竖屏)</option>
              </Select>
            </div>

            {/* 生成数量 */}
            <div>
              <Label>生成数量</Label>
              <Select className="mt-2" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                <option value={1}>1 张</option>
                <option value={2}>2 张</option>
                <option value={4}>4 张</option>
              </Select>
            </div>

            {/* 生成按钮 */}
            <Button
              className="w-full"
              disabled={isGenerating}
              onClick={handleGenerate}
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
            {error && (
              <Alert className="mb-4">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {results.length === 0 && !isGenerating && (
              <div className="text-center text-gray-400 py-12">
                等待生成...
              </div>
            )}
            {results.length === 1 && (
              <div className="space-y-4">
                <img src={results[0]} alt="生成结果" className="w-full rounded-lg" />
                <a href={results[0]} target="_blank" rel="noopener noreferrer">
                  <Button className="w-full">在新窗口查看大图</Button>
                </a>
              </div>
            )}
            {results.length > 1 && (
              <div className="grid grid-cols-2 gap-4">
                {results.map((url, i) => (
                  <div key={i} className="space-y-2">
                    <img src={url} alt={`结果 ${i + 1}`} className="w-full rounded-lg" />
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      <Button className="w-full" size="sm">查看大图</Button>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}