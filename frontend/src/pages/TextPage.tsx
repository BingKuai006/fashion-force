import { useRef, useState } from "react"
import type { ChangeEvent, DragEvent } from "react"
import { Clipboard, FileText, ImagePlus, Loader2, Sparkles } from "lucide-react"
import SideNav, { type NavItem } from "@/components/layout/SideNav"
import { EmptyState, ResultCanvas, ToolPanel, ToolWorkspace } from "@/components/layout/ToolWorkspace"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getErrorMessage } from "@/lib/utils"
import { generateText } from "@/services/api"
import { getPreviewMode, mockManySellingPoints, mockSellingPoints } from "@/shared/previewMocks"
import { useSearchParams } from "react-router-dom"

const subNavItems: NavItem[] = [
  { id: "selling", label: "卖点文案", icon: "/nav-icons.svg#nav-selling" },
  { id: "batch", label: "批量生成", icon: "/nav-icons.svg#nav-batch" },
]

interface ImageValidation {
  width: number
  height: number
  valid: boolean
  error?: string
}

function validateImage(file: File): Promise<ImageValidation> {
  return new Promise((resolve) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/bmp", "image/webp"]
    if (!allowedTypes.includes(file.type)) {
      resolve({ width: 0, height: 0, valid: false, error: "仅支持 JPG、JPEG、PNG、BMP、WEBP 格式" })
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      resolve({ width: 0, height: 0, valid: false, error: "文件大小不能超过 5MB" })
      return
    }

    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(img.src)
      const width = img.width
      const height = img.height

      if (width < 200 || width > 4096 || height < 200 || height > 4096) {
        resolve({ width, height, valid: false, error: "图片分辨率需在 200x200 到 4096x4096 之间" })
        return
      }

      const ratio = width / height
      if (ratio < 1 / 3 || ratio > 3) {
        resolve({ width, height, valid: false, error: "宽高比需在 1:3 到 3:1 之间" })
        return
      }

      resolve({ width, height, valid: true })
    }

    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      resolve({ width: 0, height: 0, valid: false, error: "无法读取图片文件" })
    }

    img.src = URL.createObjectURL(file)
  })
}

