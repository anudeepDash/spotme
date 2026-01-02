# SpotMe - Event Photo Sharing

## Deployment (Vercel)

This project is configured for deployment on Vercel. It uses Next.js for the frontend and Python Serverless Functions for the backend.

### Prerequisites

1.  **Vercel Account**: [Sign up here](https://vercel.com).
2.  **GitHub Repository**: Push this code to a GitHub repository.

### Steps to Deploy

1.  **Push to GitHub**:
    ```bash
    git init
    git add .
    git commit -m "Initial commit"
    git branch -M main
    git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
    git push -u origin main
    ```

2.  **Import to Vercel**:
    *   Go to Vercel Dashboard.
    *   Click "Add New..." -> "Project".
    *   Import your GitHub repository.

3.  **Configure Project**:
    *   **Framework Preset**: Next.js
    *   **Root Directory**: `./` (default)
    *   *   **Output Directory**: `frontend/.next`
    *   **Build Command**: `cd frontend && npm install && npm run build`
    *   **Install Command**: `cd frontend && npm install`
    
    *   **Environment Variables**:
        *   `ADMIN_PASSWORD` (e.g. `your_secure_password`).
        *   **S3 Storage (Required for Vercel)**:
            *   `S3_BUCKET_NAME`
            *   `AWS_ACCESS_KEY_ID`
            *   `AWS_SECRET_ACCESS_KEY`
            *   `AWS_REGION` (default `us-east-1`)
            *   **Free Option (Cloudflare R2 / Backblaze B2)**:
                *   Set `S3_ENDPOINT_URL` (e.g. `https://<account>.r2.cloudflarestorage.com`)
                *   Set `S3_PUBLIC_DOMAIN` (e.g. `https://pub-xxx.r2.dev`)

4.  **Database Note**:
    *   This project uses SQLite (`sql_app.db`).
    *   **WARNING**: On Vercel (Serverless), the filesystem is ephemeral. Your SQLite database will be **deleted/reset** on every redeploy or function cold start.
    *   **Solution**: For production, you MUST use an external database (PostgreSQL/MySQL) like Supabase, Neon, or PlanetScale.
    *   Currently, this deployment is **DEMO ONLY** (data will not persist).

## Local Development

1.  **Backend**:
    ```bash
    pip install -r requirements.txt
    python -m uvicorn app.main:app --reload --port 8001
    ```

2.  **Frontend**:
    ```bash
    cd frontend
    npm install
    npm run dev
    ```

## Project Structure
- `app/`: Python Backend (FastAPI)
    - `app/main.py`: Entry point (FastAPI app)
    - `api/index.py`: Vercel Serverless Entry point
- `frontend/`: Next.js Frontend
- `vercel.json`: Vercel configuration
