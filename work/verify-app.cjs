// Drives the built app in a browser: node work/verify-app.cjs [url] [screenshot folder]
// Start it first with `npm run dev`. Needs Playwright.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')

const url = process.argv[2] ?? 'http://localhost:5173/'
const shots = process.argv[3]

async function main() {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const problems = []
  const open = async (options, address = url) => {
    const context = await browser.newContext(options)
    const page = await context.newPage()
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()) })
    await page.goto(address)
    await page.locator('h1').waitFor()
    await page.locator('.stage.ready').waitFor()
    return page
  }
  const shoot = async (page, name, fullPage = true) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage }) }
  const fits = async (page, name) => {
    const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    assert.ok(scroll <= client, `${name} scrolls sideways: ${scroll} > ${client}`)
  }
  const openFolds = (page) => page.locator('details > summary').evaluateAll((items) => items.forEach((item) => { item.parentElement.open = true }))

  // Every section open, at each width and theme.
  for (const [name, width, height, colorScheme] of [['phone', 390, 844, 'light'], ['small-phone', 360, 640, 'dark'], ['pane', 720, 900, 'light'], ['desktop', 1280, 800, 'light'], ['desktop-dark', 1280, 800, 'dark']]) {
    const page = await open({ viewport: { width, height }, colorScheme })
    await fits(page, name)
    await shoot(page, name, false)
    for (const group of ['Rent', 'Both', 'Buy']) {
      await page.getByRole('tab', { name: group }).click()
      await fits(page, `${name}, ${group}`)
      await shoot(page, `${name}-${group.toLowerCase()}`, false)
    }
    await openFolds(page)
    await page.waitForTimeout(300)
    await fits(page, `${name}, all sections open`)
    await shoot(page, `${name}-open`)
    await page.context().close()
  }

  // Editing changes the answer, and the page remembers it.
  const page = await open({ viewport: { width: 1280, height: 800 } })
  assert.match(await page.locator('h1').innerText(), /^Buying wins/)
  assert.match(await page.locator('.gap').innerText(), /^You’d have \$71,498 \(4\.8%\) more/)
  await page.locator('#stay').fill('10')
  assert.match(await page.locator('h1').innerText(), /^Renting wins/)
  assert.match(await page.locator('.flip').innerText(), /Buying wins if you stay \d+ years or more/)
  await page.getByLabel('Home price', { exact: true }).fill('400,000')
  await page.getByLabel('Down payment as a percent of the price').fill('25')
  assert.equal(await page.getByLabel('Down payment', { exact: true }).inputValue(), '100,000')
  await openFolds(page)
  await page.getByRole('tab', { name: 'Buy' }).press('ArrowRight')
  assert.equal(await page.getByLabel('Starting investment').inputValue(), '115,000')
  await page.getByRole('tab', { name: 'Buy' }).click()
  await page.getByLabel('Rent from roommates').fill('800')
  assert.match(await page.locator('.monthly').innerText(), /Rent from roommates\s+-\$800/)
  await page.getByLabel('Refinance in year').fill('5.5')
  await page.getByLabel('Refinance in year').press('Tab')
  await page.reload()
  assert.equal(await page.getByLabel('Home price', { exact: true }).inputValue(), '400,000')

  // The slider track sets the stay, and the taller building belongs to the winner.
  const track = await page.locator('#stay').boundingBox()
  await page.mouse.click(track.x + track.width - 4, track.y + track.height / 2)
  assert.match(await page.locator('.stepper output').innerText(), /^40 years/)

  await page.waitForTimeout(1500)
  const tops = await page.locator('.tag').evaluateAll((tags) => tags.map((tag) => tag.getBoundingClientRect().bottom))
  const winner = { 'If you buy': 'Buy', 'If you rent': 'Rent' }[await page.locator('.tag.ahead dt').innerText()]
  assert.equal(tops[0] < tops[1] ? 'Buy' : 'Rent', winner)
  assert.match(await page.locator('h1').innerText(), new RegExp(`^${winner}ing wins`))

  // The monthly difference on the tab panel is the one in the monthly section.
  const saved = (await page.locator('.invests b').innerText()).trim()
  assert.ok((await page.locator('.monthly .lead-line').innerText()).includes(`${saved} less a month`))

  // Setups that ship with a copy of the page show at the top and in Saved, and leaving your own edits can be undone.
  const setups = await browser.newContext({ viewport: { width: 360, height: 640 } })
  await setups.addInitScript(() => {
    const inputs = { homePrice: 300000, downPayment: 60000, horizonYears: 8 }
    window.rentVsBuyPresets = [{ name: 'Sample one', inputs, takeHome: 6000 }, { name: 'Sample two', inputs: { ...inputs, homePrice: 600000 }, takeHome: 9000 }]
  })
  const own = await setups.newPage()
  await own.goto(url)
  await own.locator('.stage.ready').waitFor()
  await fits(own, 'setups')
  await own.getByRole('button', { name: 'Sample two', exact: true }).click()
  assert.equal(await own.getByLabel('Home price', { exact: true }).inputValue(), '600,000')
  assert.equal(await own.locator('.toast').count(), 0)
  assert.match(await own.locator('.month-total').first().innerText(), /% of take-home pay/)
  await own.getByLabel('Home price', { exact: true }).fill('650,000')
  await own.getByRole('button', { name: 'Sample one', exact: true }).click()
  await own.getByRole('button', { name: 'Undo' }).click()
  assert.equal(await own.getByLabel('Home price', { exact: true }).inputValue(), '650,000')

  // Without WebGL the same totals show as two bars.
  const flatContext = await browser.newContext()
  await flatContext.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  const flat = await flatContext.newPage()
  await flat.goto(url)
  await flat.locator('.stage.flat .tag.ahead').waitFor()
  await shoot(flat, 'no-webgl', false)

  // Save, delete, undo, and bring in a pasted setup.
  await page.getByRole('button', { name: /^Saved/ }).click()
  await page.getByLabel('Scenario name').fill('Test home')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Delete Test home' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Open Test home' }).waitFor()
  await shoot(page, 'saved', false)
  await page.getByText('Move to another device').click()
  await page.getByLabel('Paste a copied setup').fill('nonsense')
  await page.getByRole('button', { name: 'Open pasted setup' }).click()
  await page.getByRole('alert').waitFor()
  await page.getByLabel('Paste a copied setup').fill('{"homePrice":900000,"downPayment":180000,"horizonYears":7,"mortgageTermYears":30}')
  await page.getByRole('button', { name: 'Open pasted setup' }).click()
  assert.equal(await page.getByLabel('Home price', { exact: true }).inputValue(), '900,000')
  assert.match(await page.locator('.stepper output').innerText(), /^7 years/)
  await page.getByRole('button', { name: 'Undo' }).click()
  assert.equal(await page.getByLabel('Home price', { exact: true }).inputValue(), '400,000')

  // Saving works in a sandboxed frame, which blocks forms, and hides what can't work there.
  const host = await (await browser.newContext()).newPage()
  await host.goto(url)
  await host.evaluate((src) => { document.body.innerHTML = `<iframe sandbox="allow-scripts allow-same-origin" style="width:700px;height:700px" src="${src}"></iframe>` }, `${url}?framed`)
  const frame = host.frameLocator('iframe')
  await frame.getByRole('button', { name: /^Saved/ }).click()
  await frame.getByLabel('Scenario name').fill('Framed')
  await frame.getByRole('button', { name: 'Save', exact: true }).click()
  await frame.getByRole('button', { name: 'Open Framed' }).waitFor({ timeout: 5000 })
  assert.equal(await frame.getByText('Copy link').count(), 0)

  // A broken link still opens the page.
  const broken = await open({}, `${url}#eyJob3Jpem9uWWVhcnMiOjEwMDAwMDAwMH0=`)
  await broken.getByText('That link didn’t work').waitFor()

  assert.deepEqual(problems, [])
  console.log('All interface checks passed.')
  await browser.close()
}

main().catch((error) => { console.error(error); process.exit(1) })
