import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Carousel } from "@/components/ui/carousel"
import { Link } from "react-router-dom"

const featureCards = [
  { icon: "📸", title: "AI 商拍图", desc: "秒级生成电商大片", detail: "消除背景瑕疵/光影统一，1秒营造高端视觉" },
  { icon: "🎬", title: "AI 时尚视频", desc: "动作克隆+虚拟试衣", detail: "只需一张模特图，驱动任意走秀/跳舞视频" },
  { icon: "📈", title: "AI 爆款话术", desc: "高转化卖点文案", detail: "基于视觉识别提炼核心卖点，多平台适配" },
]

const carouselImages = [
  "/images/carousel/服装电商模特4K图片生成1.png",
  "/images/carousel/服装电商模特4K图片生成2.png",
  "/images/carousel/服装电商模特4K图片生成3.png",
  "/images/carousel/服装电商模特4K图片生成4.png",
  "/images/carousel/服装电商模特4K图片生成5.png",
]

export default function HomePage() {
  const [flippedIndex, setFlippedIndex] = useState<number | null>(null)

  return (
    <div className="relative min-h-screen bg-white overflow-hidden">
      {/* 背景轮播 */}
      <div className="absolute inset-0">
        <Carousel className="h-full">
          {carouselImages.map((src, i) => (
            <div key={i} className="w-full h-screen">
              <img
                src={src}
                alt={`案例图 ${i + 1}`}
                className="w-full h-full object-cover"
                style={{ objectPosition: "center top" }}
              />
            </div>
          ))}
        </Carousel>
      </div>

      {/* Hero 内容区域 */}
      <div className="relative z-10">
        {/* 左上标题区域 */}
        <section className="px-16" style={{ paddingTop: "12vh" }}>
          <h1
            className="font-bold mb-4"
            style={{
              fontSize: "3.5rem",
              lineHeight: 1.1,
              color: "#1e1e4e",
            }}
          >
            视觉引力场
            <br />
            <span style={{ color: "#7c3aed" }}>让每件衣服自带爆款基因</span>
          </h1>

          <p className="text-lg mb-8" style={{ color: "#1e293b", maxWidth: "600px" }}>
            AI 商拍 · 动作克隆视频 · 高转化话术 — 时尚电商的超级内容工厂
          </p>

          <div className="flex gap-4">
            <Button
              size="lg"
              className="text-white px-8 py-6 text-base rounded-full font-bold"
              style={{
                background: "linear-gradient(90deg, #7c3aed, #9333ea)",
                boxShadow: "0 4px 14px rgba(124, 58, 237, 0.3)",
              }}
            >
              探索黑科技
            </Button>
            <Link to="/image">
              <Button
                size="lg"
                className="px-8 py-6 text-base rounded-full font-medium"
                style={{
                  background: "white",
                  border: "1px solid #7c3aed",
                  color: "#7c3aed",
                }}
              >
                开始创作 →
              </Button>
            </Link>
          </div>
        </section>

        {/* 功能卡片 - 居中排列在底部标语上方 */}
        <section className="fixed bottom-16 left-0 right-0 px-8 z-10">
          <div className="flex justify-end gap-6 flex-wrap">
            {featureCards.map((card, idx) => (
              <div
                key={idx}
                className="rounded-3xl p-6 text-center transition-all hover:scale-105 cursor-pointer"
                style={{
                  background: "transparent",
                  border: "2px solid rgba(124, 58, 237, 0.6)",
                  minWidth: "200px",
                  minHeight: "160px",
                  transform: flippedIndex === idx ? "rotateY(180deg)" : "none",
                  transformStyle: "preserve-3d",
                  transition: "transform 0.6s",
                }}
                onClick={() => setFlippedIndex(flippedIndex === idx ? null : idx)}
              >
                <div style={{ backfaceVisibility: "hidden" }}>
                  <div className="text-3xl mb-3">{card.icon}</div>
                  <h3 className="text-base font-semibold mb-1" style={{ color: "#7c3aed" }}>{card.title}</h3>
                  <p className="text-sm" style={{ color: "#7c3aed" }}>{card.desc}</p>
                </div>
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "24px",
                  }}
                >
                  <div className="text-2xl mb-3">✨</div>
                  <p className="text-sm font-medium" style={{ color: "#7c3aed" }}>{card.detail || "AI 赋能"}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 底部标语 - 固定在窗口底部 */}
        <section
          className="fixed bottom-0 left-0 right-0 py-4 text-center z-20"
          style={{
            background: "rgba(255, 255, 255, 0.9)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
        >
          <p className="text-lg font-medium" style={{ color: "#000000" }}>
            专业 · 极简 · 颠覆电商视觉流程 —— 从图片到视频到话术，一站式聚合AI创作力。
          </p>
        </section>
      </div>
    </div>
  )
}