import { Fragment, type ReactNode } from 'react'

// A sentence with links in the middle: "{terms}" becomes the node given under `terms`.
export function LinkedText({ text, links }: { text: string; links: Record<string, ReactNode> }) {
  return text.split(/(\{\w+\})/).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1]
    return <Fragment key={index}>{name && name in links ? links[name] : part}</Fragment>
  })
}
