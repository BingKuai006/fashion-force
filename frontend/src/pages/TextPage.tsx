import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateText } from "@/services/api"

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

export default function TextPage() {
  const [productPreview, setProductPreview] = useState<string | null>(null)
  const [productImage, setProductImage] = useState<File | null>(null)
  const [imageMeta, setImageMeta] = useState<{ width: number; height: number } | null>(null)
  const [productInfo, setProductInfo] = useState("")
  const [targetAudience, setTargetAudience] = useState("")
  const [style, setStyle] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [result, setResult] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const imageRef = useRef<HTMLInputElement>(null)

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const validation = await validateImage(file)
    if (!validation.valid) {
      setError(validation.error || '图片校验失败')
      return
    }

    setError(null)
    setProductPreview(URL.createObjectURL(file))
    setProductImage(file)
    setImageMeta({ width: validation.width, height: validation.height })
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (!file) return

    const validation = await validateImage(file)
    if (!validation.valid) {
      setError(validation.error || '图片校验失败')
      return
    }

    setError(null)
    setProductPreview(URL.createObjectURL(file))
    setProductImage(file)
    setImageMeta({ width: validation.width, height: validation.height })
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleSubmit = async () => {
    if (!productImage) {
      setError('请上传服装图片')
      return
    }

    if (!productInfo.trim()) {
      setError('请输入产品信息')
      return
    }

    setIsGenerating(true)
    setError(null)

    try {
      const data = await generateText({
        productImage: productImage,
        productInfo: productInfo.trim(),
        targetAudience: targetAudience.trim() || undefined,
        style: style.trim() || undefined,
      })
      setResult(data.sellingPoints || [])
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.message || '生成失败')
      setResult([])
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-8">
      <h1 className="text-3xl font-bold mb-8">话术文本生成 - 卖点生成功能</h1>

      <Card>
        <CardHeader>
          <CardTitle>上传素材</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* 服装图片上传 */}
          <div>
            <Label>服装图片 *</Label>
            <div
              className="border-2 border-dashed border-gray-300 rounded-lg p-6 mt-2 text-center cursor-pointer hover:border-gray-400 transition-colors"
              onClick={() => imageRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
            >
              {productPreview ? (
                <div>
                  <img src={productPreview} alt="服装图片" className="max-h-40 mx-auto rounded object-contain" />
                  {imageMeta && (
                    <p className="text-xs text-gray-500 mt-1">
                      {imageMeta.width}x{imageMeta.height}
                    </p>
                  )}
                </div>
              ) : (
                <span className="text-gray-500 text-sm">拖拽或点击上传 JPG、JPEG、PNG、BMP、WEBP，≤5MB，200x200~4096x4096</span>
              )}
            </div>
            <input
              ref={imageRef}
              type="file"
              className="hidden"
              accept="image/jpeg,image/png,image/bmp,image/webp"
              onChange={handleImageChange}
            />
          </div>

          <div>
            <Label>产品信息 *</Label>
            <textarea
              className="flex min-h-[120px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring mt-2"
              placeholder="描述产品特点、材质、设计、适用场景等"
              value={productInfo}
              onChange={(e) => setProductInfo(e.target.value)}
              maxLength={2000}
            />
          </div>

          <div>
            <Label>目标受众（选填）</Label>
            <Input
              placeholder="如：25-35岁职场女性"
              className="mt-2"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              maxLength={100}
            />
          </div>

          <div>
            <Label>文案风格（选填）</Label>
            <Input
              placeholder="如：高端简约、时尚活力、温馨亲切"
              className="mt-2"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              maxLength={50}
            />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button
            className="w-full"
            disabled={isGenerating || !productImage || !productInfo.trim()}
            onClick={handleSubmit}
          >
            {isGenerating ? '生成中...' : '开始生成'}
          </Button>
        </CardContent>
      </Card>

      {/* 结果展示 */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>生成结果</CardTitle>
        </CardHeader>
        <CardContent>
          {isGenerating && (
            <div className="text-center text-gray-400 py-4">
              正在生成卖点文案...
            </div>
          )}
          {!result.length && !isGenerating && !error && (
            <div className="text-center text-gray-400 py-8">
              等待生成...
            </div>
          )}
          {result.length > 0 && (
            <div className="space-y-3">
              {result.map((point, index) => (
                <div key={index} className="p-4 bg-gray-50 rounded-lg">
                  <span className="inline-block w-6 h-6 bg-primary text-white text-center rounded-full text-sm mr-2">
                    {index + 1}
                  </span>
                  {point}
                </div>
              ))}
              <Button
                className="w-full mt-4"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.join('\n'))
                    alert('已复制到剪贴板')
                  } catch {
                    const input = document.createElement('input')
                    input.value = result.join('\n')
                    document.body.appendChild(input)
                    input.select()
                    document.execCommand('copy')
                    document.body.removeChild(input)
                    alert('已复制到剪贴板')
                  }
                }}
              >
                复制全部
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}