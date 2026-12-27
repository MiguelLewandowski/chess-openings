import { createContext } from 'react'
import type { LessonPlace } from './LessonSheet'

// How a page of the lesson opens the look at what already passed; null when there is nothing to see.
// The frame of each kind of lesson provides it, and the page's header (LessonSheet) draws the button.
export type LookBackFrom = (from: { place: LessonPlace; page: string | null }) => (() => void) | null

export const LookBackContext = createContext<LookBackFrom | null>(null)
