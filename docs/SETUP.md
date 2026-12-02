# AI Sports Highlight Generator — Complete Installation & Integration Guide

Step-by-step instructions to **install every technology**, **connect all layers together**, and **run and verify** the entire project.

---

## 1. Technologies Used in This Project

| Layer | Technology | Version / Package | Role in Project |
|---|---|---|---|
| **Frontend UI** | React + Vite | `react ^18.2.0`, `vite ^4.4.0` | SPA UI (`Dashboard`, `Upload`, `Highlights`, `ClipEditor`, `Analytics`) |
| **Browser Media & Storage** | HTML5 Video/Canvas, Web Audio API, IndexedDB | Native Browser APIs | Video playback, filmstrip frame extraction, audio FX, local blob cache |
| **Backend API** | Node.js + Express + Multer | `express ^4.18.2`, `multer ^1.4.5-lts.1`, `cors`, `dotenv` | REST API, in-memory file upload, HTTP 206 byte-range video streaming |
| **Database** | SQLite3 | `sqlite3 ^6.0.1` | Permanent DB (`backend/database/sports_highlights.db`) for video BLOBs & highlights |
| **AI Engine (CLI)** | Python + OpenCV + NumPy | `python 3.11+`, `opencv-python==4.9.0.80`, `numpy==1.26.4` | Frame sampling, motion & YOLOv4 object detection |
| **Media Cutting (CLI)** | FFmpeg *(optional)* | System binary (`ffmpeg`) | Cuts standalone highlight clips in `ai-engine/utils/clip_generator.py` |

---

## 2. Step-by-Step: How to Install Every Technology

### Step 1: Install Node.js & npm (Required for Frontend & Backend)
1. Download the **LTS** installer from **https://nodejs.org/**.
2. Run the `.msi` installer (keep default options so `node` and `npm` are added to PATH).
3. Restart your terminal and verify:
   ```bash
   node --version
   npm --version
   ```

### Step 2: Install Python 3.11+ & pip (Required for `ai-engine`)
1. Download Python 3.11+ from **https://www.python.org/downloads/**.
2. Run the installer and check **"Add Python to PATH"** before clicking **Install Now**.
3. Restart your terminal and verify:
   ```bash
   python --version
   pip --version
   ```

### Step 3: Install FFmpeg (Optional — for CLI Clip Cutting in `ai-engine`)
1. Download Windows builds from **https://ffmpeg.org/download.html** (e.g., `gyan.dev` `ffmpeg-release-essentials.zip`).
2. Extract to `C:\ffmpeg` so `C:\ffmpeg\bin\ffmpeg.exe` exists.
3. Add `C:\ffmpeg\bin` to Windows **System Environment Variables → Path**.
4. Restart your terminal and verify:
   ```bash
   ffmpeg -version
   ```
*(Note: Without FFmpeg, the web app still runs 100%, and `ai-engine/utils/clip_generator.py` falls back to simulation mode.)*

### Step 4: Install Recommended VS Code Extensions (Optional)
Open VS Code (`Ctrl + Shift + X`) and install:
- **Python** & **Pylance** (Microsoft)
- **ES7+ React/Redux/React-Native snippets** (dsznajder)
- **Prettier - Code formatter**

### Step 5: Install Project Dependencies (Backend, Frontend, AI Engine)

#### Option A — Automated Setup Script (Windows PowerShell)
From the `ai-sports-highlight-generator` root directory:
```powershell
.\setup.ps1
```
This automatically creates `backend/.env` from `backend/.env.example`, installs `backend` and `frontend` `node_modules`, initializes `backend/database/sports_highlights.db`, and installs `ai-engine/requirements.txt` if Python is available.

#### Option B — Manual Installation
1. **Backend (Express + Multer + SQLite3)**:
   ```bash
   cd backend
   npm install
   ```
   This installs `express`, `sqlite3`, `multer`, `cors`, `dotenv`, and `nodemon`.

