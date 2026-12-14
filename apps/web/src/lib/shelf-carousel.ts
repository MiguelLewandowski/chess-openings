// The landing shelf as a carousel: a row that scrolls natively, with arrows and faded edges only
// when the books do not fit. The DOM is read by the component; the decisions live here.

export interface ScrollBox {
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}

export interface ShelfScroll {
  overflows: boolean
  atStart: boolean
  atEnd: boolean
}

// Browsers round scroll positions and widths; a few pixels of slack keep the arrows from
// flickering on and off at the edges.
const SLACK = 4

// How far one arrow press moves: most of a visible page, so the last book seen stays in sight.
const PAGE = 0.85

export function shelfScroll({ scrollLeft, clientWidth, scrollWidth }: ScrollBox): ShelfScroll {
  const max = scrollWidth - clientWidth
  return {
    overflows: max > SLACK,
    atStart: scrollLeft <= SLACK,
    atEnd: scrollLeft >= max - SLACK,
  }
}

export function pageTarget({ scrollLeft, clientWidth, scrollWidth }: ScrollBox, direction: -1 | 1): number {
  const max = Math.max(0, scrollWidth - clientWidth)
  const target = scrollLeft + direction * Math.round(clientWidth * PAGE)
  return Math.min(max, Math.max(0, target))
}
