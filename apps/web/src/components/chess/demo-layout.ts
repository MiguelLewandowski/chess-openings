// The demo's grid, shared by its live half (DemoLesson) and the stand-in that holds its place
// until the board comes near the screen (DemoStill). Phone: words, board, coach, actions. From
// lg the board takes the left and the words sit above the coach on the right.
export const DEMO_BOARD_COLUMN = 'lg:col-start-1 lg:col-span-7 lg:row-start-1 lg:row-span-2'
export const DEMO_PANEL_COLUMN = 'lg:col-start-8 lg:col-span-5 lg:row-start-2 flex flex-col gap-5'
export const DEMO_BOARD_FRAME = 'w-full max-w-[600px] lg:max-w-[min(600px,calc(100dvh-8.5rem))] mx-auto aspect-square'
export const DEMO_CAPTION = 'mt-3 text-center font-display italic text-caption text-ink-700'
// The coach's place while the line is being set up.
export const DEMO_PANEL_WAITING = 'h-64 animate-pulse bg-surface-sunken'