2. **Frontend (React + Vite)**:
   ```bash
   cd ../frontend
   npm install
   ```
   This installs `react`, `react-dom`, `vite`, and `@vitejs/plugin-react`.

3. **Python AI Engine (OpenCV + NumPy + Pillow)**:
   ```bash
   cd ../ai-engine
   pip install -r requirements.txt
   ```
   *(If pip shows an externally-managed environment error, run `pip install -r requirements.txt --break-system-packages`.)*

4. **Optional YOLOv4 Model Weights** *(for object detection in `ai-engine`)*:
   Create `ai-engine/models/` and place `yolov4.weights`, `yolov4.cfg`, and `coco.names` inside it. Without these files, `EventDetector` automatically runs in OpenCV motion-analysis mode.

---

## 3. Step-by-Step: How All Technologies Connect Together

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  1. FRONTEND (React + Vite @ http://localhost:3000)                     │
│     • Upload.jsx / ClipEditor.jsx / Highlights.jsx / Analytics.jsx      │
│     • HTML5 <video> + <canvas> filmstrip extractor + Web Audio FX       │
│     • Browser IndexedDB + localStorage / sessionStorage                 │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Vite Proxy (/api -> http://localhost:5000)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  2. BACKEND API (Node.js + Express @ http://localhost:5000)             │
│     • server.js -> cors(), express.json(), multer.memoryStorage()       │
│     • /api/videos     (upload BLOB, list videos, HTTP 206 streaming)    │
│     • /api/highlights (CRUD + export for AI & manual highlights)        │
│     • /api/events     (sport event types & detections)                  │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ sqlite3 + WAL mode
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  3. DATABASE (SQLite @ backend/database/sports_highlights.db)           │
│     • videos table:     raw video BLOB + metadata + match_details_json  │
│     • highlights table: video_id FK, mode (ai/manual), events_json,     │
│                         match_details_json, edits_json, commentary      │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  4. PYTHON AI ENGINE (ai-engine/main.py — Standalone CLI)               │
│     • OpenCV (VideoProcessor) -> EventDetector (YOLOv4 / Motion)        │
│     • FFmpeg (ClipGenerator)  -> CommentaryGenerator -> results.json    │
└─────────────────────────────────────────────────────────────────────────┘
```

### Connection Step 1: Configure Environment (`backend/.env`)
1. Copy `backend/.env.example` to `backend/.env`:
   ```powershell
   cd backend
   Copy-Item .env.example .env
   ```
2. Key settings in `backend/.env`:
   - `PORT=5000` — Express API port.
   - `PYTHON_PATH=python` and `AI_ENGINE_PATH=../ai-engine/main.py` — points to the Python AI engine.

### Connection Step 2: Frontend ↔ Backend Proxy (`frontend/vite.config.js` ↔ `backend/server.js`)
- In `frontend/vite.config.js`:
  - Vite serves the React app on `port: 3000`.
  - Any frontend `fetch('/api/...')` or `<video src="/api/videos/:id/stream">` request is proxied to `http://localhost:5000`.
- In `backend/server.js`:
  - `cors()` allows cross-origin API requests, and routes are mounted on `/api/videos`, `/api/highlights`, `/api/events`, and `/api/health`.

### Connection Step 3: Backend ↔ SQLite Database (`backend/database/db.js`)
- When the backend starts, `backend/database/db.js` automatically:
  1. Opens/creates `backend/database/sports_highlights.db` with `PRAGMA journal_mode = WAL`.
  2. Creates the `videos` table (storing video files as SQLite BLOBs via `multer.memoryStorage()` — no disk uploads folder required) and the `highlights` table (linked via `video_id`).
  3. Runs safe `ALTER TABLE` checks (`dbReady`) so new columns (`mode`, `match_details_json`, `edits_json`, `video_url`, `voice_transcript`, `created_at`) exist without losing existing rows.
- `backend/routes/videos.js` streams video chunks directly from SQLite (`SELECT substr(video_data, ...)`) using HTTP `206 Partial Content` byte ranges so video scrubbing and timeline seeking work smoothly.

### Connection Step 4: Frontend Pages ↔ Backend API + Browser Storage
- **Upload & Highlight Generation (`Upload.jsx`)**:
  - Sends video + sport + optional `matchDetails` + `mode` (`ai` or `manual`) + `manualEvents` to `POST /api/videos/upload` (or `POST /api/highlights` when reusing an existing DB video).
  - Caches local file blobs in Browser IndexedDB (`frontend/src/utils/videoStorage.js`) for instant playback.
- **Video Editor (`ClipEditor.jsx`)**:
  - Loads the video stream (`/api/videos/:id/stream` or `blob:`), extracts real filmstrip frames using an offscreen `<video>` and `<canvas>`, and saves trim/split/manual highlights/match details/filters back to SQLite via `PUT /api/highlights/:id`.
- **Dashboard, Highlights & Analytics (`App.jsx`, `Dashboard.jsx`, `Highlights.jsx`, `Analytics.jsx`)**:
  - On startup/refresh, `App.jsx` fetches `/api/highlights` and `/api/videos` so all saved highlights and uploaded videos persist permanently across reloads.
  - Deleting a highlight removes it from `/api/highlights/:id` (and `/api/videos/:id` when no other highlight references that video) and updates `Dashboard` and `Analytics` immediately.

### Connection Step 5: Python AI Engine + FFmpeg (`ai-engine/main.py`)
Run the Python pipeline directly against any local match video:
```bash
cd ai-engine
python main.py --video "path/to/match.mp4" --sport cricket --output ./highlights
```
Pipeline order inside `main.py`:
1. `VideoProcessor` (OpenCV) reads FPS/resolution and samples frames.
2. `EventDetector` runs motion analysis and (if model files exist in `ai-engine/models/`) YOLOv4 detection.
3. `ClipGenerator` calls `ffmpeg` (if installed on PATH) to cut clips into `--output`.
4. `CommentaryGenerator` and `ThumbnailCreator` build commentary and thumbnails and save `results.json`.

---

## 4. How to Run & Verify Step by Step

1. **Terminal 1 — Start Backend (`http://localhost:5000`)**:
   ```bash
   cd backend
   npm run dev
   ```
   Verify API health in browser or terminal:
   ```bash
   curl http://localhost:5000/api/health
   ```
   Expected response includes `"status": "OK"` and `"storage": "SQLite Database (BLOB)"`.

2. **Terminal 2 — Start Frontend (`http://localhost:3000`)**:
   ```bash
   cd frontend
   npm run dev
   ```

3. **Open the App**:
   Navigate to **http://localhost:3000** in your browser.
   - Sign in on the Login screen.
   - Go to **Upload Match** → choose **AI Auto Highlights** or **Manual Highlighting** → optionally fill **Match Details** → upload a video.
   - View your saved highlight in **Highlights** and **Dashboard**, edit its timeline in **Video Editor**, and view live metrics in **Analytics**.

4. **Production Frontend Build (Optional)**:
   ```bash
   cd frontend
   npm run build
   ```

---

## 5. Troubleshooting

| Problem | Solution |
|---|---|
| `ECONNREFUSED` / `/api/...` fails | Make sure Terminal 1 (`cd backend && npm run dev`) is running on port `5000`. |
| Port `3000` already in use | Change `server.port` in `frontend/vite.config.js`. |
| Port `5000` already in use | Set `PORT=5001` in `backend/.env` and update the `/api` & `/uploads` proxy in `frontend/vite.config.js`. |
| `python` or `pip` not found | Reinstall Python 3.11+ with **Add Python to PATH** checked and restart your terminal. |
| `ffmpeg` not found in `ai-engine` | Ensure `C:\ffmpeg\bin` is in System `Path` and restart your terminal. |
