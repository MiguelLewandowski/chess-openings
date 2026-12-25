// The opponents of the free game, from the weakest to the strongest.
export const OPPONENT_LEVELS = ['l400', 'l600', 'l800', 'l1000', 'l1200', 'l1400', 'l1600'] as const
export type OpponentLevel = (typeof OPPONENT_LEVELS)[number]

// Who already plays begins here (see GameLadder).
export const FIRST_OPPONENT: OpponentLevel = 'l600'
