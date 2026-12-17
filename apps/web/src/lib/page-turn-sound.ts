import { leafSlots } from './riffle-leaves'
import { APP_RIFFLE, createPageTurnGate, riffleVariation, type PageTurnTrigger, type Riffle } from './sound-cues'
import { readSavedSoundSetting, sounds, userHasTouched } from './sound'

// The riffle of the shelves' books: a book opening under the pointer, the keyboard focus or a
// first tap turns its leaves on screen and, when allowed, in the ear, from the same riffle, so
// every click lands on a leaf. The leaves turn even when the sound is off or not yet unlocked. One listener on the row, delegated to its `.shelf-book`s (the landing's clones
// included). The rules of when it may play are in sound-cues.ts; `isAutomatic` tells whether the
// row is moving by itself, so a book sliding under a still pointer stays silent.
export function listenForPageTurns(row: HTMLElement, { isAutomatic = () => false }: { isAutomatic?: () => boolean } = {}) {
  const gate = createPageTurnGate()
  let hovered: Element | null = null

  const turn = (trigger: PageTurnTrigger, book: Element) => {
    const riffle = riffleVariation(APP_RIFFLE)
    if (book instanceof HTMLElement) showLeaves(book, riffle)
    const allowed = gate.allow({
      trigger,
      now: performance.now(),
      automatic: trigger === 'hover' && isAutomatic(),
      interacted: userHasTouched(),
      savedSetting: readSavedSoundSetting(),
    })
    if (allowed) sounds.pageTurn(riffle)
  }

  const onPointerOver = (e: PointerEvent) => {
    const book = (e.target as Element).closest('.shelf-book')
    if (book === hovered) return
    hovered = book
    if (!book) return
    // A touch only opens the book on its tap (below); the hover's riffle is for the mouse.
    if (e.pointerType === 'mouse') turn('hover', book)
  }
  const onPointerLeave = () => {
    hovered = null
  }
  // Only the keyboard's focus opens a book (a click's focus is not :focus-visible).
  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as Element
    const book = target.closest('.shelf-book')
    if (book && target.matches(':focus-visible')) turn('focus', book)
  }

  row.addEventListener('pointerover', onPointerOver)
  row.addEventListener('pointerleave', onPointerLeave)
  row.addEventListener('focusin', onFocusIn)
  return {
    // A first tap is opening this book.
    tapped: (book: HTMLElement) => turn('tap', book),
    stop: () => {
      row.removeEventListener('pointerover', onPointerOver)
      row.removeEventListener('pointerleave', onPointerLeave)
      row.removeEventListener('focusin', onFocusIn)
    },
  }
}

// Gives each leaf of the book its moment (--leaf-delay) and hides the ones this riffle does not
// turn. Custom properties only: the turn itself is a CSS transform (globals.css, "Shelf books").
function showLeaves(book: HTMLElement, riffle: Riffle) {
  const leaves = book.querySelectorAll<HTMLElement>('.leaf[data-slot]')
  const slots = leafSlots(riffle)
  for (const leaf of Array.from(leaves)) {
    const slot = slots[Number(leaf.dataset.slot) - 1]
    if (!slot || slot.delayMs === null) {
      leaf.setAttribute('data-skip', '')
      continue
    }
    leaf.removeAttribute('data-skip')
    leaf.style.setProperty('--leaf-delay', `${slot.delayMs}ms`)
  }
}
