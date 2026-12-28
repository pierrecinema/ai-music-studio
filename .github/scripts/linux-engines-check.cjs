// Linux check: the app's own installer (apps/desktop/src/main/engines.ts, bundled by the workflow) sets up the AI Instruments on a
// distribution that has Python 3.12 only: they need 3.10 or 3.11, so the app has to bring its own (issue #512).
const { installGroups, findPython, bundledPython } = require(process.argv[2])
const fs = require('fs')

;(async () => {
  console.log('Python of the system:', JSON.stringify(await findPython()))
  const r = await installGroups(['aiinst'], 'cpu', (l) => console.log(l))
  console.log('result', JSON.stringify(r), "the app's own Python:", fs.existsSync(bundledPython()))
  if (!r.ok || !fs.existsSync(bundledPython())) { console.error('::error::' + (r.error || 'the own Python was not used')); process.exit(1) }
})().catch((e) => { console.error('::error::' + e.stack); process.exit(1) })
