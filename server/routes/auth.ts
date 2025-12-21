/**
 * Authentication Routes
 * Handles user registration, login, and password management
 */

import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import pool from '../db.js';
import { generateToken, authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
const SALT_ROUNDS = 12;

// Log allowed emails on startup for debugging
console.log('=== AUTH CONFIG ===');
console.log('ALLOWED_EMAILS env var:', process.env.ALLOWED_EMAILS || '(not set)');
console.log('==================');

/**
 * Get list of allowed emails from environment variable
 * Format: ALLOWED_EMAILS=email1@example.com,email2@example.com
 */
function getAllowedEmails(): string[] {
  let allowedEmails = process.env.ALLOWED_EMAILS || '';
  
  // Clean up any leading/trailing whitespace, tabs, or accidental = signs
  allowedEmails = allowedEmails.trim().replace(/^[\s\t=]+/, '').replace(/[\s\t=]+$/, '');
  
  if (!allowedEmails) {
    return []; // Empty means no whitelist (allow all - for development)
  }
  
  return allowedEmails
    .split(',')
    .map(email => email.trim().replace(/^=+/, '').toLowerCase()) // Also strip = from individual emails
    .filter(email => email.length > 0 && email.includes('@'));
}

/**
 * Check if email is allowed to register
 */
function isEmailAllowed(email: string): boolean {
  const allowedEmails = getAllowedEmails();
  
  // Log for debugging
  console.log('ALLOWED_EMAILS env:', process.env.ALLOWED_EMAILS);
  console.log('Parsed allowed emails:', allowedEmails);
  console.log('Checking email:', email.toLowerCase());
  
  // If no whitelist is configured, allow all (development mode)
  if (allowedEmails.length === 0) {
    console.warn('WARNING: ALLOWED_EMAILS not configured. All registrations allowed.');
    return true;
  }
  
  const isAllowed = allowedEmails.includes(email.toLowerCase());
  console.log('Is allowed:', isAllowed);
  return isAllowed;
}

/**
 * POST /api/auth/register
 * Register a new user (admin only in production)
 */
router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required' });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
      return;
    }

    // Check if email is in the whitelist
    if (!isEmailAllowed(email)) {
      res.status(403).json({ 
        success: false, 
        message: 'This email is not authorized to register. Please contact the administrator.' 
      });
      return;
    }

    // Check if user already exists
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (existingUser.rows.length > 0) {
      res.status(409).json({ success: false, message: 'Email already registered' });
      return;
    }

    // Hash password and create user
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, is_admin) VALUES ($1, $2, $3) RETURNING id, email, is_admin',
      [email.toLowerCase(), passwordHash, true] // First user is admin by default
    );

    const user = result.rows[0];
    const token = generateToken({
      userId: user.id,
      email: user.email,
      isAdmin: user.is_admin
    });

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        email: user.email,
        isAdmin: user.is_admin
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user and return JWT token
 */
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required' });
      return;
    }

    // Find user by email
    const result = await pool.query(
      'SELECT id, email, password_hash, is_admin FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
      return;
    }

    const user = result.rows[0];

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
      return;
    }

    // Generate token
    const token = generateToken({
      userId: user.id,
      email: user.email,
      isAdmin: user.is_admin
    });

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        isAdmin: user.is_admin
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Login failed' });
  }
});

/**
 * POST /api/auth/change-password
 * Change password for authenticated user
 */
router.post('/change-password', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user?.userId;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ success: false, message: 'Current and new password are required' });
      return;
    }

    if (newPassword.length < 8) {
      res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
      return;
    }

    // Get current password hash
    const result = await pool.query(
      'SELECT password_hash FROM users WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    // Verify current password
    const validPassword = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!validPassword) {
      res.status(401).json({ success: false, message: 'Current password is incorrect' });
      return;
    }

    // Update password
    const newHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await pool.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [newHash, userId]
    );

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Failed to change password' });
  }
});

/**
 * GET /api/auth/me
 * Get current user info
 */
router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.userId;

    const result = await pool.query(
      'SELECT id, email, is_admin, created_at FROM users WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const user = result.rows[0];
    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        isAdmin: user.is_admin,
        createdAt: user.created_at
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ success: false, message: 'Failed to get user info' });
  }
});

/**
 * GET /api/auth/allowed-emails
 * Get list of allowed emails (admin only)
 */
router.get('/allowed-emails', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user?.isAdmin) {
      res.status(403).json({ success: false, message: 'Admin access required' });
      return;
    }

    const allowedEmails = getAllowedEmails();
    
    res.json({
      success: true,
      allowedEmails,
      whitelistEnabled: allowedEmails.length > 0
    });
  } catch (error) {
    console.error('Get allowed emails error:', error);
    res.status(500).json({ success: false, message: 'Failed to get allowed emails' });
  }
});

export { router as authRouter };
