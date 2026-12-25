import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // The default 5 s is too little for a busy CI machine.
    testTimeout: 20_000,
  },
})
