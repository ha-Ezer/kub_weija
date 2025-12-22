/**
 * KUB Weija Room Rental Management System
 * Express Server with Email/Password Authentication
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';
import { authRouter } from './routes/auth.js';
import { roomsRouter } from './routes/rooms.js';
import { auditRouter } from './routes/audit.js';
import { authenticateToken } from './middleware/auth.js';

// Load environment variables
config();

// Get directory name for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Determine static files path (production: dist/web, development: web)
const staticPath =
  process.env.NODE_ENV === 'production'
    ? path.join(__dirname, 'web') // In production, compiled to dist/server, web is at dist/web
    : path.join(__dirname, '..', 'web'); // In development, relative to server/

// Middleware
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  })
);
app.use(express.json());
app.use(express.static(staticPath));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth routes (public)
app.use('/api/auth', authRouter);

// Protected routes
app.use('/api/rooms', authenticateToken, roomsRouter);
app.use('/api/audit', authenticateToken, auditRouter);

// Error handling middleware
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
});

// Serve index.html for non-API routes (SPA support)
app.get('*', (req: Request, res: Response) => {
  // Only serve index.html for non-API routes
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(staticPath, 'index.html'));
  } else {
    res.status(404).json({ success: false, message: 'API endpoint not found' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`API available at http://localhost:${PORT}/api`);
  console.log(`Frontend available at http://localhost:${PORT}`);
});
