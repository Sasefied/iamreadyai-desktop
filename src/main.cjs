const { app, BrowserWindow, Menu, Tray, dialog, nativeImage, shell, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const APP_URL = process.env.IAMREADYAI_APP_URL || 'https://app.iamreadyai.com'

function isHttpUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function isTrustedUrl(value) {
  try {
    const appUrl = new URL(APP_URL)
    const url = new URL(value)
    if (url.protocol !== appUrl.protocol && !['localhost', '127.0.0.1'].includes(url.hostname)) return false
    return url.host === appUrl.host
      || url.hostname === 'iamreadyai.com'
      || url.hostname.endsWith('.iamreadyai.com')
      || ['localhost', '127.0.0.1'].includes(url.hostname)
  } catch {
    return false
  }
}

let splashWindow = null
let mainWindow = null
let tray = null

function createDesktopShortcut() {
  const appName = 'IamReadyAI'
  try {
    const desktopPath = app.getPath('desktop')
    let shortcutPath

    if (process.platform === 'win32') {
      shortcutPath = path.join(desktopPath, `${appName}.lnk`)
      const ok = shell.writeShortcutLink(shortcutPath, 'overwrite', {
        target: process.execPath,
        icon: process.execPath,
        description: 'IamReadyAI desktop app'
      })
      if (!ok) throw new Error(`Could not write ${shortcutPath}`)
    } else if (process.platform === 'darwin') {
      shortcutPath = path.join(desktopPath, `${appName}.app`)
      const appBundle = app.isPackaged
        ? path.resolve(path.dirname(process.execPath), '..', '..', '..')
        : null
      if (!appBundle) throw new Error('Desktop shortcut is only available in the packaged app on macOS')
      fs.rmSync(shortcutPath, { recursive: true, force: true })
      fs.symlinkSync(appBundle, shortcutPath, 'dir')
    } else {
      shortcutPath = path.join(desktopPath, `${appName}.desktop`)
      const iconPath = path.join(__dirname, 'icon.png')
      fs.writeFileSync(shortcutPath, [
        '[Desktop Entry]',
        'Type=Application',
        `Name=${appName}`,
        'Comment=IamReadyAI desktop app',
        `Exec=${process.execPath}`,
        `Icon=${iconPath}`,
        'Terminal=false',
        'Categories=Education;',
        ''
      ].join('\n'))
      fs.chmodSync(shortcutPath, 0o755)
    }

    void dialog.showMessageBox({
      type: 'info',
      message: 'Desktop shortcut created',
      detail: shortcutPath
    })
    return true
  } catch (error) {
    void dialog.showErrorBox('Could not create desktop shortcut', String(error?.message || error))
    return false
  }
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function buildApplicationMenu() {
  const template = [
    ...(process.platform === 'darwin'
      ? [{ label: 'IamReadyAI', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'quit' }] }]
      : []),
    {
      label: 'File',
      submenu: [
        { label: 'Create Desktop Shortcut', click: () => createDesktopShortcut() },
        { type: 'separator' },
        ...(process.platform === 'darwin' ? [] : [{ role: 'quit' }])
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createTray() {
  try {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 })
    tray = new Tray(icon)
    tray.setToolTip('IamReadyAI')
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open IamReadyAI', click: focusMainWindow },
      { label: 'Create Desktop Shortcut', click: () => createDesktopShortcut() },
      { type: 'separator' },
      { role: 'quit' }
    ]))
    tray.on('click', focusMainWindow)
  } catch {
    tray = null
  }
}

function closeSplash() {
  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close()
  splashWindow = null
}

function showSplashError(message) {
  if (!splashWindow || splashWindow.isDestroyed()) return
  const script = `(() => {
    const status = document.getElementById('status')
    const loader = document.querySelector('.loader')
    if (loader) loader.style.display = 'none'
    if (status) { status.textContent = ${JSON.stringify(message)}; status.hidden = false }
  })()`
  void splashWindow.webContents.executeJavaScript(script).catch(() => {})
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 480,
    height: 360,
    resizable: false,
    frame: false,
    center: true,
    show: false,
    alwaysOnTop: true,
    title: 'IamReadyAI',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#fafafa',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  })

  splashWindow.once('ready-to-show', () => splashWindow.show())
  splashWindow.on('closed', () => { splashWindow = null })
  void splashWindow.loadFile(path.join(__dirname, 'splash.html'))
}

function createWindow() {
  createSplashWindow()

  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    title: 'IamReadyAI',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#fafafa',
    // Visible menu bar (File > Create Desktop Shortcut) so the option is
    // discoverable, unlike the hidden-menu reference shell.
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  })
  mainWindow = window

  let appShown = false
  let loadFailed = false
  const loadTimeout = setTimeout(() => {
    if (!appShown) showSplashError(`Could not load ${APP_URL}. Check your connection, then restart the app.`)
  }, 20000)

  window.on('closed', () => {
    clearTimeout(loadTimeout)
    closeSplash()
    if (mainWindow === window) mainWindow = null
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url) && isTrustedUrl(url)) return { action: 'allow' }
    if (isHttpUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedUrl(url)) {
      event.preventDefault()
      if (isHttpUrl(url)) void shell.openExternal(url)
    }
  })

  window.webContents.on('did-finish-load', () => {
    if (appShown || loadFailed || !isHttpUrl(window.webContents.getURL())) return
    appShown = true
    clearTimeout(loadTimeout)
    closeSplash()
    window.show()
    window.focus()
  })

  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
    if (appShown || !isMainFrame || errorCode === -3) return
    loadFailed = true
    showSplashError(`Could not load IamReadyAI (${errorDescription}). Check your connection, then restart the app.`)
  })

  void window.loadURL(APP_URL)
}

app.whenReady().then(() => {
  buildApplicationMenu()
  createTray()
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
