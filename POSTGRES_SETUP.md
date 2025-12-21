# KUB Weija - PostgreSQL Backend Setup

This guide explains how to migrate from the Google Sheets-based system to a self-hosted PostgreSQL backend with email/password authentication.

## Overview

This alternative approach bypasses Google APIs entirely by:
1. Exporting data from Google Sheets as CSV (manual one-time or periodic export)
2. Importing the CSV into a PostgreSQL database
3. Serving the data through a Node.js/Express backend with JWT authentication
4. Providing a standalone frontend that works without Google dependencies

## Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+ (local or hosted)
- Access to Google Sheets (for initial CSV export)

## Installation

### Install PostgreSQL (macOS)

If PostgreSQL is not installed, use Homebrew:

```bash
# Install PostgreSQL
brew install postgresql@16

# Start PostgreSQL service
brew services start postgresql@16

# Add PostgreSQL binaries to PATH (add to ~/.zshrc)
echo 'export PATH="/usr/local/opt/postgresql@16/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc

# Verify installation
psql --version
```

**Note:** After installation, you may need to restart your terminal or run `source ~/.zshrc` for the PATH changes to take effect.

### Install PostgreSQL (Linux)

```bash
# Ubuntu/Debian
sudo apt-get update
sudo apt-get install postgresql postgresql-contrib

# Start PostgreSQL service
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

### Install PostgreSQL (Windows)

Download and install from [postgresql.org](https://www.postgresql.org/download/windows/), or use Chocolatey:

```bash
choco install postgresql
```

## Quick Start

### 1. Install Dependencies

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija
npm install
```

### 2. Set Up PostgreSQL Database

Create a new database and run the schema:

```bash
# Create database (if not exists)
createdb kub_weija

# Run schema setup
psql -d kub_weija -f scripts/schema.sql
```

### 3. Configure Environment

Create a `.env` file in the project root:

```env
# PostgreSQL Connection
DATABASE_URL=postgresql://username:password@localhost:5432/kub_weija

# JWT Secret (change this!)
JWT_SECRET=your-super-secret-key-minimum-32-characters

# Server port
PORT=3000

# CORS origin (optional, defaults to *)
CORS_ORIGIN=*

# Email Whitelist - Only these emails can register (comma-separated)
# Leave empty or remove to allow all registrations (not recommended for production)
ALLOWED_EMAILS=admin@example.com,manager@example.com,staff@example.com
```

### 4. Export Data from Google Sheets

In the Google Sheets document:

1. Open the Apps Script editor (Extensions → Apps Script)
2. Run the `showExportDialog()` function, or use the menu: **KUB Weija Tools → Export Data as CSV**
3. Download or copy the CSV content

Alternatively, export directly to Google Drive:
- Run `showDriveExportResult()` or use **KUB Weija Tools → Export CSV to Drive**
- Download the file from the provided link

### 5. Import CSV to PostgreSQL

```bash
npm run load-csv -- path/to/kub_weija_export.csv --clear
```

Options:
- `--clear`: Deletes existing room records before importing (use for full refresh)

### 6. Start the Server

Development mode (with auto-reload):
```bash
npm run dev
```

Production mode:
```bash
npm run build
npm start
```

### 7. Access the Application

Open http://localhost:3000 in your browser.

**First time setup:**
1. Click "Register" to create an admin account
2. Enter your email and a password (minimum 8 characters)
3. You'll be automatically logged in

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Google Sheets                           │
│                    (Data Source)                            │
└─────────────────┬───────────────────────────────────────────┘
                  │ Manual CSV Export
                  ▼
┌─────────────────────────────────────────────────────────────┐
│              CSV File (kub_weija_export.csv)                 │
└─────────────────┬───────────────────────────────────────────┘
                  │ npm run load-csv
                  ▼
┌─────────────────────────────────────────────────────────────┐
│                    PostgreSQL                                │
│              ┌──────────────────────┐                       │
│              │      users           │                       │
│              │ (email/password auth)│                       │
│              └──────────────────────┘                       │
│              ┌──────────────────────┐                       │
│              │      rooms           │                       │
│              │  (tenant/room data)  │                       │
│              └──────────────────────┘                       │
└─────────────────┬───────────────────────────────────────────┘
                  │ Express API
                  ▼
