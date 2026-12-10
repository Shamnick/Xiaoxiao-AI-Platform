import { useEffect, useRef } from 'react'

export function HomeScrollProgress() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const update = () => {
      const range = document.documentElement.scrollHeight - window.innerHeight
      const ratio = range > 0 ? Math.min(1, Math.max(0, window.scrollY / range)) : 0
      ref.current?.style.setProperty('--home-progress', String(ratio))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return <div ref={ref} className='home-scroll-progress' aria-hidden />
}
