import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import HomePage from './pages/HomePage'
import ImagePage from './pages/ImagePage'
import MultiClothingPage from './pages/MultiClothingPage'
import UpscalePage from './pages/UpscalePage'
import PoseChangePage from './pages/PoseChangePage'
import VideoPage from './pages/VideoPage'
import ClothingMotionPage from './pages/ClothingMotionPage'
import TextPage from './pages/TextPage'

function Navigation() {
  const location = useLocation()
  
  const navItems = [
    { path: '/', label: '首页' },
    { path: '/image', label: '制作图片' },
    { path: '/video', label: '制作视频' },
    { path: '/text', label: '话术文本生成' },
  ]

  return (
    <nav className="bg-white shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-xl font-bold text-gray-900 -ml-70">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 48 46" fill="none">
              <path fill="#863bff" d="M25.946 44.938c-.664.845-2.021.375-2.021-.698V33.937a2.26 2.26 0 0 0-2.262-2.262H10.287c-.92 0-1.456-1.04-.92-1.788l7.48-10.471c1.07-1.497 0-3.578-1.842-3.578H1.237c-.92 0-1.456-1.04-.92-1.788L10.013.474c.214-.297.556-.474.92-.474h28.894c.92 0 1.456 1.04.92 1.788l-7.48 10.471c-1.07 1.498 0 3.579 1.842 3.579h11.377c.943 0 1.473 1.088.89 1.83L25.947 44.94z"/>
            </svg>
            Fashion Force
          </Link>
          <div className="flex space-x-1 ml-auto">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`px-4 py-2 text-sm rounded-md transition-colors ${
                  location.pathname === item.path
                    ? 'bg-gray-100 text-gray-900 font-medium'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </nav>
  )
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50">
        <Navigation />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/image" element={<ImagePage />} />
          <Route path="/image/color" element={<ImagePage />} />
          <Route path="/image/multi" element={<MultiClothingPage />} />
          <Route path="/image/upscale" element={<UpscalePage />} />
          <Route path="/image/pose" element={<PoseChangePage />} />
          <Route path="/video" element={<VideoPage />} />
          <Route path="/video/clothing-motion" element={<ClothingMotionPage />} />
          <Route path="/text" element={<TextPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App