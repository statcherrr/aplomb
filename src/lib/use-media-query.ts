import { useEffect, useState } from "react"

type Side = "top" | "right" | "bottom" | "left"

function useMediaQuery(minWidth: number): Side {
  const [side, setSide] = useState<Side>("bottom")

  useEffect(() => {
    const mediaQuery = `(min-width: ${minWidth}px)`
    const mq: MediaQueryList | { matches: boolean } = typeof window !== "undefined" && typeof window.matchMedia !== "undefined" ? window.matchMedia(mediaQuery) : { matches: false }

    const updateSide = () => {
      setSide(mq.matches ? "right" : "bottom")
    }

    updateSide()

    const listener = () => {
      updateSide()
    }

    if (('addEventListener' in mq) && mq.addEventListener) {
      mq.addEventListener("change", listener)
    }

    return () => {
      if (('removeEventListener' in mq) && mq.removeEventListener) {
        mq.removeEventListener("change", listener)
      }
    }
  }, [minWidth])

  return side
}

export { useMediaQuery }