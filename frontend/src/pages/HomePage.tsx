import { ArrowDown, ArrowRight, Check, ImageIcon, Layers, Plus, Sparkles, Video } from "lucide-react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"

const heroImage = "/images/fashion-force-home-hero2.jpg"

const launchItems = [
  { icon: ImageIcon, title: "图片生产台", desc: "商品图、模特图、场景图一站生成", meta: "商品图生图", to: "/image" },
  { icon: Video, title: "视频生产台", desc: "走秀视频、动作克隆、服装动态展示", meta: "短视频资产", to: "/video" },
  { icon: Sparkles, title: "文案生产台", desc: "卖点提炼、投放话术、平台文案", meta: "内容脚本", to: "/text" },
]

const quickStats = [
  ["本月任务", "368", "+24%"],
  ["生成素材", "1,246", "+18%"],
  ["平均耗时", "2.4 分钟", "-32%"],
]

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#111111] text-white">
      <section className="relative overflow-hidden" style={{ minHeight: '120vh' }}>
        <img src={heroImage} alt="Fashion Force 时尚电商内容生产主页" className="absolute inset-0 h-full w-full object-contain object-top" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,8,8,0.58)_0%,rgba(8,8,8,0.34)_26%,rgba(8,8,8,0.06)_54%,rgba(8,8,8,0)_78%)]" />
        <div className="absolute inset-x-0 top-0 h-28 bg-[linear-gradient(180deg,rgba(8,8,8,0.34)_0%,rgba(8,8,8,0)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-[linear-gradient(180deg,rgba(17,17,17,0)_0%,rgba(17,17,17,0.24)_48%,rgba(17,17,17,0.72)_100%)]" />

        <div className="relative z-10 flex min-h-screen w-full flex-col justify-center px-5 pb-16 pt-24 sm:px-8 lg:px-12 lg:pt-28 2xl:px-16">
          <div className="max-w-3xl">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-white/66">AI Fashion Content Studio</p>
            <h1 className="text-5xl font-semibold leading-tight tracking-[-0.02em] drop-shadow-[0_3px_22px_rgba(0,0,0,0.36)] sm:text-[3.5rem] 2xl:text-[3.5rem]">
              更快的内容生产
              <br />
              更好的上架表现
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-white/82 drop-shadow-[0_2px_14px_rgba(0,0,0,0.38)]">
              AI 驱动的时尚电商内容工作台，从商品素材到投放资产，生成、对比和导出都围绕上架效率展开。
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/image">
                <Button size="lg" className="h-12 rounded-md px-6">
                  开始创作
                  <Plus className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#home-workflows">
                <Button variant="outline" size="lg" className="h-12 rounded-md border-white/24 bg-white/8 px-6 text-white hover:bg-white/14">
                  查看生产流程
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </a>
            </div>

            <div className="mt-8 flex max-w-2xl flex-wrap gap-2">
              {quickStats.map(([label, value, change]) => (
                <div key={label} className="rounded-full border border-white/10 bg-black/16 px-3 py-2 text-sm text-white/76 backdrop-blur-md">
                  <span className="text-white/48">{label}</span>
                  <span className="mx-2 font-semibold text-white">{value}</span>
                  <span className="text-emerald-400">{change}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="absolute bottom-6 left-5 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-black/18 px-3 py-2 text-sm text-white/82 shadow-lg backdrop-blur-md sm:left-8 lg:left-12 2xl:left-16">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check className="h-3 w-3" />
            </span>
            生产服务运行正常，素材队列可用
          </div>

          <a href="#home-workflows" className="absolute bottom-7 left-1/2 hidden -translate-x-1/2 text-center text-xs text-white/56 transition-colors hover:text-white lg:block">
            <span className="block">向下查看生产工作流</span>
            <ArrowDown className="mx-auto mt-1 h-4 w-4" />
          </a>
        </div>
      </section>

      <section id="home-workflows" className="scroll-mt-16 border-t border-white/10 bg-[#17191d] px-5 py-10 sm:px-8 lg:px-12 2xl:px-16">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-white/58">Production Workflows</p>
            <h2 className="mt-1 text-2xl font-semibold text-white">生产工作流</h2>
          </div>
          <p className="max-w-xl text-sm leading-6 text-white/50">主页首屏保留完整品牌背景，具体功能入口放在下拉区域，避免遮挡人物和衣架视觉。</p>
        </div>

        <div className="rounded-md border border-white/12 bg-[#17191d]/86 shadow-2xl backdrop-blur-md">
          <div className="grid lg:grid-cols-[220px_1fr]">
            <div className="border-b border-white/10 p-4 lg:border-b-0 lg:border-r">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10">
                  <Layers className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">任务流入口</p>
                  <p className="mt-1 text-xs text-white/48">选择内容生产类型</p>
                </div>
              </div>
            </div>
            <div className="grid gap-px bg-white/10 sm:grid-cols-3">
              {launchItems.map((item, index) => {
                const Icon = item.icon

                return (
                  <Link key={item.title} to={item.to} className="group bg-black/18 p-4 transition-colors hover:bg-white/8">
                    <div className="mb-4 flex items-start justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10 text-white">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="rounded bg-white/86 px-2 py-1 text-xs font-semibold text-[#2a2d34]">0{index + 1}</span>
                    </div>
                    <p className="text-xs text-white/46">{item.meta}</p>
                    <h3 className="mt-2 text-lg font-semibold">{item.title}</h3>
                    <p className="mt-2 min-h-12 text-sm leading-6 text-white/60">{item.desc}</p>
                    <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-white/46">
                      <span>进入生产流</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
