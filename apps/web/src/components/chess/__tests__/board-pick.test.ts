import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { I18nProvider } from '@/i18n/client'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { ChessBoard } from '../board/ChessBoard'

const board = (props: Partial<ComponentProps<typeof ChessBoard>>) =>
  renderToStaticMarkup(
    createElement(
      I18nProvider,
      { locale: 'pt', messages: messagesFor('pt') } as ComponentProps<typeof I18nProvider>,
      createElement(ChessBoard, { fen: ChessWrapper.STARTING_FEN, side: 'white', moves: new Map([['e2', ['e4']]] as const), ...props }),
    ),
  )

it('a screen that asks which piece is in the hand gets the same board as one that does not', () => {
  expect(board({ onPick: () => {} })).toBe(board({}))
})
