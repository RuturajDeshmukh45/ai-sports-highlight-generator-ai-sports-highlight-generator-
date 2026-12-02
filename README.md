# AI Sports Highlight Generator

An AI-powered and manual sports highlight platform built with **React + Vite**, **Node.js + Express**, **SQLite**, and a **Python + OpenCV** AI engine.

## Features
- **AI & Manual Highlighting**: Upload match footage with optional match details (teams, tournament, key player) to generate AI highlights or manually mark key timestamps.
- **Permanent SQLite Persistence**: Stores uploaded videos (BLOB with HTTP 206 byte-range streaming), highlights, match details, and editor state in `backend/database/sports_highlights.db`.
- **Interactive Video Editor**: Real per-video timeline filmstrip extraction, precision trim, split segments, manual highlight markers, text overlays, color filters, speed control, and export.
- **Dashboard & Analytics**: Live highlight library, quick preview, and real-time analytics across active videos.

## Tech Stack
- **Frontend**: React 18, Vite 4, HTML5 Video & Canvas API, Web Audio API, IndexedDB
- **Backend**: Node.js, Express 4, Multer, SQLite3 (`backend/database/sports_highlights.db`)
- **AI Engine (CLI)**: Python 3.11+, OpenCV, NumPy, Pillow (optional YOLOv4 + FFmpeg)

## Quick Setup & Run

See **[docs/SETUP.md](docs/SETUP.md)** for complete instructions, or run the automated setup script on Windows PowerShell:

```powershell
# 1. Run setup (installs backend, frontend, initializes SQLite DB, and optional Python deps)
.\setup.ps1
```

Then start the backend and frontend in **two terminals**:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend App (http://localhost:3000)
cd frontend
npm run dev
```

Open **http://localhost:3000** in your browser.

## API Endpoints
| Method | Endpoint | Description |
|--------|---------|-------------|
| `POST` | `/api/videos/upload` | Upload video into SQLite DB and generate highlight |
| `GET` | `/api/videos` | List stored videos |
| `GET` | `/api/videos/:id/stream` | Stream video with HTTP 206 byte-range support |
| `DELETE` | `/api/videos/:id` | Delete video from SQLite DB |
| `GET` | `/api/highlights` | List highlights from SQLite DB |
| `POST` | `/api/highlights` | Create a manual or AI highlight in SQLite DB |
| `PUT` | `/api/highlights/:id` | Update highlight details, events, or edits |
| `DELETE` | `/api/highlights/:id` | Delete highlight from SQLite DB |
| `POST` | `/api/highlights/:id/export` | Mark highlight as exported |
| `GET` | `/api/events` | List sample detected events |
| `GET` | `/api/events/types` | List event types per sport |

## Project Structure
- `frontend/` — React + Vite web application
- `backend/` — Express API & SQLite database (`database/sports_highlights.db`)
- `ai-engine/` — Python OpenCV/YOLO CLI pipeline (`main.py`)
- `docs/SETUP.md` — Detailed setup & troubleshooting guide
- `setup.ps1` — Automated Windows setup script
