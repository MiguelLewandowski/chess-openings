import { onWindowError } from '@/lib/browser-errors'

window.addEventListener('error', ({ error, message, filename, lineno, colno }) =>
  onWindowError(error ?? message, filename ? `at ${filename}:${lineno}:${colno}` : ''),
)
window.addEventListener('unhandledrejection', ({ reason }) => onWindowError(reason))
