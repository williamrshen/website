import { useLayoutEffect, useRef } from 'react'
import { garden as gardenConfig, gardenPalettes, gardenSeasons } from '../data/garden'
import { gardenLinks } from '../garden/links'
import type { Season } from '../garden/seasons'
import { GardenScene } from '../garden/scene'

if (import.meta.env.DEV) {
  // This module re-runs whenever src/data/garden.ts is saved; hand the new config to the
  // running garden. Dead code in production builds.
  void import('../garden/dev/hot.ts').then(({ applyGardenModule }) => applyGardenModule(gardenConfig, gardenPalettes))
}

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const smooth = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t) }
type Controller = { setEvening: (value: boolean) => void; setSeason: (value: Season) => void; setDialogOpen: (value: boolean) => void }

/** Owns the animation lifecycle. Scroll/pointer frames update refs, not React renders. */
export function useGardenExperience(evening: boolean, season: Season, dialogOpen: boolean, classNames: { target: string }) {
  const experience = useRef<HTMLDivElement>(null)
  const garden = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const targets = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const targetClass = useRef(classNames.target)
  const brand = useRef<HTMLAnchorElement>(null)
  const mode = useRef<HTMLButtonElement>(null)
  const navigation = useRef<HTMLElement>(null)
  const hint = useRef<HTMLAnchorElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const controller = useRef<Controller | null>(null)
  const initial = useRef({ evening, season, dialogOpen })

  useLayoutEffect(() => {
    const root = experience.current, gardenElement = garden.current, canvasElement = canvas.current
    const brandElement = brand.current, modeElement = mode.current, navElement = navigation.current
    const hintElement = hint.current, cursorElement = cursor.current
    const targetsElement = targets.current, labelElement = label.current
    if (!root || !gardenElement || !canvasElement || !brandElement || !modeElement || !navElement || !hintElement || !cursorElement) return
    if (!targetsElement || !labelElement) return
    const context = canvasElement.getContext('2d')
    const scene = context ? new GardenScene(canvasElement, context, gardenConfig) : null
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointerQuery = window.matchMedia('(pointer: fine)')
    const cssScrollDriven = typeof CSS !== 'undefined' && CSS.supports('animation-timeline', 'scroll()')
    let night = initial.current.evening, modalOpen = initial.current.dialogOpen, progress = 0, visibleHeight = 0
    let width = 0, height = 0, navHeight = 76, gardenHeight = 0, brandWidth = 0, modeWidth = 0
    let brandStart = 0, brandEnd = 0, modeStart = 0, modeEnd = 0
    let frame = 0, scrollTimer = 0, scrolling = false, cursorVisible = false
    let navReady: boolean | null = null, hintInert: boolean | null = null, canvasHidden: boolean | null = null

    let palettes = gardenPalettes, config = gardenConfig
    let activeSeason = gardenSeasons[initial.current.season]
    const palette = () => palettes[night ? activeSeason.evening : activeSeason.daylight]
    const render = (time = 0) => scene?.render(time, palette(), motionQuery.matches)
    // The oak, pines, and creek link to sections of the page.
    const links = scene && gardenLinks({
      scene, container: targetsElement, label: labelElement, className: targetClass.current,
      redraw: () => render(performance.now()),
    })
    /** Canvas CSS pixels under a client point, undoing the scroll-driven transform. */
    const canvasPoint = (event: MouseEvent) => {
      const rect = canvasElement.getBoundingClientRect()
      return { x: (event.clientX - rect.left) * width / rect.width, y: (event.clientY - rect.top) * height / rect.height }
    }
    const animate = (time: number) => {
      frame = 0
      if (document.hidden || progress >= 1 || scrolling || motionQuery.matches) return
      render(time)
      frame = requestAnimationFrame(animate)
    }
    const syncAnimation = () => {
      if (document.hidden || progress >= 1 || scrolling || motionQuery.matches) {
        cancelAnimationFrame(frame)
        frame = 0
      } else if (!frame && scene) frame = requestAnimationFrame(animate)
      if (motionQuery.matches && !document.hidden && !scrolling) render()
    }
    const hideCursor = () => {
      if (!cursorVisible) return
      cursorVisible = false
      scene?.setPointer(null)
      links?.hover(null)
      cursorElement.style.opacity = '0'
      delete document.body.dataset.gardenCursor
      if (motionQuery.matches) render()
    }
    const measureHeader = () => {
      brandWidth = brandElement.offsetWidth
      modeWidth = modeElement.offsetWidth
      const brandInset = width * (width <= 680 ? 0.06 : 0.07)
      const gap = width <= 680 ? 10 : 18
      // Brand and toggle start centered as one group, then split to the bar edges.
      brandStart = -(modeWidth + gap) / 2
      brandEnd = brandInset - (width - brandWidth) / 2
      modeStart = brandWidth / 2 + gap + brandStart
      modeEnd = width / 2 - brandInset - modeWidth
      root.style.setProperty('--brand-start', `${brandStart}px`)
      root.style.setProperty('--brand-end', `${brandEnd}px`)
      root.style.setProperty('--mode-start', `${modeStart}px`)
      root.style.setProperty('--mode-end', `${modeEnd}px`)
    }
    const measureLayout = () => {
      navHeight = parseFloat(getComputedStyle(root).getPropertyValue('--nav-height')) || 76
      gardenHeight = gardenElement.offsetHeight
      measureHeader()
    }
    const updateScroll = () => {
      const collapse = Math.max(1, gardenHeight - navHeight)
      const scrollY = window.scrollY
      progress = clamp(scrollY / collapse)
      visibleHeight = Math.max(navHeight, gardenHeight - scrollY)
      const fadeAmount = smooth(progress / 0.08) * (1 - smooth((progress - 0.3) / 0.35))
      root.style.setProperty('--edge-fade', `${64 * fadeAmount}px`)
      if (!cssScrollDriven) {
        const eased = smooth(progress)
        const stuckOffset = Math.min(scrollY, collapse)
        const headerOffset = ((width <= 680 ? 104 : 132) - navHeight) * 0.5 * (1 - eased)
        const properties: Record<string, string | number> = {
          '--fade-opacity': fadeAmount,
          '--header-y': `${headerOffset}px`,
          '--brand-x': `${brandStart + (brandEnd - brandStart) * eased}px`,
          '--mode-x': `${modeStart + (modeEnd - modeStart) * eased}px`,
          '--scene-scale': 1 - 0.88 * eased,
          '--scene-y': `${stuckOffset + (navHeight / 2 - height * 0.5 * 0.12) * eased + height * 0.04 * Math.sin(progress * Math.PI)}px`,
          '--scene-opacity': 1 - smooth((progress - 0.48) / 0.49),
          '--bar-opacity': smooth((progress - 0.42) / 0.58),
          '--hint-opacity': 1 - smooth(progress / 0.18),
          '--nav-opacity': smooth((progress - 0.8) / 0.2),
        }
        for (const [property, value] of Object.entries(properties)) root.style.setProperty(property, String(value))
      } else if (motionQuery.matches) {
        root.style.setProperty('--scene-opacity', String(1 - smooth((progress - 0.48) / 0.49)))
      }
      const nextNavReady = progress > 0.8
      if (nextNavReady !== navReady) {
        navReady = nextNavReady
        root.dataset.navReady = String(nextNavReady)
        navElement.inert = !nextNavReady
      }
      const nextHintInert = progress > 0.18
      if (nextHintInert !== hintInert) {
        hintInert = nextHintInert
        hintElement.inert = nextHintInert
      }
      const nextCanvasHidden = progress >= 0.97
      if (nextCanvasHidden !== canvasHidden) {
        canvasHidden = nextCanvasHidden
        canvasElement.setAttribute('aria-hidden', String(nextCanvasHidden))
        links?.setEnabled(!nextCanvasHidden)
      }
      syncAnimation()
    }
    const resize = () => {
      const nextWidth = canvasElement.clientWidth
      const nextHeight = canvasElement.clientHeight
      const resized = scene ? scene.resize() : (nextWidth !== width || nextHeight !== height)
      if (!resized && width > 0) return
      width = nextWidth
      height = nextHeight
      measureLayout()
      links?.sync()
      hideCursor()
      updateScroll()
      render()
    }
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !pointerQuery.matches) { hideCursor(); return }
      if (event.clientY > visibleHeight || progress >= 0.97 || modalOpen) { hideCursor(); return }
      if (!cursorVisible) {
        cursorVisible = true
        document.body.dataset.gardenCursor = 'true'
        cursorElement.style.opacity = '1'
      }
      cursorElement.style.left = `${event.clientX}px`
      cursorElement.style.top = `${event.clientY}px`
      const point = canvasPoint(event)
      scene?.setPointer(point)
      // Over the canvas, the link under the pointer; elsewhere (header, hint) the element's own.
      const link = event.target === canvasElement ? links?.hover(point) : links?.hover(null)
      cursorElement.dataset.active = String(Boolean(link) || (event.target instanceof Element && Boolean(event.target.closest('a,button'))))
      if (motionQuery.matches) render()
    }
    const onClick = (event: MouseEvent) => {
      if (progress >= 0.97 || modalOpen) return
      // Clicks are PointerEvents in current browsers; older ones report a mouse.
      const pointerType = 'pointerType' in event && typeof event.pointerType === 'string' && event.pointerType ? event.pointerType : 'mouse'
      links?.click(canvasPoint(event), pointerType)
    }
    const onScroll = () => {
      // Pause canvas particle blits while scrolling so the main thread stays responsive.
      scrolling = true
      window.clearTimeout(scrollTimer)
      scrollTimer = window.setTimeout(() => { scrolling = false; syncAnimation() }, 120)
      hideCursor()
      links?.disarm()
      updateScroll()
    }
    const onVisibility = () => { hideCursor(); syncAnimation() }
    const onMotionChange = () => { syncAnimation(); render() }

    // Development-only tools (debug overlay, editor…). Dead code in production builds.
    let disposed = false, detachDevTools: (() => void) | undefined
    if (import.meta.env.DEV && scene) {
      void import('../garden/dev/index.ts').then(({ attachDevTools }) => {
        if (disposed) return
        detachDevTools = attachDevTools({
          scene, canvas: canvasElement, palette, palettes: () => palettes, config: () => config,
          requestRender: () => render(performance.now()),
          setGarden(nextConfig, nextPalettes) {
            scene.setConfig(nextConfig)
            links?.sync()
            config = nextConfig
            palettes = nextPalettes
            scene.invalidate()
            render(performance.now())
          },
        })
      })
    }

    controller.current = {
      // The wordmark changes width with the theme, so re-measure the header.
      setEvening(value) {
        if (value === night) return
        night = value
        measureHeader()
        updateScroll()
        render()
      },
      setSeason(value) {
        const next = gardenSeasons[value]
        if (next === activeSeason) return
        activeSeason = next
        render()
      },
      setDialogOpen(value) {
        if (value === modalOpen) return
        modalOpen = value
        if (value) hideCursor()
      },
    }
    resize()
    // ResizeObserver also catches viewport-unit changes from mobile browser chrome.
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvasElement)
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    canvasElement.addEventListener('click', onClick)
    window.addEventListener('blur', hideCursor)
    document.addEventListener('mouseleave', hideCursor)
    document.addEventListener('visibilitychange', onVisibility)
    motionQuery.addEventListener('change', onMotionChange)
    pointerQuery.addEventListener('change', hideCursor)

    return () => {
      disposed = true
      detachDevTools?.()
      window.clearTimeout(scrollTimer)
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onPointerMove)
      canvasElement.removeEventListener('click', onClick)
      links?.destroy()
      window.removeEventListener('blur', hideCursor)
      document.removeEventListener('mouseleave', hideCursor)
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotionChange)
      pointerQuery.removeEventListener('change', hideCursor)
      hideCursor()
      controller.current = null
    }
  }, [])

  useLayoutEffect(() => { controller.current?.setEvening(evening) }, [evening])
  useLayoutEffect(() => { controller.current?.setSeason(season) }, [season])
  useLayoutEffect(() => { controller.current?.setDialogOpen(dialogOpen) }, [dialogOpen])

  return { experience, garden, canvas, targets, label, brand, mode, navigation, hint, cursor }
}
