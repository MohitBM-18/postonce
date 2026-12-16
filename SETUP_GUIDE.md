# PostOnce — Simple Step-by-Step Setup & Phone Guide

This guide explains in plain English how to connect your accounts and post one video to **YouTube, Instagram, and Facebook** from your phone.

---

## Important Note About Instagram & Facebook

- In the Instagram phone app, there is a "Share to Facebook" switch, **but when an app posts to Instagram through Meta's API, it does NOT always auto-share to Facebook**.
- The good news: you only have to connect **Meta once** in PostOnce Settings, and that **single login** works for **both Instagram and Facebook**.
- If you only want Instagram, you can simply turn **Facebook OFF** before hitting Publish. If you leave both **ON**, PostOnce posts to both directly and gives you separate links and retry buttons for each.
- **One Meta rule**: Your Instagram account must be a **Business** or **Creator** account (free to switch in Instagram Settings) and linked to a **Facebook Page**.

---

## Step 1: Create Your `.env.local` File

1. Open the folder `D:\salvotore posting machine`.
2. Make a copy of `.env.example` and rename it to `.env.local`.
3. Follow Steps 2–5 below to fill in the values inside `.env.local`.

---

## Step 2: Set Your Login Email

In `.env.local`, put your Gmail address in both lines:
```env
OWNER_EMAIL=yourname@gmail.com
NEXT_PUBLIC_OWNER_EMAIL=yourname@gmail.com
```
Only this Gmail account will be allowed to log into your app.

---

## Step 3: Set Up Firebase (Stores Your Videos & Job Status)

1. Go to **console.firebase.google.com** and create a project (e.g. `postonce`).
2. **Turn on Google Login**:
   - Left menu → **Authentication** → **Sign-in method** → enable **Google**.
3. **Turn on Database (Firestore)**:
   - Left menu → **Firestore Database** → **Create database**.
   - Go to the **Rules** tab and paste the contents of `firestore.rules` from this project, then click **Publish**.
   - Go to the **Data** tab → **Start collection**:
     - Collection ID: `config`
     - Document ID: `owner`
     - Field name: `email` | Type: `string` | Value: `yourname@gmail.com` (same email as Step 2).
4. **Turn on Storage (for video uploads)**:
   - Left menu → **Storage** → **Get started**.
   - Go to the **Rules** tab and paste the contents of `storage.rules` from this project, then click **Publish**.
5. **Get Web Keys**:
   - Click the ⚙️ gear icon (top left) → **Project settings** → scroll down to **Your apps** → click Web (`</>`) → register app.
   - Copy the values into `.env.local`:
     - `NEXT_PUBLIC_FIREBASE_API_KEY`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
     - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
     - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
     - `NEXT_PUBLIC_FIREBASE_APP_ID`
6. **Get Admin Key (for the server/worker)**:
   - Still in **Project settings** → **Service accounts** tab → click **Generate new private key** → download the JSON file.
   - Open the JSON file in Notepad and copy into `.env.local`:
     - `FIREBASE_PROJECT_ID` ← `"project_id"`
     - `FIREBASE_CLIENT_EMAIL` ← `"client_email"`
     - `FIREBASE_PRIVATE_KEY` ← `"private_key"` (keep it in quotes `"..."` with `\n` inside)
     - `FIREBASE_STORAGE_BUCKET` ← same as `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`

---

## Step 4: Generate 2 Secret Passwords

Open PowerShell in `D:\salvotore posting machine` and run this command twice to get 2 random codes:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Put the 1st code in `TOKEN_ENCRYPTION_KEY=` and the 2nd code in `WORKER_SHARED_SECRET=`.

---

## Step 5: Get YouTube & Meta (IG + FB) Keys

### A. YouTube Keys (Google Cloud Console)
1. Go to **console.cloud.google.com** and pick the same Firebase project.
2. Search **YouTube Data API v3** → click **Enable**.
3. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill app name `PostOnce`, and add your Gmail under **Test users**.
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URI: `http://localhost:3000/api/oauth/youtube/callback` *(and add your live `https://.../api/oauth/youtube/callback` when deployed)*
5. Copy the **Client ID** and **Client Secret** into `.env.local`:
   - `GOOGLE_OAUTH_CLIENT_ID`
   - `GOOGLE_OAUTH_CLIENT_SECRET`
   - `GOOGLE_OAUTH_REDIRECT_URI`

### B. Instagram & Facebook Keys (Meta for Developers)
1. Make sure your Instagram is a **Business or Creator** account and connected to a **Facebook Page**.
2. Go to **developers.facebook.com** → **My Apps → Create App** → choose **Business**.
3. Add **Facebook Login** and **Instagram** to the app.
4. In **Facebook Login → Settings**, add this Redirect URI:
   - `http://localhost:3000/api/oauth/meta/callback` *(and add your live `https://.../api/oauth/meta/callback` when deployed)*
5. Go to **App Settings → Basic** and copy into `.env.local`:
   - `META_APP_ID`
   - `META_APP_SECRET`
   - `META_REDIRECT_URI`

---

## Step 6: Start the App & Link Your Accounts

1. Open **Terminal 1** in `D:\salvotore posting machine`:
   ```powershell
   npm run dev
   ```
2. Open **Terminal 2** in `D:\salvotore posting machine`:
   ```powershell
   npm run worker:dev
   ```
3. Open `http://localhost:3000` in your browser and **Sign in with Google**.
4. Tap **Settings** at the bottom:
   - Tap **Connect YouTube** → allow permissions.
   - Tap **Connect Meta** → log in, pick your Facebook Page & Instagram account → allow permissions.
   - Both should now say **Connected**!

---

## Step 7: Use It on Your Phone

> **Tip:** To use it from your phone anywhere (on mobile data), host the Next.js app (e.g. Vercel) and the worker (`worker/index.ts` on Cloud Run/Render/Railway), and update `NEXT_PUBLIC_APP_URL` and `WORKER_URL` in your environment variables to those live `https://` URLs.

1. Open your app URL on your phone:
   - **Android (Chrome):** Menu (`⋮`) → **Add to Home screen** / **Install app**.
   - **iPhone (Safari):** Share (`↑`) → **Add to Home Screen**.
2. Open **PostOnce** from your home screen.
3. Pick a video → type your caption (and YouTube title/privacy) → choose which platforms you want (**YouTube**, **Instagram**, **Facebook**) → tap **Publish**.
4. You'll see live progress for each platform. If any platform fails, tap **Retry** on that platform without re-uploading the video.