export default function TextPage() {
  const [searchParams] = useSearchParams()
  const previewMode = getPreviewMode(searchParams)
  const [productPreview, setProductPreview] = useState<string | null>(null)
  const [productImage, setProductImage] = useState<File | null>(null)
  const [imageMeta, setImageMeta] = useState<{ width: number; height: number } | null>(null)
  const [productInfo, setProductInfo] = useState("")
  const [targetAudience, setTargetAudience] = useState("")
  const [style, setStyle] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [result, setResult] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [activeSubNav, setActiveSubNav] = useState("selling")
  const previewResult = previewMode === "many" ? mockManySellingPoints : previewMode === "results" ? mockSellingPoints : []
  const displayResult = previewResult.length ? previewResult : previewMode ? [] : result
  const displayIsGenerating = previewMode === "loading" || (!previewMode && isGenerating)
  const displayError = previewMode === "error" ? "预览错误：文案生成失败，请补充更完整的商品信息。" : error

  const imageRef = useRef<HTMLInputElement>(null)

  const applyImage = async (file: File) => {
    const validation = await validateImage(file)
    if (!validation.valid) {
      setError(validation.error || "图片校验失败")
      return
    }

    setError(null)
    setProductPreview(URL.createObjectURL(file))
    setProductImage(file)
    setImageMeta({ width: validation.width, height: validation.height })
  }

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) await applyImage(file)
  }

  const handleDrop = async (event: DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer.files?.[0]
    if (file) await applyImage(file)
  }

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }

  const handleSubmit = async () => {
    if (!productImage) {
      setError("请上传服装图片")
      return
    }

    if (!productInfo.trim()) {
      setError("请填写产品信息")
      return
    }

    setIsGenerating(true)
    setError(null)

    try {
      const data = await generateText({
        productImage,
        productInfo: productInfo.trim(),
        targetAudience: targetAudience.trim() || undefined,
        style: style.trim() || undefined,
      })
      setResult(data.sellingPoints || [])
    } catch (err: unknown) {
      setError(getErrorMessage(err, "生成失败"))
      setResult([])
    } finally {
      setIsGenerating(false)
    }
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayResult.join("\n"))
      window.alert("已复制到剪贴板")
    } catch (err) {
      console.error("复制失败:", err)
      window.alert("复制失败，请手动复制")
    }
  }

  return (
    <ToolWorkspace
      variant="dark"
      nav={<SideNav items={subNavItems} activeId={activeSubNav} onChange={setActiveSubNav} variant="dark" />}
      panel={
        <ToolPanel
          variant="dark"
          title="文案生成"
          description={subNavItems.find((item) => item.id === activeSubNav)?.label}
          footer={
            <div>
              {displayError && (
                <Alert className="mb-4 rounded-md border-red-500/30 bg-red-500/10 py-3 text-red-100">
                  <AlertDescription className="text-sm">{displayError}</AlertDescription>
                </Alert>
              )}
              <Button className="h-12 w-full rounded-md text-base" disabled={isGenerating || !productImage || !productInfo.trim()} onClick={handleSubmit}>
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    生成中...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    立即生成
                  </>
                )}
              </Button>
              <div className="mt-3 flex items-center justify-between text-xs text-white/42">
                <span>预计 1 分钟</span>
                <span>消耗 2 积分</span>
              </div>
            </div>
          }
        >
          <section>
            <Label className="text-sm font-medium text-white/82">上传素材</Label>
            <div
              className="mt-2 cursor-pointer rounded-md border border-dashed border-white/18 bg-white/[0.03] p-4 text-center transition-colors hover:border-[var(--color-accent)] hover:bg-white/[0.06]"
              onClick={() => imageRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
            >
              {productPreview ? (
                <div>
                  <img src={productPreview} alt="服装图片" className="mx-auto max-h-44 rounded object-contain" />
                  {imageMeta && <p className="mt-2 text-xs text-white/42">{imageMeta.width} x {imageMeta.height}</p>}
                </div>
              ) : (
                <div className="py-5 text-sm text-white/50">
                  <ImagePlus className="mx-auto mb-3 h-8 w-8 text-white/72" />
                  <p className="font-medium text-white/72">上传服装图片</p>
                  <p className="mt-1 text-xs">JPG / PNG / BMP / WEBP，最大 5MB</p>
                </div>
              )}
            </div>
            <input ref={imageRef} type="file" className="hidden" accept="image/jpeg,image/png,image/bmp,image/webp" onChange={handleImageChange} />
          </section>

          <section>
            <Label className="text-sm font-medium text-white/82">产品信息 *</Label>
            <textarea
              className="mt-2 flex min-h-[132px] w-full resize-none rounded-md border border-white/12 bg-black/18 px-4 py-3 text-sm text-white shadow-sm transition-colors placeholder:text-white/28 focus-visible:border-[var(--color-accent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-accent)]"
              placeholder="描述材质、版型、颜色、风格、适用场景和核心卖点"
              value={productInfo}
              onChange={(event) => setProductInfo(event.target.value)}
              maxLength={2000}
            />
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div>
              <Label className="text-sm font-medium text-white/82">目标受众</Label>
              <Input
                placeholder="例如：25-35 岁职场女性"
                className="mt-2 h-11 rounded-md border-white/12 bg-black/18 text-white placeholder:text-white/28"
                value={targetAudience}
                onChange={(event) => setTargetAudience(event.target.value)}
                maxLength={100}
              />
            </div>

            <div>
              <Label className="text-sm font-medium text-white/82">文案风格</Label>
              <Input
                placeholder="例如：高端简约、时尚活力"
                className="mt-2 h-11 rounded-md border-white/12 bg-black/18 text-white placeholder:text-white/28"
                value={style}
                onChange={(event) => setStyle(event.target.value)}
                maxLength={50}
              />
            </div>
          </section>
        </ToolPanel>
      }
      result={
        <ResultCanvas
          variant="dark"
          title="输出对比板"
          description="生成结果会保留在当前页面，便于复制到商品页或投放素材。"
          actions={
              <div className="hidden items-center gap-2 sm:flex">
                {displayResult.length > 0 && (
                  <span className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300">
                    {displayResult.length} 条已完成
                  </span>
                )}
                <span className="rounded-md bg-white/10 px-3 py-2 text-xs text-white/70">网格视图</span>
                <span className="rounded-md px-3 py-2 text-xs text-white/38">列表视图</span>
              </div>
          }
        >
          {displayIsGenerating && <EmptyState variant="dark" icon={<Loader2 className="h-6 w-6 animate-spin" />} title="正在生成卖点文案" description="系统会根据服装图和商品信息整理可直接使用的卖点。" />}

          {!displayResult.length && !displayIsGenerating && !displayError && (
            <EmptyState variant="dark" icon={<FileText className="h-6 w-6" />} title="上传图片并填写信息后即可生成" description="建议补充材质、版型、适用场景和目标人群，生成效果会更稳定。" />
          )}

          {displayError && !displayResult.length && !displayIsGenerating && (
            <EmptyState variant="dark" icon={<FileText className="h-6 w-6" />} title="文案生成失败" description={displayError} />
          )}

          {displayResult.length > 0 && (
            <div className="rounded-md border border-white/10 bg-white/[0.03] p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">卖点文案结果</h3>
                  <p className="mt-1 text-xs text-white/42">可直接复制到商品详情、投放素材或社媒内容。</p>
                </div>
                <Button variant="outline" className="h-10 rounded-md border-white/16 bg-white/6 px-4 text-white hover:bg-white/10" onClick={handleCopy}>
                  <Clipboard className="h-4 w-4" />
                  复制全部
                </Button>
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                {displayResult.map((point, index) => (
                  <article key={`${point}-${index}`} className="rounded-md border border-white/12 bg-white/[0.04] p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between">
                      <span className="rounded bg-white/88 px-2 py-1 text-xs font-semibold text-[#2a2d34]">0{index + 1}</span>
                      <span className="text-xs text-emerald-400">已完成</span>
                    </div>
                    <p className="leading-7 text-white/82">{point}</p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </ResultCanvas>
      }
    />
  )
}
