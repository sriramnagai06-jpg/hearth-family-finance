# Hearth Family Finance (PWA)

Hearth Family Finance is an installable Progressive Web App (PWA) for personal and family finance management. It preserves all existing features—dashboard, daily income & expenses, monthly budgets, purchases & stock, accounting & ledger, trial balance, trading & P&L accounts, balance sheet, cash/fund flow, reports, receipt scanning, CSV export, and JSON backup/restore—while adding mobile/desktop installation and offline support.

## PWA Features
- **Installable App**: Standalone display mode (opens without browser address bar) with custom `192x192` and `512x512` icons.
- **Offline Support**: Service worker caches the app shell (`index.html`, `styles.css`, `app.js`, `pwa.js`, `manifest.webmanifest`, icons) and shows an **Online / Offline** status badge in the top bar.
- **Local-First Storage**: All existing `localStorage` data and backup/restore features remain intact.

## Cloud Sync Configuration (Optional)
By default, Hearth runs in **Local Storage** mode so your data stays in your browser without requiring any backend.
To enable multi-device cloud sync later (e.g., **Supabase** or **Firebase**):
1. Create a Supabase or Firebase project with Row-Level Security (RLS) / Security Rules enabled so each authenticated user can only access their own records.
2. Only use **public** client keys (e.g., Supabase `anon` key or Firebase public web config) in frontend code—**never** place `service_role` or secret API keys in frontend files.
3. Set `window.HEARTH_CLOUD_CONFIG = { url: "...", anonKey: "..." }` before `pwa.js` loads.

## Deploy to GitHub Pages (HTTPS)

1. **Upload all project files to GitHub**:
   - Create a new repository on GitHub (e.g., `hearth-family-finance`).
   - Upload all files from this folder (`index.html`, `styles.css`, `app.js`, `pwa.js`, `manifest.webmanifest`, `service-worker.js`, `README.md`, and the `icons/` folder).
2. **Enable GitHub Pages**:
   - Go to your repository **Settings** → **Pages**.
   - Under **Build and deployment**, select **Deploy from a branch**.
   - Choose `main` branch and `/ (root)` folder, then click **Save**.
3. **Get your public HTTPS website link**:
   - Wait 1–2 minutes and refresh the Pages settings page.
   - GitHub will show your live HTTPS URL (e.g., `https://<your-username>.github.io/hearth-family-finance/`).
4. **Open the link on Android Chrome**:
   - Open Chrome on your Android phone and visit your GitHub Pages HTTPS URL.
5. **Install the app on your mobile**:
   - Tap the **Install App** button in the top bar, or tap Chrome's **⋮** menu → **Add to Home screen** / **Install app**.
6. **Install the app on your laptop**:
   - Open the same HTTPS URL in Chrome or Edge on your laptop.
   - Click the **Install App** button in the top bar (or the install icon in the address bar) to launch Hearth as a standalone desktop app.
