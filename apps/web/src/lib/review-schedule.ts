import { INITIAL_SM2_STATE, applySM2 } from '@chess-openings/domain'

// The intervals (in days) a new line would get if every review scored `quality`. Runs the real
// SM-2 from the domain, so what the landing page promises is what the app does.
export function reviewSchedule(quality: number, reviews: number): number[] {
  const intervals: number[] = []
  let state = INITIAL_SM2_STATE
  for (let i = 0; i < reviews; i++) {
    state = applySM2(state, quality)
    intervals.push(state.interval)
  }
  return intervals
}
