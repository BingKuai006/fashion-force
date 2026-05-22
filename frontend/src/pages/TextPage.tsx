import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateText } from "@/services/api"

const subNavItems = [
  { id: 'selling', label: '卖点文案', icon: '✨' },
  { id: 'title', label: '商品标题', icon: '📝' },
  { id: 'description', label: '详情页', icon: '📄' },
  { id: 'social', label: '社交媒体', icon: '📱' },
  { id: 'email', label: '邮件营销', icon: '📧' },
  { id: 'video', label: '视频脚本', icon: '🎬' },
  { id: 'batch', label: '批量生成', icon: '📋' },
]

interface ImageValidation {
  width: number
  height: number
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
  const [activeSubNav, setActiveSubNav] = useState('selling')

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
    <div className="h-[calc(100vh-64px)] flex bg-[#fafafa]">
      {/* 左侧功能导航栏 */}
      <div className="w-20 bg-white border-r border-gray-100 flex flex-col py-5 flex-shrink-0">
        {subNavItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveSubNav(item.id)}
            className={`flex flex-col items-center py-4 px-2 text-xs transition-all duration-200 ${
              activeSubNav === item.id
                ? 'bg-[#f8f5ff] text-[#863bff] border-r-3 border-[#863bff] font-medium'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
            }`}
          >
            <span className="text-2xl mb-1.5">{item.icon}</span>
            <span className="leading-tight">{item.label}</span>
          </button>
        ))}
      </div>

      {/* 主内容区域 - 左右两大模块 */}
      <div className="flex-1 flex overflow-hidden">
        {/* 左侧：表单上传区域 */}
        <div className="w-1/3 bg-white border-r border-gray-100 flex flex-col flex-shrink-0 h-full">
          <div className="px-6 py-5 border-b border-gray-50 flex-shrink-0">
            <h1 className="text-xl font-semibold text-gray-800">话术文本生成</h1>
            <p className="text-sm text-gray-500 mt-1">
              {subNavItems.find(i => i.id === activeSubNav)?.label}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5 min-h-0">
            {/* 服装图片上传 */}
            <div>
              <Label className="text-sm font-medium text-gray-700">服装图片 *</Label>
              <div
                className="border-2 border-dashed border-gray-200 rounded-xl p-6 mt-2 text-center cursor-pointer hover:border-gray-300 hover:bg-gray-50 transition-all duration-200"
                onClick={() => imageRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
              >
                {productPreview ? (
                  <div>
                    <img src={productPreview} alt="服装图片" className="max-h-32 mx-auto rounded-lg object-contain" />
                    {imageMeta && (
                      <p className="text-xs text-gray-500 mt-2">
                        {imageMeta.width} × {imageMeta.height}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="text-gray-400 text-sm">
                    <div className="text-2xl mb-2">🖼️</div>
                    <p>拖拽或点击上传 JPG、JPEG、PNG、BMP、WEBP，≤5MB，200x200~4096x4096</p>
                  </div>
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
              <Label className="text-sm font-medium text-gray-700">产品信息 *</Label>
              <textarea
                className="flex min-h-[120px] w-full rounded-xl border border-gray-200 bg-transparent px-4 py-3 text-sm shadow-sm placeholder:text-gray-400 focus-visible:outline-none focus-visible:border-[#863bff] focus-visible:ring-1 focus-visible:ring-[#863bff] mt-2 resize-none"
                placeholder="描述产品特点、材质、设计、适用场景等"
                value={productInfo}
                onChange={(e) => setProductInfo(e.target.value)}
                maxLength={2000}
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">目标受众（选填）</Label>
              <Input
                placeholder="如：25-35岁职场女性"
                className="mt-2 h-11 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                maxLength={100}
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-gray-700">文案风格（选填）</Label>
              <Input
                placeholder="如：高端简约、时尚活力、温馨亲切"
                className="mt-2 h-11 rounded-xl border-gray-200 focus:border-[#863bff] focus:ring-[#863bff] focus:ring-1"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                maxLength={50}
              />
            </div>
          </div>

          {/* 底部生成按钮 */}
          <div className="p-6 border-t border-gray-50 flex-shrink-0">
            {error && (
              <Alert className="mb-4 py-3 rounded-xl bg-red-50 border-red-100 text-red-700">
                <AlertDescription className="text-sm">{error}</AlertDescription>
              </Alert>
            )}
            <Button
              className="w-full h-12 text-base font-medium rounded-xl bg-[#863bff] hover:bg-[#7a35e6] transition-all duration-200 shadow-sm hover:shadow-md"
              disabled={isGenerating || !productImage || !productInfo.trim()}
              onClick={handleSubmit}
            >
              {isGenerating ? '生成中...' : '开始生成'}
            </Button>
          </div>
        </div>

        {/* 右侧：生成结果预览区域 */}
        <div className="flex-1 bg-[#fafafa] p-8 overflow-hidden h-full">
          <div className="h-full flex flex-col">
            <h2 className="text-xl font-semibold text-gray-800 mb-6">生成结果</h2>

            <div className="flex-1 overflow-y-auto">
              {isGenerating && (
                <div className="text-center text-gray-400 py-32">
                  <div className="animate-spin text-6xl mb-4 text-[#863bff]">⏳</div>
                  <p className="text-base">正在生成卖点文案...</p>
                </div>
              )}
              {!result.length && !isGenerating && !error && (
                <div className="text-center text-gray-400 py-32">
                  <div className="text-6xl mb-4 opacity-50">📝</div>
                  <p className="text-base">上传图片并填写信息后即可生成</p>
                </div>
              )}
              {result.length > 0 && (
                <div className="space-y-3 max-w-2xl mx-auto">
                  {result.map((point, index) => (
                    <div key={index} className="p-5 bg-white rounded-xl shadow-sm">
                      <span className="inline-flex items-center justify-center w-7 h-7 bg-[#863bff] text-white text-center rounded-full text-sm mr-3 font-medium">
                        {index + 1}
                      </span>
                      <span className="text-gray-700">{point}</span>
                    </div>
                  ))}
                  <Button
                    className="w-full mt-4 h-11 rounded-xl bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 transition-all duration-200"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(result.join('\n'))
                        alert('已复制到剪贴板')
                      } catch (err) {
                        console.error('复制失败:', err)
                        alert('复制失败，请手动复制')
                      }
                    }}
                  >
                    复制全部
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
