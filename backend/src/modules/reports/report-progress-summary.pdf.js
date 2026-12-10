import { chromium } from 'playwright-core'

let rendering = false

export async function writeReportProgressPdf(html) {
  if (rendering) return null
  rendering = true
  let browser

  try {
    const executablePath = process.env.P32_CHROMIUM_PATH || undefined
    browser = await chromium.launch({
      executablePath,
      channel: !executablePath && process.platform === 'win32' ? 'chrome' : undefined,
      chromiumSandbox: true,
      timeout: 10000,
    })
    const page = await browser.newPage({ javaScriptEnabled: false, offline: true })
    await page.setContent(html, { timeout: 10000 })
    return await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, timeout: 15000 })
  } finally {
    try {
      await browser?.close()
    } finally {
      rendering = false
    }
  }
}
