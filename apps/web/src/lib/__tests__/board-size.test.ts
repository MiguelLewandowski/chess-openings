import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  BOARD_SIZE_COOKIE,
  BOARD_SIZE_MIN,
  BOARD_SIZE_STEP,
  boardSizeAfterKey,
  boardSizeCookieValue,
  boardSizeFromPointer,
  boardSizeStyle,
  clampBoardSize,
  parseBoardSize,
} from '@/lib/board-size'

describe('clampBoardSize', () => {
  it('keeps a size between the minimum and what fits', () => {
    expect(clampBoardSize(500, 800)).toBe(500)
    expect(clampBoardSize(100, 800)).toBe(BOARD_SIZE_MIN)
    expect(clampBoardSize(1200, 800)).toBe(800)
  })

  it('never grows past what fits, even when that is under the minimum (a small window)', () => {
    expect(clampBoardSize(500, 240)).toBe(240)
    expect(clampBoardSize(100, 240)).toBe(240)
  })

  it('rounds to whole pixels', () => {
    expect(clampBoardSize(412.6, 800)).toBe(413)
  })
})

describe('parseBoardSize', () => {
  it('reads a saved size in pixels', () => {
    expect(parseBoardSize('480')).toBe(480)
  })

  it('says nothing about a missing, broken or absurd value, so the board stays automatic', () => {
    expect(parseBoardSize(null)).toBeNull()
    expect(parseBoardSize(undefined)).toBeNull()
    expect(parseBoardSize('')).toBeNull()
    expect(parseBoardSize('auto')).toBeNull()
    expect(parseBoardSize('12abc')).toBeNull()
    expect(parseBoardSize('-300')).toBeNull()
    expect(parseBoardSize('99999')).toBeNull()
  })

  it('lifts a value under the minimum to the minimum', () => {
    expect(parseBoardSize('150')).toBe(BOARD_SIZE_MIN)
  })
})

describe('boardSizeCookieValue', () => {
  it('writes a cookie the server reads back, for the whole site and a year', () => {
    const cookie = boardSizeCookieValue(480)
    expect(cookie.startsWith(`${BOARD_SIZE_COOKIE}=480;`)).toBe(true)
    expect(cookie).toContain('path=/')
    expect(cookie).toContain('max-age=31536000')
    expect(parseBoardSize(cookie.split(';')[0].split('=')[1])).toBe(480)
  })

  it('expires the cookie when the board goes back to automatic', () => {
    expect(boardSizeCookieValue(null)).toContain('max-age=0')
  })
})

describe('boardSizeFromPointer', () => {
  it('follows the pointer from the board top-left corner, by the larger of the two sides', () => {
    expect(boardSizeFromPointer({ left: 100, top: 50 }, { x: 600, y: 400 })).toBe(500)
    expect(boardSizeFromPointer({ left: 100, top: 50 }, { x: 300, y: 650 })).toBe(600)
  })
})

describe('boardSizeAfterKey', () => {
  const at = (key: string, current = 500, max = 800) => boardSizeAfterKey(key, current, max)

  it('grows and shrinks one step with the arrows', () => {
    expect(at('ArrowRight')).toBe(500 + BOARD_SIZE_STEP)
    expect(at('ArrowUp')).toBe(500 + BOARD_SIZE_STEP)
    expect(at('ArrowLeft')).toBe(500 - BOARD_SIZE_STEP)
    expect(at('ArrowDown')).toBe(500 - BOARD_SIZE_STEP)
  })

  it('jumps to the ends with Home and End', () => {
    expect(at('Home')).toBe(BOARD_SIZE_MIN)
    expect(at('End')).toBe(800)
  })

  it('stays inside the limits', () => {
    expect(at('ArrowRight', 795)).toBe(800)
    expect(at('ArrowLeft', BOARD_SIZE_MIN + 2)).toBe(BOARD_SIZE_MIN)
  })

  it('ignores other keys, so the page keeps them', () => {
    expect(at('Enter')).toBeNull()
    expect(at('a')).toBeNull()
  })
})

describe('boardSizeStyle', () => {
  it('hands the saved size to the screens as a CSS variable, and nothing when automatic', () => {
    expect(boardSizeStyle(480)).toEqual({ '--board-pref': '480px' })
    expect(boardSizeStyle(null)).toEqual({})
  })
})

// Every screen with a board has to honor the saved size; this locks that each one reads it.
const SRC = fileURLToPath(new URL('../..', import.meta.url))
const read = (path: string) => readFileSync(`${SRC}/${path}`, 'utf8')

function screensIgnoringSize(sources: Record<string, string>): string[] {
  return Object.entries(sources)
    .filter(([, source]) => !(source.includes('var(--board-pref') && source.includes('BoardResizeHandle')))
    .map(([name]) => name)
}

describe('the board screens honor the saved size', () => {
  it('flags a screen that ignores it (golden case: the layout before the handle)', () => {
    expect(screensIgnoringSize({ lesson: '<div className="[--lesson-board:min(calc(100dvh-3rem),calc(100cqw-24rem))]">' })).toEqual(['lesson'])
  })

  it('reads the saved size on the lesson, the puzzles and the game', () => {
    expect(
      screensIgnoringSize({
        lesson: read('components/chess/lesson.css') + read('components/chess/LessonFrame.tsx'),
        puzzles: read('components/puzzle/PuzzleStage.tsx'),
        play: read('components/chess/GameScreen.tsx'),
      }),
    ).toEqual([])
  })
})
