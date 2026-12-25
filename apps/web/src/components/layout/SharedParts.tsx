'use client'

import Link from 'next/link'
import RouteError from '@/app/error'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { Button } from '@/components/ui'

const PARTS = [Link, RouteError, LanguageSwitcher, Button]

// Draws nothing: it only makes the parts almost every page has belong to the root layout. A page is
// sent what the layouts above it do not have yet, and the error, not-found and page files are asked
// for apart, so without this each of them brings its own copy of the same link and button.
export function SharedParts() {
  return PARTS.length > 0 ? null : undefined
}
