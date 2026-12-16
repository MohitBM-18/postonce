# PostOnce (`salvotore-posting-machine`)

A personal, mobile-first PWA to upload a video once and publish it to **YouTube**, **Instagram**, and **Facebook** with live per-platform progress and single-platform retry.

## Features
- **One-Tap Multi-Platform Publishing:** Upload one video + caption and publish to YouTube, Instagram Reels, and Facebook Page simultaneously.
- **Smart YouTube Title Cropping:** Automatically trims long captions to ≤ 100 characters at word boundaries while preserving complete `#hashtags`, while keeping the full caption in the description.
- **Live Status & Retry:** Real-time Firestore progress tracking per platform (`/jobs/[id]`), activity logs, history (`/history`), and completion inbox (`/inbox`).
- **Owner-Only Access:** Google Sign-In restricted to `OWNER_EMAIL`, with AES-256-GCM encrypted OAuth tokens stored server-side.
- **Local Disk Storage:** Videos are saved temporarily on the server (`.uploads/`) and auto-cleaned after `STORAGE_CLEANUP_DELAY_HOURS`.

## Tech Stack
- **Frontend & API:** Next.js 15, React 19, Tailwind CSS v4, Zod
- **Auth & Realtime DB:** Firebase Auth & Cloud Firestore (`firebase`, `firebase-admin`)
- **Publishing Worker:** Node.js (`tsx`) worker calling YouTube Data API v3 & Meta Graph API v26.0
- **Testing:** Vitest

## Quick Start
1. Copy `.env.example` to `.env.local` and fill in your Firebase, Google OAuth, and Meta App credentials (see `SETUP_GUIDE.md` for step-by-step instructions).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the web app and worker in two terminals:
   ```bash
   npm run dev
   npm run worker:dev
   ```
4. Open `http://localhost:3000`, sign in with your owner Google account, and connect **YouTube** and **Meta** in **Settings**.

## Scripts
- `npm run dev` — Start Next.js development server
- `npm run worker:dev` — Start publishing worker in watch mode
- `npm run typecheck` — Run TypeScript type check
- `npm test` — Run Vitest unit tests
- `npm run lint` — Run ESLint
