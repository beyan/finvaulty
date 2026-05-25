# FinVaulty — Deployment Guide

**Stack:** FastAPI + SQLite → Fly.io · React/Vite → Cloudflare Pages  
**Cost:** Free (Fly.io free tier + Cloudflare Pages free tier)  
**Time:** ~20 minutes first time, one command after that.

---

## Prerequisites

Install these CLIs once:

```bash
# Fly.io CLI
curl -L https://fly.io/install.sh | sh

# Cloudflare Pages — use Wrangler or just the dashboard (no CLI needed)
```

Create free accounts at:
- https://fly.io (no credit card needed for free tier)
- https://pages.cloudflare.com

---

## Part 1 — Backend on Fly.io

### Step 1: Authenticate

```bash
fly auth login
```

### Step 2: Create the app (first time only)

```bash
# Pick a unique name — this becomes your URL: https://<name>.fly.dev
fly apps create finvaulty-api
```

### Step 3: Create the persistent volume (first time only)

This is where SQLite lives. 1GB is plenty (SQLite stays tiny for personal use).

```bash
fly volumes create finvaulty_data \
    --app finvaulty-api \
    --region sin \
    --size 1
```

> **Region:** `sin` = Singapore (closest Fly.io region to India).  
> Other nearby options: `bom` is not available; `sin` is the best choice.

### Step 4: Set secrets (first time only)

```bash
# Generate a strong JWT secret key
fly secrets set SECRET_KEY="$(openssl rand -hex 32)" --app finvaulty-api

# Set your Cloudflare Pages URL (fill in after Step 5 below)
# You can come back and update this once you know your Pages URL
fly secrets set CORS_ORIGINS="https://finvaulty.pages.dev" --app finvaulty-api

# Optional: Zerodha Kite credentials
# fly secrets set KITE_API_KEY="your_key" --app finvaulty-api
# fly secrets set KITE_API_SECRET="your_secret" --app finvaulty-api
```

### Step 5: Deploy

Run from the **repo root** (where `fly.toml` lives):

```bash
fly deploy --dockerfile backend/Dockerfile
```

Fly builds the Docker image, pushes it, and starts the container.  
First deploy takes ~3 minutes. After that it's ~60 seconds.

### Step 6: Verify

```bash
# Check app is running
fly status --app finvaulty-api

# Tail live logs
fly logs --app finvaulty-api

# Test the health endpoint
curl https://finvaulty-api.fly.dev/health
# Expected: {"status":"ok","app":"FinVaulty Backend"}
```

Your backend is now live at: `https://finvaulty-api.fly.dev`

---

## Part 2 — Frontend on Cloudflare Pages

### Option A: Dashboard (recommended, no CLI needed)

1. Push your code to GitHub (if not already there)
2. Go to https://pages.cloudflare.com → **Create a project** → **Connect to Git**
3. Select your FinVaulty repo
4. Set build settings:

| Setting | Value |
|---------|-------|
| Framework preset | `Vite` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `frontend` |

5. Add environment variable:

| Variable | Value |
|----------|-------|
| `VITE_API_BASE_URL` | `https://finvaulty-api.fly.dev/api/v1` |

6. Click **Save and Deploy**

Cloudflare builds and deploys in ~1 minute.  
Your app is live at: `https://finvaulty.pages.dev` (or a custom domain)

### Option B: Manual build + drag-and-drop

```bash
cd frontend
VITE_API_BASE_URL=https://finvaulty-api.fly.dev/api/v1 npm run build
```

Then drag the `frontend/dist/` folder onto https://pages.cloudflare.com/direct-upload

---

## Step 3 — Wire CORS (after you have the Pages URL)

Once you know your Cloudflare Pages URL, update the CORS secret:

```bash
fly secrets set CORS_ORIGINS="https://finvaulty.pages.dev" --app finvaulty-api
```

If you add a custom domain later:

```bash
fly secrets set CORS_ORIGINS="https://finvaulty.pages.dev,https://app.yourdomain.com" \
    --app finvaulty-api
```

The app restarts automatically and picks up the new origins.

---

## Ongoing deployments

**Backend** (after any backend code change):
```bash
fly deploy --dockerfile backend/Dockerfile
```

**Frontend** (auto-deploys on every `git push` if connected to GitHub via the dashboard)

---

## Cost breakdown

| Component | Plan | Cost |
|-----------|------|------|
| Fly.io backend (256MB VM) | Free tier | $0/month |
| Fly.io persistent volume (1GB) | Free tier | $0/month |
| Cloudflare Pages frontend | Free tier | $0/month |
| **Total** | | **$0/month** |

### If you hit free tier limits

| Upgrade | Cost |
|---------|------|
| Fly.io 512MB VM (avoids OOM with pandas) | ~$1.94/month |
| Fly.io `min_machines_running = 1` (no cold start) | ~$1.94/month |
| Cloudflare Pages custom domain | Free |
| Extra Fly.io volume storage (beyond 1GB) | $0.15/GB/month |

For a personal finance app used by 1–5 people, the free tier is more than enough.

---

## Migrating existing data

If you have data in your local `finvaulty.db` that you want in production:

```bash
# Copy your local DB to the Fly.io volume via SFTP
fly ssh sftp shell --app finvaulty-api
# Inside the SFTP shell:
put backend/finvaulty.db /data/finvaulty.db
exit

# Restart the app to pick up the new DB
fly apps restart finvaulty-api
```

---

## Useful Fly.io commands

```bash
fly status --app finvaulty-api          # machine status
fly logs --app finvaulty-api            # live logs
fly ssh console --app finvaulty-api     # SSH into the container
fly secrets list --app finvaulty-api    # list secret names (not values)
fly volumes list --app finvaulty-api    # check volume health
fly scale memory 512 --app finvaulty-api  # upgrade RAM if needed
```
