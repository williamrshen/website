import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'

const transitionName = (...parts: string[]) => parts.join('-').replace(/[^a-zA-Z0-9_-]/g, '-')

type MorphOptions = {
  /** Added as a view-transition-class, so CSS can style these elements' transition pseudo-elements. */
  transitionClass?: string
}

/**
 * Animate a layout change with the View Transitions API where available.
 *
 * Only elements visible *before* the change get a view-transition-name. Elements that exist
 * only in the new state are layered above the whole page (including the fixed nav) during
 * the transition, so those are left in the root snapshot and use their own CSS entrance.
 */
const activeMorphs = new WeakMap<HTMLElement, number>()
let morphId = 0

function morph(elements: Map<string, HTMLElement>, prefix: string, options: MorphOptions, update: () => void) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!('startViewTransition' in document) || reduceMotion) {
    update()
    return
  }
  const token = ++morphId
  const named = [...elements].filter(([, element]) => element.getClientRects().length > 0)
  for (const [key, element] of named) {
    activeMorphs.set(element, token)
    element.style.viewTransitionName = transitionName(prefix, key)
    if (options.transitionClass) element.style.setProperty('view-transition-class', options.transitionClass)
  }
  const cleanup = () => {
    for (const [, element] of named) {
      if (activeMorphs.get(element) !== token) continue
      activeMorphs.delete(element)
      element.style.viewTransitionName = ''
      element.style.removeProperty('view-transition-class')
    }
  }
  const transition = document.startViewTransition(update)
  transition.ready.catch(() => {})
  transition.updateCallbackDone.catch(() => {})
  transition.finished.then(cleanup, cleanup)
}

type Options = MorphOptions & {
  /** Runs when an item is selected or switched to via user interaction. */
  onSelect?: (id: string) => void
  /** Runs in the same render as closing; e.g. to reveal the card that focus returns to. */
  onClose?: (id: string) => void
}

/**
 * Selection state for a "cards collapse into a side list + detail panel" layout.
 * Opening and closing morph the cards with a view transition; switching items swaps in place.
 */
export function useDetailPanel<T extends { id: string }>(items: T[], prefix: string, options: Options = {}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const panelId = useId()
  const panelTitleId = useId()
  const cardRefs = useRef(new Map<string, HTMLElement>())
  const itemsRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const selected = items.find((item) => item.id === selectedId) ?? null
  const split = selected !== null

  // On entering the split view, make sure the chosen card is visible in the list
  // and the panel is on screen (it sits below the list on narrow viewports).
  useLayoutEffect(() => {
    if (!split || !selectedId) return
    const list = itemsRef.current
    const card = cardRefs.current.get(selectedId)
    if (list && card) {
      const listBox = list.getBoundingClientRect()
      const cardBox = card.getBoundingClientRect()
      if (cardBox.top < listBox.top || cardBox.bottom > listBox.bottom) list.scrollTop += cardBox.top - listBox.top - 8
    }
    const panel = panelRef.current
    if (panel && panel.getBoundingClientRect().top > window.innerHeight * 0.75) {
      panel.scrollIntoView({ block: 'start' })
    }
  }, [split, selectedId])

  const close = () => {
    if (!selectedId) return
    const id = selectedId
    const card = cardRefs.current.get(id)
    morph(cardRefs.current, prefix, options, () => {
      flushSync(() => {
        setSelectedId(null)
        options.onClose?.(id)
      })
      card?.focus({ preventScroll: true })
    })
  }

  /** Open an item, switch to it, or close the panel if it is already selected. */
  const select = (id: string) => {
    if (split && id === selectedId) close()
    else if (split) {
      setSelectedId(id)
      options.onSelect?.(id)
    } else {
      morph(cardRefs.current, prefix, options, () => flushSync(() => setSelectedId(id)))
      options.onSelect?.(id)
    }
  }

  /**
   * Show an item without toggling it closed if it's already open, e.g. from a link. `animate: false`
   * skips the morph, which would fight a scroll to the section; `focus` moves focus to its card
   * (call it from an event handler, not while rendering).
   */
  const open = (id: string, { animate = true, focus = false } = {}) => {
    if (id !== selectedId) {
      if (split || !animate) {
        if (focus) flushSync(() => setSelectedId(id))
        else setSelectedId(id)
      } else morph(cardRefs.current, prefix, options, () => flushSync(() => setSelectedId(id)))
    }
    if (focus) cardRefs.current.get(id)?.focus({ preventScroll: true })
  }

  /** Ref callback for each card, so the morph and focus restore can find it. */
  const cardRef = (id: string) => (element: HTMLElement | null) => {
    if (element) cardRefs.current.set(id, element)
    else cardRefs.current.delete(id)
  }

  /** Props for each card's button. */
  const cardProps = (id: string) => ({
    ref: cardRef(id),
    'aria-current': split && id === selectedId ? ('true' as const) : undefined,
    'aria-controls': split ? panelId : undefined,
    onClick: () => select(id),
  })

  /** Props for the element wrapping the list and the panel. */
  const containerProps = {
    onKeyDown: (event: KeyboardEvent) => {
      if (split && event.key === 'Escape') close()
    },
  }

  return { selected, split, select, open, close, cardProps, containerProps, itemsRef, panelRef, panelId, panelTitleId }
}

