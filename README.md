# WriterAI Studio

WriterAI Studio is a three-service AI creative writing platform featuring a marketing landing page, JWT + bcrypt authentication, a personal dashboard, a ChatGPT-style category workspace, and a three-panel **Continuous Novel Project Space**.

## Architecture

- **`frontend/`**: Vite + React + TypeScript + Tailwind CSS + Framer Motion + Tiptap (`http://localhost:5173`)
- **`backend/`**: Node.js + Express + TypeScript + Zod env validation + bcrypt + JWT + Supabase (`http://localhost:5000`)
- **`adk-service/`**: Python FastAPI + Google ADK multi-agent orchestration service (`http://localhost:8000`)

---

## 1. Required Software

- **Node.js** v20+ (with `npm`)
- **Python** 3.11+ (with `pip` and `venv`)
- **Git**
- A **Supabase** project
- A **Google AI Studio** Gemini API key

---

## 2. Frontend Installation

```bash
cd frontend
npm install
```

---

## 3. Backend Installation (Node.js)

```bash
cd backend
npm install
```

---

## 4. Python ADK Service Installation

### Windows (PowerShell)
```powershell
cd adk-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### macOS / Linux
```bash
cd adk-service
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

---

## 5. Environment Variable Configuration

Each service keeps its own `.env` file (gitignored) and `.env.example` template (tracked).

### `frontend/.env`
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```
> **Security rule:** Never place `GOOGLE_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, or `ADK_SERVICE_TOKEN` in `frontend/.env`.

### `backend/.env`
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
JWT_SECRET=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ADK_SERVICE_URL=http://localhost:8000
ADK_SERVICE_TOKEN=
```
> `backend` validates all variables at startup using **Zod** and exits immediately with clear error messages if any required variable is missing—without logging secret values.

### `adk-service/.env`
Copy `adk-service/.env.example` to `adk-service/.env` and fill in your credentials:
```env
PORT=8000
GOOGLE_API_KEY=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ADK_SERVICE_TOKEN=
GOOGLE_GENAI_USE_VERTEXAI=FALSE
GEMINI_MODEL=gemini-3.5-flash-lite
```
> `ADK_SERVICE_TOKEN` must match between `backend/.env` and `adk-service/.env`. Internal ADK endpoints reject requests without a matching `X-ADK-Service-Token` header.

---

## 6. Supabase Setup

1. Create a new project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in your Supabase dashboard.
3. Paste and run the contents of [`supabase/schema.sql`](supabase/schema.sql). This creates all 7 tables (`users`, `password_resets`, `projects`, `chapters`, `chapter_versions`, `writing_history`, `agent_activity`) and enables **Row-Level Security (RLS)** with per-user policies.
4. Copy your **Project URL** (`SUPABASE_URL`) and **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`) from **Project Settings → API** into `backend/.env` and `adk-service/.env`. Never expose the service-role key to the frontend.

---

## 7. Gemini API Configuration

1. Generate an API key in [Google AI Studio](https://aistudio.google.com/).
2. Set `GOOGLE_API_KEY` in `adk-service/.env`.
3. Keep `GOOGLE_GENAI_USE_VERTEXAI=FALSE` to authenticate directly via Google AI Studio through Google ADK.

---

## 8. Local Development Commands

Run all three services in separate terminals:

**Terminal 1 — Python ADK Service (port 8000):**
```powershell
adk-service\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir adk-service --reload --port 8000
```

**Terminal 2 — Node.js Backend (port 5000):**
```powershell
cd backend
npm run dev
```

**Terminal 3 — Frontend (port 5173):**
```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173`.

### Running Automated Tests
```powershell
# Node.js backend Zod & security tests
cd backend; npm test

# Python ADK service startup validation & service-auth tests
adk-service\.venv\Scripts\python.exe -m pytest adk-service\tests\test_adk_service.py -v
```

---

## 9. GitHub Upload Instructions

Before pushing to GitHub, verify no `.env` files or secrets are tracked:

```bash
git init
git status
git check-ignore -v frontend/.env backend/.env adk-service/.env
```

Confirm `.env` files do **not** appear in `git status` while `.env.example` files **do** appear. Then commit and push:

```bash
git add .
git commit -m "Initial WriterAI Studio setup with secure env config"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

> **Important:** Adding `.gitignore` does **not** remove secrets that were already committed in an earlier Git commit. If a real key was ever committed, you must **immediately rotate/revoke the key** and purge it from Git history (e.g., with `git filter-repo` or BFG Repo-Cleaner).

---

## 10. Deployment Environment Variables (Vercel & Render)

### Frontend on Vercel
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_API_BASE_URL` = `https://<your-backend-service>.onrender.com/api`

### Node.js Backend on Render (Web Service)
- **Root Directory:** `backend`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Environment Variables:**
  - `PORT` = `5000` (or Render-assigned port)
  - `NODE_ENV` = `production`
  - `FRONTEND_URL` = `https://<your-vercel-domain>.vercel.app`
  - `JWT_SECRET` = `<strong-random-secret>`
  - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
  - `SUPABASE_SERVICE_ROLE_KEY` = `<supabase-service-role-key>`
  - `ADK_SERVICE_URL` = `https://<your-adk-service>.onrender.com`
  - `ADK_SERVICE_TOKEN` = `<shared-random-service-token>`

### Python ADK Service on Render (Web Service)
- **Root Directory:** `adk-service`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Environment Variables:**
  - `GOOGLE_API_KEY` = `<google-ai-studio-api-key>`
  - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
  - `SUPABASE_SERVICE_ROLE_KEY` = `<supabase-service-role-key>`
  - `ADK_SERVICE_TOKEN` = `<same-shared-random-service-token>`
  - `GOOGLE_GENAI_USE_VERTEXAI` = `FALSE`
  - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
