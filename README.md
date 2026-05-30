# NEXAVOO AI

Premium cinematic AI assistant — Firebase Auth + Firestore + OpenRouter (GPT-4o mini).

---

## Quick Start (3 steps)

### 1. Install dependencies
```bash
npm install
```

### 2. Add your API key
```bash
cp .env.example .env
```
Edit `.env` — your key is already filled in from the provided credentials.

### 3. Run
```bash
npm start
```
Open → **http://localhost:3003**

---

## Firebase Setup (one-time)

In the [Firebase Console](https://console.firebase.google.com/) → project `nexavo-ai-11f32`:

### Authentication
1. Go to **Authentication → Sign-in method**
2. Enable **Email/Password**
3. Enable **Google**

### Firestore Database
1. Go to **Firestore Database → Create database**
2. Choose **Production mode**
3. Go to **Rules** tab and paste:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```
4. Click **Publish**

---

## Fix Port Already In Use

```bash
# Kill whatever is on port 3003
lsof -ti:3003 | xargs kill -9

# Then restart
npm start
```

---

## Project Structure

```
nexavoo/
├── server.js          ← Express backend (OpenRouter API)
├── package.json
├── .env               ← OPENROUTER_API_KEY (never commit this)
├── .env.example       ← Template
├── vercel.json        ← Vercel deployment config
└── public/
    ├── login.html     ← Firebase Auth (email + Google)
    ├── index.html     ← Main chat UI
    ├── style.css      ← Cinematic design system
    ├── script.js      ← Frontend logic
    └── logo.png
```

---

## Deployment

### Vercel (recommended)
```bash
npm i -g vercel
vercel
# Add environment variable: OPENROUTER_API_KEY
```

### Render / Railway
- Set **Start Command**: `npm start`
- Set **Environment Variable**: `OPENROUTER_API_KEY=your-key`
- Render/Railway auto-detects Node.js

### Environment Variables (all platforms)
| Variable | Value |
|----------|-------|
| `OPENROUTER_API_KEY` | Your OpenRouter key |
| `PORT` | `3003` (or auto-assigned by platform) |

---

## Features
- Firebase Auth: Email/Password + Google sign-in + Forgot password
- Firestore: Chat history per user, synced across devices
- File attachment: txt, code, csv, json, md, pdf, images (up to 1.5 MB)
- Markdown rendering with syntax-highlighted code blocks
- Voice input (Web Speech API)
- Sidebar chat history with delete
- `Cmd/Ctrl+K` = new chat, `Escape` = close sidebar
- Cinematic particle + grain effects
- Fully responsive
