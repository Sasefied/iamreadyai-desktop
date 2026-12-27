# IamReadyAI Desktop

Cross-platform desktop shell for the existing IamReadyAI app (`iamready-app/`). It loads the deployed app at `https://app.iamreadyai.com` and keeps the existing web auth, backend, and dashboard UI unchanged.

## Run locally

Requires Node.js 22.12.0 or newer.

Start the web app first (and the backend it talks to), then run:

```powershell
cd ../iamready-backend && bun run dev   # :4000, if not already running
cd ../iamready-app && bun run dev       # :5174

cd ../iamready-desktop
npm install
npm run dev
```

`npm run dev` loads `http://localhost:5174`. To load another environment:

```powershell
$env:IAMREADYAI_APP_URL = 'https://app.iamreadyai.com'
npm start
```

## Build installers

Run the target command on the target operating system (Electron native packaging is not cross-compilation by default):

```powershell
npm run dist:win    # Windows NSIS installer + portable executable
npm run dist:mac    # macOS DMG + ZIP
npm run dist:linux  # Linux AppImage + Debian package
```

Artifacts are written to `release/`. Signing and notarization credentials are intentionally not included; production distribution should add those in CI.

Linux AppImage packaging needs Linux symlink support. From Windows, run the Linux command inside WSL2 (or on a Linux machine); native Windows PowerShell builds can fail with `EPERM` while creating the AppImage symlink.

## Desktop shortcut

There are two ways to get an IamReadyAI icon on the desktop:

1. **Installer (Windows NSIS):** the installer creates the desktop shortcut automatically (`build.nsis.createDesktopShortcut: true` in `package.json`). electron-builder's NSIS wizard has no shortcut checkbox, so installing always creates it and uninstalling removes it. The portable executable does not install anything, so it creates no shortcut.
2. **In the app (any build, including portable):** choose **File ▸ Create Desktop Shortcut** from the menu bar at the top of the window, or right-click the IamReadyAI tray icon and pick the same item. This creates `IamReadyAI.lnk` on the desktop (Windows; a `.app` symlink on macOS, a `.desktop` file on Linux) pointing at the running executable, and confirms with a dialog showing the path. Running it again overwrites the existing shortcut.
