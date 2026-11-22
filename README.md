# OmniScrape Studio 🚀
> **Production-Ready Web & Media Scraper with Autonomous 24/7 Scheduling.**
> Architected into 2 completely independent folders for separate server deployment.

```
scraper-software/
├── backend/          # Dedicated Python FastAPI Backend Server + Scheduler Daemon
└── frontend/         # Dedicated React 19 + TypeScript + Vite SPA Frontend
```

---

## 🏗 Deploying on Separate Servers

### Server 1: Backend Deployment (FastAPI + Scheduler + Headless Playwright)
The backend manages data scraping, deduplication, Gemini Vision AI labeling, persistent SQLite storage, and the 24/7 background cron scheduler.

1. **Option A: Docker Deployment (Recommended)**
   ```bash
   cd backend
   docker compose up -d --build
   ```
   * Exposes port `8000`.
   * Persistent data mounted to `./data` (`scraper.db`) and `./scraped_data` (images & downloads).
   * Automatically launches the APScheduler daemon to run recurring jobs 24/7.

2. **Option B: Standalone Python Service (VPS / Linux Server)**
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   playwright install chromium
   
   # Run with Uvicorn or Systemd
   uvicorn backend.main:app --host 0.0.0.0 --port 8000
   ```

* **Backend Environment Variables (`backend/.env`):**
  * `CORS_ORIGINS`: Set to your frontend server URL (e.g. `https://my-frontend.com`) or `*`.
  * `GEMINI_API_KEY`: Google Gemini API key for OCR and bounding boxes.
  * `SCRAPER_MAX_CONCURRENT_SESSIONS`: Concurrency limit (default `4`).
  * `SCHEDULER_ENABLED`: Enables the 24/7 background scheduler (`true`).

---

### Server 2: Frontend Deployment (React 19 + Vite + Tailwind CSS)
The frontend communicates with your backend over HTTP/REST and loads images directly from your backend server.

1. **Option A: Docker / Nginx Container**
   ```bash
   cd frontend
   # Specify your backend server's public IP or domain
   docker compose build --build-arg VITE_API_URL=http://YOUR_BACKEND_IP:8000
   docker compose up -d
   ```
   * Runs an ultra-lightweight Nginx container on port `80` with SPA routing and client-side caching.

2. **Option B: Vercel / Netlify / Cloudflare Pages / Static Hosting**
   * Root Directory: `frontend`
   * Build Command: `npm run build`
   * Output Directory: `dist`
   * Environment Variable: `VITE_API_URL=https://api.yourscraperserver.com`

---

## 💻 Local Development (Both on one machine)
1. **Start Backend:**
   ```bash
   cd backend
   source .venv/bin/activate
   uvicorn backend.main:app --reload --port 8000
   ```

2. **Start Frontend:**
   ```bash
   cd frontend
   npm run dev
   ```
   * Open `http://localhost:5173`.
   * Local Vite dev server automatically proxies `/api` and `/static` to `http://127.0.0.1:8000`.
   * Backend Swagger docs at `http://localhost:8000/docs`.

---

## 🧪 Verification & Tests
* Run backend tests:
  ```bash
  PYTHONPATH=. backend/.venv/bin/pytest backend/tests/test_backend.py
  ```
* Build frontend:
  ```bash
  cd frontend && npm run build
  ```
