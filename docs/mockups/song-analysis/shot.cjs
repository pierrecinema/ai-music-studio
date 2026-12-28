const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 400 }, deviceScaleFactor: 2 })
  for (let i = 1; i <= 5; i++) { await p.goto('file://' + __dirname + '/v' + i + '.html'); await p.screenshot({ path: __dirname + `/option-${i}.png`, fullPage: true }) }
  await b.close()
})()