/** Update the URL hash to `#<section>/<item>` via replaceState so open panels are directly shareable. */
export function setSectionHash(sectionId: string, itemId: string) {
  const hash = `#${sectionId}/${encodeURIComponent(itemId)}`
  if (location.hash !== hash) {
    history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`)
  }
}

/** Forget a `#<section>/<item>` deep link so reloading doesn't reopen a closed panel. */
export function clearSectionHash(sectionId: string) {
  if (location.hash.startsWith(`#${sectionId}/`)) {
    history.replaceState(history.state, '', location.pathname + location.search)
  }
}

/**
 * Open a panel item from `#<section>/<item>` links (the garden's project plants, the margin scenes,
 * or a shared URL), both on load and when followed.
 */
export function useHashPanel<T extends { id: string }>(
  sectionId: string,
  items: T[],
  open: (id: string, options?: { animate?: boolean; focus?: boolean }) => void,
  enabled = true,
) {
  const latest = useRef({ items, open })
  useLayoutEffect(() => { latest.current = { items, open } })

  useEffect(() => {
    if (!enabled) return
    const prefix = `#${sectionId}/`
    const linked = (hash: string) => {
      if (!hash.startsWith(prefix)) return null
      let item: string
      try { item = decodeURIComponent(hash.slice(prefix.length)) } catch { return null }
      return latest.current.items.some((entry) => entry.id === item) ? item : null
    }
    const show = (item: string, focus: boolean) => {
      const section = document.getElementById(sectionId)
      const rect = section?.getBoundingClientRect()
      const inView = Boolean(rect && rect.top >= 0 && rect.top <= window.innerHeight * 0.55)
      if (section && !inView) section.scrollIntoView({ block: 'start' })
      latest.current.open(item, { animate: false, focus })
    }
    const onHashChange = () => {
      const item = linked(location.hash)
      if (item) show(item, true)
    }
    // Following the link that's already in the URL doesn't fire `hashchange`, so watch for that click.
    const onClick = (event: MouseEvent) => {
      const href = event.target instanceof Element ? event.target.closest('a[href^="#"]')?.getAttribute('href') : null
      const item = href && href === location.hash ? linked(href) : null
      if (item) { event.preventDefault(); show(item, true) }
    }
    const initial = linked(location.hash)
    if (initial) show(initial, false)
    window.addEventListener('hashchange', onHashChange)
    document.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      document.removeEventListener('click', onClick)
    }
  }, [sectionId, enabled])
}
