import { useState } from "react"
import { Carousel } from "@/components/ui/carousel"
import { Button } from "@/components/ui/button"
import { Link } from "react-router-dom"

const carouselImages = [
  "/images/carousel/服装电商模特4K图片生成1.png",
  "/images/carousel/服装电商模特4K图片生成2.png",
  "/images/carousel/服装电商模特4K图片生成3.png",
  "/images/carousel/服装电商模特4K图片生成4.png",
  "/images/carousel/服装电商模特4K图片生成5.png",
]

export default function HomePage() {
  const [flippedIndex, setFlippedIndex] = useState<number | null>(null)

  const flipCards = [
    { icon: "📸", title: "AI 商拍图", desc: "秒级生成电商大片", detail: "消除背景瑕疵/光影统一，1秒营造高端视觉" },
    { icon: "🎬", title: "AI 时尚视频", desc: "动作克隆+虚拟试衣", detail: "只需一张模特图，驱动任意走秀/跳舞视频" },
    { icon: "📈", title: "AI 爆款话术", desc: "高转化卖点文案", detail: "基于视觉识别提炼核心卖点，多平台适配" },
  ]

  const scrollToFeature = () => {
    window.scrollTo({ top: window.innerHeight * 0.8, behavior: "smooth" })
  }

  return (
    <div className="relative min-h-screen" style={{ background: "radial-gradient(circle at 20% 30%, #0f0f18, #07070c)" }}>
      {/* 轮播区域 - 作为背景 */}
      <section className="absolute inset-0 z-0 opacity-30">
        <div className="w-full h-full">
          <Carousel className="h-full">
            {carouselImages.map((src, i) => (
              <div
                key={i}
                className="w-full h-screen flex items-center justify-center"
              >
                <img
                  src={src}
                  alt={`案例图 ${i + 1}`}
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </Carousel>
        </div>
      </section>

      {/* Hero 区域 - 悬浮在轮播上方 */}
      <section className="relative z-10 px-8" style={{ paddingTop: "10vh", paddingBottom: "4rem" }}>
        <div className="max-w-5xl mx-auto">
          {/* 标题 */}
          <h1
            className="font-bold mb-6"
            style={{
              fontSize: "3.5rem",
              lineHeight: 1.2,
              background: "linear-gradient(145deg, #ffffff, #bf9eff)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            视觉引力场
            <br />
            让每件衣服自带爆款基因
          </h1>

          {/* 描述 */}
          <p className="text-lg mb-8" style={{ color: "#b9c1d9", maxWidth: "600px" }}>
            AI 商拍 · 动作克隆视频 · 高转化话术 — 时尚电商的超级内容工厂
          </p>

          {/* 按钮组 */}
          <div className="flex gap-4">
            <Button
              size="lg"
              onClick={scrollToFeature}
              className="text-white px-8 py-6 text-lg rounded-full font-bold border-0"
              style={{
                background: "linear-gradient(95deg, #8b5cf6, #b77eff)",
                boxShadow: "0 6px 14px rgba(139,92,246,0.3)",
              }}
            >
              探索黑科技
            </Button>
            <Link to="/image">
              <Button
                size="lg"
                className="px-8 py-6 text-lg rounded-full font-medium"
                style={{
                  background: "transparent",
                  border: "1px solid #b77eff",
                  color: "white",
                }}
              >
                开始创作 →
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 功能卡片区域 */}
      <section className="relative z-10 px-8 pb-16">
        <div className="max-w-5xl mx-auto">
          {/* 翻转卡片网格 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
            {flipCards.map((card, idx) => (
              <div
                key={idx}
                className="rounded-3xl p-6 cursor-pointer transition-all duration-300"
                style={{
                  background: "rgba(18, 18, 28, 0.6)",
                  border: "1px solid rgba(255, 255, 255, 0.05)",
                  minHeight: "260px",
                  transform: flippedIndex === idx ? "translateY(-3px)" : "none",
                  borderColor: flippedIndex === idx ? "rgba(183, 126, 255, 0.4)" : "rgba(255, 255, 255, 0.05)",
                }}
                onClick={() => setFlippedIndex(flippedIndex === idx ? null : idx)}
              >
                {!flippedIndex || flippedIndex !== idx ? (
                  // 正面
                  <div className="flex flex-col items-center justify-center h-full text-center">
                    <span className="text-5xl mb-4">{card.icon}</span>
                    <h3 className="text-xl font-semibold text-white mb-2">{card.title}</h3>
                    <p style={{ color: "#9aa5c6" }}>{card.desc}</p>
                  </div>
                ) : (
                  // 背面
                  <div className="flex flex-col items-center justify-center h-full text-center">
                    <span className="text-4xl mb-4">✨</span>
                    <p className="text-white font-medium mb-4">{card.detail}</p>
                    <span
                      className="text-xs px-3 py-1 rounded-full"
                      style={{
                        background: "rgba(183,126,255,0.2)",
                        color: "#d9c6ff",
                      }}
                    >
                      AI 赋能
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/*  */}

        </div>
      </section>

      {/* 底部 CTA -核心理念- 覆盖在轮播上 */}
      <section className="absolute bottom-0 left-0 right-0 z-10 py-12 text-center"
        style={{ background: "linear-gradient(to top, rgba(7,7,12,0.9), transparent)" }}>
        <div
            className="rounded-3xl p-8 mt-12 text-center"
            style={{
              background: "rgba(22, 22, 34, 0.6)",
            }}
          >
            <p
              className="text-lg"
              style={{
                maxWidth: "700px",
                margin: "0 auto",
                lineHeight: 1.6,
                color: "#cdd9ff",
              }}
            >
              专业 · 极简 · 颠覆电商视觉流程 —— 从图片到视频到话术，一站式聚合AI创作力。
            </p>
          </div>
      </section>
    </div>
  )
}