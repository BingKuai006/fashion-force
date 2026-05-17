import * as React from "react"
import { cn } from "@/lib/utils"

interface CarouselProps {
  children?: React.ReactNode
  className?: string
}

function Carousel({ children, className }: CarouselProps) {
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const childrenArray = React.Children.toArray(children)
  
  React.useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % childrenArray.length)
    }, 5000)
    return () => clearInterval(timer)
  }, [childrenArray.length])

  const goPrev = () => setCurrentIndex((prev) => (prev - 1 + childrenArray.length) % childrenArray.length)
  const goNext = () => setCurrentIndex((prev) => (prev + 1) % childrenArray.length)

  return (
    <div className={cn("relative", className)}>
      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-in-out"
          style={{ transform: `translateX(-${currentIndex * 100}%)` }}
        >
          {childrenArray.map((child, index) => (
            <div key={index} className="w-full flex-shrink-0">
              {child}
            </div>
          ))}
        </div>
      </div>
      <button
        onClick={goPrev}
        className="absolute left-4 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/80 rounded-full flex items-center justify-center shadow hover:bg-white z-30 cursor-pointer"
      >
        ‹
      </button>
      <button
        onClick={goNext}
        className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/80 rounded-full flex items-center justify-center shadow hover:bg-white z-30 cursor-pointer"
      >
        ›
      </button>
    </div>
  )
}

export { Carousel }