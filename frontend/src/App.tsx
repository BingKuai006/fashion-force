import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom"
import HomePage from "./pages/HomePage"
import ImagePage from "./pages/ImagePage"
import VideoPage from "./pages/VideoPage"
import ClothingMotionPage from "./pages/ClothingMotionPage"
import TextPage from "./pages/TextPage"

const navItems = [
  { path: "/", label: "工作台" },
  { path: "/image", label: "商品" },
  { path: "/video", label: "创意资产" },
  { path: "/text", label: "智能洞察" },
]

function Navigation() {
  const location = useLocation()

  return (
    <nav className="fixed top-0 z-50 w-full border-b border-white/10 bg-black/22 text-white backdrop-blur-xl">
      <div className="flex h-16 w-full items-center justify-between gap-4 px-5 sm:px-8 lg:px-12 2xl:px-16">
        <Link to="/" className="flex min-w-0 items-center gap-3 text-lg font-semibold">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-white text-[var(--color-ink)] shadow-sm">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 48 46" fill="none" aria-hidden="true">
              <path fill="currentColor" d="M25.946 44.938c-.664.845-2.021.375-2.021-.698V33.937a2.26 2.26 0 0 0-2.262-2.262H10.287c-.92 0-1.456-1.04-.92-1.788l7.48-10.471c1.07-1.497 0-3.578-1.842-3.578H1.237c-.92 0-1.456-1.04-.92-1.788L10.013.474c.214-.297.556-.474.92-.474h28.894c.92 0 1.456 1.04.92 1.788l-7.48 10.471c-1.07 1.498 0 3.579 1.842 3.579h11.377c.943 0 1.473 1.088.89 1.83L25.947 44.94z" />
            </svg>
          </span>
          <span className="truncate leading-tight">
            FASHION
            <br className="hidden sm:block" />
            FORCE
          </span>
        </Link>

        <div className="hidden items-center gap-1 rounded-full bg-white/8 p-1 md:flex">
          {navItems.map((item) => {
            const isActive = item.path === "/" ? location.pathname === "/" : location.pathname.startsWith(item.path)

            return (
              <Link
                key={item.path}
                to={item.path}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm transition-colors ${
                  isActive ? "bg-white text-[var(--color-ink)] shadow-sm" : "text-white/72 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </div>

        <div className="flex items-center gap-3 text-sm">
          <span className="hidden rounded-full bg-white/10 px-3 py-1.5 text-white/88 sm:inline-flex">12,450 积分</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white">F</span>
        </div>
      </div>
    </nav>
  )
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#111111]">
        <Navigation />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/image" element={<ImagePage />} />
          <Route path="/image/color" element={<ImagePage />} />
          <Route path="/image/multi" element={<ImagePage />} />
          <Route path="/image/upscale" element={<ImagePage />} />
          <Route path="/image/pose" element={<ImagePage />} />
          <Route path="/video" element={<VideoPage />} />
          <Route path="/video/clothing-motion" element={<ClothingMotionPage />} />
          <Route path="/text" element={<TextPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
