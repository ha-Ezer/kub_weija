# Railway Deployment Guide

Deploy KUB Weija to Railway for free with HTTPS and PostgreSQL.

## Prerequisites

- GitHub account (to push your code)
- Railway account (free): https://railway.app

---

## Step 1: Prepare Your Code

### 1.1 Create a `Procfile` (tells Railway how to start your app)

Create a file called `Procfile` (no extension) in your project root:

```
web: npm run start
```

### 1.2 Update `package.json` scripts

Make sure your `package.json` has these scripts:

```json
{
  "scripts": {
    "build": "tsc",
    "start": "node dist/server/index.js",
    "dev": "tsx watch server/index.ts"
  }
}
```

### 1.3 Add Node.js version (optional but recommended)

Add to `package.json`:

```json
{
  "engines": {
    "node": ">=18.0.0"
  }
}
```

### 1.4 Push to GitHub

```bash
git add .
git commit -m "Prepare for Railway deployment"
git push origin main
```

---

## Step 2: Create Railway Account

1. Go to https://railway.app
2. Click **"Start a New Project"**
3. Sign up with GitHub (recommended for easy repo connection)

---

## Step 3: Create New Project

1. Click **"New Project"**
2. Select **"Deploy from GitHub repo"**
3. Find and select your `kub_weija` repository
4. Click **"Deploy Now"**

Railway will start building your app (it will fail initially - that's okay, we need to add the database first).

---

## Step 4: Add PostgreSQL Database

1. In your Railway project, click **"+ New"**
2. Select **"Database"** → **"Add PostgreSQL"**
3. Wait for the database to provision (takes ~30 seconds)

---

## Step 5: Configure Environment Variables

1. Click on your **web service** (not the database)
2. Go to the **"Variables"** tab
3. Click **"+ New Variable"** and add these:

| Variable | Value |
|----------|-------|
| `DATABASE_URL` | Click "Add Reference" → Select your PostgreSQL → `DATABASE_URL` |
| `JWT_SECRET` | Generate a random string (32+ characters). Use: https://generate-secret.vercel.app/32 |
| `ALLOWED_EMAILS` | `your-email@gmail.com,other-user@gmail.com` |
| `PORT` | `3000` |
| `NODE_ENV` | `production` |

### For DATABASE_URL:
- Click **"Add Reference"**
- Select your PostgreSQL service
- Choose `DATABASE_URL`
- This automatically links the database connection string

---

## Step 6: Set Up the Database Schema

### Option A: Using Railway's Query Interface

1. Click on your **PostgreSQL** service
2. Go to the **"Data"** tab
3. Click **"Query"**
4. Copy and paste the contents of `scripts/schema.sql`
5. Click **"Run"**

### Option B: Using psql locally

1. In Railway, click PostgreSQL → **"Connect"** → **"Public Network"**
2. Copy the connection string
3. Run locally:

```bash
psql "YOUR_CONNECTION_STRING" -f scripts/schema.sql
```

---

## Step 7: Deploy

1. Railway should auto-deploy when you push to GitHub
2. If not, click **"Deploy"** → **"Trigger Deploy"**
3. Watch the build logs for any errors

---

## Step 8: Get Your Live URL

1. Click on your web service
2. Go to **"Settings"** tab
3. Under **"Networking"** → **"Public Networking"**
4. Click **"Generate Domain"**
5. You'll get a URL like: `https://kub-weija-production.up.railway.app`

---

## Step 9: Import Your Data

### Export from Google Sheets:
1. Open your Google Sheet
2. Run `exportCSVForScriptEditor()` in Apps Script
3. Download the CSV from Google Drive

### Import to Railway PostgreSQL:

**Option A: Using the loader script locally**

```bash
# Get connection string from Railway (PostgreSQL → Connect → Public Network)
export DATABASE_URL="postgresql://..."

# Run the import
npm run load-csv -- path/to/export.csv --clear
```

**Option B: Manual SQL import**

1. Convert CSV to SQL INSERT statements
2. Run in Railway's Query interface

---

## Step 10: Test Your Deployment

1. Visit your Railway URL
2. Register with an email from your `ALLOWED_EMAILS` list
3. Log in and verify data loads correctly

---

## Updating Your App

After making changes locally:

```bash
git add .
git commit -m "Your changes"
git push origin main
```

Railway auto-deploys on every push to `main`.

---

## Monitoring & Logs

- **Logs**: Click your service → "Deployments" → Click a deployment → "View Logs"
- **Metrics**: Click your service → "Metrics" tab
- **Database**: Click PostgreSQL → "Data" tab to browse tables

---

## Cost Management

Railway gives $5 free credit/month. To stay within limits:

- Your app sleeps when inactive (uses $0)
- Small PostgreSQL usage is minimal
- Typical small app uses $2-4/month

Check usage: Click your project → "Usage" tab

---

## Troubleshooting

### Build fails
- Check logs for errors
- Ensure `package.json` has correct scripts
- Verify TypeScript compiles: `npm run build` locally

### Database connection fails
- Verify `DATABASE_URL` variable is set correctly
- Check if PostgreSQL service is running
- Try the "Public Network" connection string

### App crashes on start
- Check logs for error messages
- Verify all environment variables are set
- Ensure schema was run on the database

### Registration fails
- Check `ALLOWED_EMAILS` is set correctly
- Emails are case-insensitive
- Separate multiple emails with commas (no spaces)

---

## Security Checklist

- [x] HTTPS enabled (automatic on Railway)
- [ ] Strong `JWT_SECRET` (32+ random characters)
- [ ] `ALLOWED_EMAILS` configured (not empty)
- [ ] `NODE_ENV=production` set
- [ ] Database credentials not in code (use `DATABASE_URL` reference)

---

## Quick Reference

| Task | Command/Action |
|------|---------------|
| View logs | Railway Dashboard → Service → Deployments → View Logs |
| Restart app | Railway Dashboard → Service → "Restart" |
| Update env vars | Railway Dashboard → Service → Variables |
| Connect to DB | Railway Dashboard → PostgreSQL → Connect |
| Check usage | Railway Dashboard → Usage tab |

---

## Your Deployment Checklist

- [ ] Code pushed to GitHub
- [ ] Railway project created
- [ ] PostgreSQL database added
- [ ] Environment variables configured
- [ ] Database schema created
- [ ] Domain generated
- [ ] Test registration/login
- [ ] Import data from Google Sheets
- [ ] Verify everything works!
