import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

interface CarouselProps {
  children?: React.ReactNode
  className?: string
}

function Carousel({ children, className }: CarouselProps) {
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const childrenArray = React.Children.toArray(children)

  React.useEffect(() => {
    if (childrenArray.length <= 1) return

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % childrenArray.length)
    }, 5000)

    return () => window.clearInterval(timer)
  }, [childrenArray.length])

  const goPrev = () => setCurrentIndex((prev) => (prev - 1 + childrenArray.length) % childrenArray.length)
  const goNext = () => setCurrentIndex((prev) => (prev + 1) % childrenArray.length)

  return (
    <div className={cn("relative", className)}>
      <div className="h-full overflow-hidden">
        <div
          className="flex h-full transition-transform duration-500 ease-in-out"
          style={{ transform: `translateX(-${currentIndex * 100}%)` }}
        >
          {childrenArray.map((child, index) => (
            <div key={index} className="h-full w-full flex-shrink-0">
              {child}
            </div>
          ))}
        </div>
      </div>

      {childrenArray.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="上一张"
            className="absolute left-4 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-[var(--color-text)] shadow-sm backdrop-blur transition-colors hover:bg-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="下一张"
            className="absolute right-4 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-[var(--color-text)] shadow-sm backdrop-blur transition-colors hover:bg-white"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  )
}

export { Carousel }