┌─────────────────────────────────────────────────────────────┐
│              Node.js/Express Server                          │
│         ┌───────────────────────────────┐                   │
│         │  /api/auth/login              │                   │
│         │  /api/auth/register           │                   │
│         │  /api/rooms (protected)       │                   │
│         │  /api/rooms/stats (protected) │                   │
│         └───────────────────────────────┘                   │
└─────────────────┬───────────────────────────────────────────┘
                  │ HTTP + JWT Auth
                  ▼
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (web/)                           │
│              Login → Dashboard → Table View                  │
└─────────────────────────────────────────────────────────────┘
```

## API Endpoints

### Authentication (Public)

| Method | Endpoint              | Description           |
|--------|----------------------|----------------------|
| POST   | `/api/auth/register` | Create new account   |
| POST   | `/api/auth/login`    | Login, get JWT token |

### Protected Routes (Require Bearer Token)

| Method | Endpoint           | Description              |
|--------|--------------------|--------------------------|
| GET    | `/api/auth/me`     | Get current user info    |
| POST   | `/api/auth/change-password` | Change password |
| GET    | `/api/rooms`       | List all rooms           |
| GET    | `/api/rooms/stats` | Get summary statistics   |
| GET    | `/api/rooms/:id`   | Get single room          |
| POST   | `/api/rooms`       | Create new room          |
| PUT    | `/api/rooms/:id`   | Update room              |
| DELETE | `/api/rooms/:id`   | Delete room              |

### Example API Usage

```bash
# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"yourpassword"}'

# Response: { "success": true, "token": "eyJ...", "user": {...} }

# Get rooms (with token)
curl http://localhost:3000/api/rooms \
  -H "Authorization: Bearer eyJ..."
```

## Updating Data

When you need to refresh data from Google Sheets:

1. Export CSV from Google Sheets (using the menu or running `exportCSVToDrive()`)
2. Download the CSV file
3. Run the import script:
   ```bash
   npm run load-csv -- path/to/new_export.csv --clear
   ```

## Deployment Options

### Option 1: Local Server
Run on your local machine or office server.

### Option 2: VPS/Cloud VM
Deploy to DigitalOcean, Linode, AWS EC2, etc.

### Option 3: Railway/Render
Deploy as a containerized app with managed PostgreSQL.

Example `Dockerfile`:
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

## Troubleshooting

### Database connection fails
- Verify PostgreSQL is running: `pg_isready`
- Check DATABASE_URL in `.env`
- Ensure the database exists: `psql -l`

### CSV import errors
- Verify CSV file format (should have headers on first row)
- Check for date format issues (expects YYYY-MM-DD or MM/DD/YYYY)
- Run with `DEBUG=1` for verbose output

### Authentication issues
- JWT_SECRET must be set and consistent
- Tokens expire after 24 hours by default
- Clear browser localStorage if token is corrupted

## Access Control (Email Whitelist)

To restrict who can create accounts, configure the `ALLOWED_EMAILS` environment variable:

```env
# Only these emails can register (comma-separated, case-insensitive)
ALLOWED_EMAILS=ntimeben@gmail.com,manager@company.com,staff@company.com
```

### How it works:
- Only emails in the list can register
- If someone not on the list tries to register, they'll see: "This email is not authorized to register"
- The check is case-insensitive (`Admin@Example.com` matches `admin@example.com`)

### Adding/Removing Users:
1. Edit your `.env` file
2. Add or remove emails from the `ALLOWED_EMAILS` list
3. Restart the server for changes to take effect

### Development Mode:
- If `ALLOWED_EMAILS` is empty or not set, anyone can register
- A warning will be logged: "WARNING: ALLOWED_EMAILS not configured"

### Example configurations:

```env
# Single user
ALLOWED_EMAILS=admin@company.com

# Multiple users
ALLOWED_EMAILS=admin@company.com,manager@company.com,accountant@company.com

# Disable whitelist (allow all - NOT recommended for production)
ALLOWED_EMAILS=
```

## Security Notes

1. **Change JWT_SECRET** - Use a strong, unique secret in production
2. **Use HTTPS** - Deploy behind a reverse proxy (nginx) with SSL
3. **Database credentials** - Use environment variables, never commit `.env`
4. **Regular backups** - Set up PostgreSQL backups for data safety
5. **Configure ALLOWED_EMAILS** - Restrict who can register in production
