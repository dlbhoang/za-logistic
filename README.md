# Frontend Overview

This directory contains the static client files for ZA Logistics.

## Layout

- `index.html` – main spreadsheet application (Sheets Lite)
- `login.html` – login page used by all roles
- `admin.html` – administrative interface for user management
- `api-config.html` – utility page to edit API configuration stored in `localStorage`
- `data-input.html` – quick forms for inserting reference data (customers, vehicles, etc.)

### Legacy / developer tools

- `legacy/` – archive of deprecated or development-only HTML files:
  - `admin-fixed.html` – outdated copy of admin UI
  - `home.html` – landing page listing all tools (superseded by direct links)
  - `sheets-config.html` – older API configuration UI
  - `cors-test.html` – CORS/health‑check helper

## JavaScript modules

Code is organized under several subfolders:
- `actions`, `core`, `input`, `logic`, `luong`, `map`, `sync`, `ui`, `utils`, etc.

Reused configuration logic lives in `safe-storage-init.js`; global constants set by
`/config.js` (served by the backend) allow deployment-time values.

## Notes for maintainers

- Only the files listed above are needed for production deployment.  Legacy HTML
  can be removed entirely once no longer required by developers.
- To change the API host used by the UI, set the `FRONTEND_API_BASE_URL` environment
  variable on the server (see `server/.env.example`).
