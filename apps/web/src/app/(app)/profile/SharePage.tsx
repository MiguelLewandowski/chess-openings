'use client'

import { useRef, useState } from 'react'
import { Button, buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'

const IMAGE = '/profile/imagem'

type Picture = { status: 'drawing' } | { status: 'failed' } | { status: 'ready'; file: File; url: string; canSend: boolean }

// The page's button: it shows the picture before anything leaves the notebook. The picture is
// fetched as the dialog opens, so that "Mandar" is one tap with the file at hand: a phone only
// opens its share sheet right after a tap.
export function SharePage() {
  const { t } = useI18n()
  const text = t.profile.share
  const dialog = useRef<HTMLDialogElement>(null)
  const [picture, setPicture] = useState<Picture>({ status: 'drawing' })

  async function draw() {
    setPicture({ status: 'drawing' })
    try {
      const response = await fetch(IMAGE)
      if (!response.ok) throw new Error(String(response.status))
      const file = new File([await response.blob()], `${text.file}.png`, { type: 'image/png' })
      // On a computer the share sheet is a detour: there, the file.
      const canSend = window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] })
      setPicture({ status: 'ready', file, url: URL.createObjectURL(file), canSend })
    } catch {
      setPicture({ status: 'failed' })
    }
  }

  function open() {
    dialog.current?.showModal()
    if (picture.status !== 'ready') void draw()
  }

  async function send(file: File) {
    try {
      await navigator.share({ files: [file] })
    } catch {
      // Closing the sheet is a choice, and "Salvar a imagem" is right there for anything else.
    }
  }

  return (
    <>
      <Button size="lg" onClick={open} className="w-full sm:w-auto">{text.open}</Button>
      <dialog
        ref={dialog}
        aria-label={text.title}
        // A click on the dark around the page closes it.
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="nb-plain m-auto w-[min(440px,calc(100vw-24px))] max-w-none p-0 text-ink-900 backdrop:bg-scrim"
      >
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          {/* As tall as the screen leaves it: the buttons never go below the fold. */}
          <div className="mx-auto flex aspect-[4/5] w-[min(100%,400px,calc((100dvh-240px)*0.8))] items-center justify-center bg-surface-sunken shadow-md">
            {picture.status === 'ready' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture.url} alt={text.alt} className="h-full w-full object-contain" />
            ) : (
              <p role="status" className="nb-ink p-4 text-center text-[20px]">{picture.status === 'failed' ? text.failed : text.drawing}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            {picture.status === 'failed' && <Button size="lg" onClick={draw}>{text.retry}</Button>}
            {picture.status === 'ready' && picture.canSend && <Button size="lg" onClick={() => send(picture.file)}>{text.send}</Button>}
            {picture.status === 'ready' && (
              <a href={picture.url} download={picture.file.name} className={buttonClasses({ size: 'lg', variant: picture.canSend ? 'secondary' : 'primary' })}>{text.save}</a>
            )}
            <Button size="lg" variant="ghost" onClick={() => dialog.current?.close()}>{text.close}</Button>
          </div>
        </div>
      </dialog>
    </>
  )
}
