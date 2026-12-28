// stands in for Electron when the app's installer runs in a check without the app (linux-engines.yml)
const path = require('path')
const root = process.env.AMS_CHECK_DIR
module.exports = {
  app: { isPackaged: false, getVersion: () => '0.0.0', getPath: (n) => path.join(root, n), getAppPath: () => path.join(process.cwd(), 'apps/desktop')       // started in the root of the repository },
  is: { dev: true }
}
