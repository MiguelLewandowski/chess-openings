// LCP of the landing on a phone (390x844), as a new visitor, with the CPU slowed 4x and a slow
// 4G network. Median of RUNS loads. Usage: BASE=http://localhost:3301 LABEL=antes node medir-lcp.cjs
// (needs the `playwright` package resolvable, e.g. NODE_PATH=<folder>/node_modules).
const { chromium } = require('playwright')

const BASE = process.env.BASE || 'http://localhost:3301'
const RUNS = Number(process.env.RUNS || 7)

;(async () => {
  const browser = await chromium.launch()
  const values = []
  for (let i = 0; i < RUNS + 1; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
    await page.addInitScript(() => {
      window.__lcp = 0
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
    })
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 })
    await page.waitForTimeout(1500)
    const lcp = await page.evaluate(() => window.__lcp)
    // The first load warms the server (compiles nothing in production, but fills caches): left out.
    if (i > 0) values.push(Math.round(lcp))
    await ctx.close()
  }
  await browser.close()
  values.sort((a, b) => a - b)
  console.log(JSON.stringify({ label: process.env.LABEL || '', runs: values, median: values[Math.floor(values.length / 2)] }))
})()
