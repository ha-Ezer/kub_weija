/**
 * Audit Routes
 * Protected endpoints for viewing audit logs
 */

import { Router, Response } from 'express';
import pool from '../db.js';
import { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

/**
 * GET /api/audit
 * Get paginated audit logs (newest first)
 * Query params: page, limit, action_type, user_id, room_id
 */
router.get('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    // Parse and validate pagination params
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
    const offset = (page - 1) * limit;

    // Parse optional filters
    const actionType = req.query.action_type as string | undefined;
    const userId = req.query.user_id ? parseInt(req.query.user_id as string) : undefined;
    const roomId = req.query.room_id ? parseInt(req.query.room_id as string) : undefined;

    // Validate action_type if provided
    if (actionType && !['CREATE', 'UPDATE', 'DELETE'].includes(actionType)) {
      res.status(400).json({
        success: false,
        message: 'Invalid action_type. Must be CREATE, UPDATE, or DELETE',
      });
      return;
    }

    // Build WHERE clause
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (actionType) {
      conditions.push(`action_type = $${paramIndex++}`);
      params.push(actionType);
    }

    if (userId !== undefined) {
      conditions.push(`user_id = $${paramIndex++}`);
      params.push(userId);
    }

    if (roomId !== undefined) {
      conditions.push(`audit_logs.room_id = $${paramIndex++}`);
      params.push(roomId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await pool.query(
      `
      SELECT COUNT(*) as total
      FROM audit_logs
      ${whereClause}
    `,
      params
    );

    const total = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(total / limit);

    // Get paginated logs with room_no from LEFT JOIN
    const logsResult = await pool.query(
      `
      SELECT 
        audit_logs.id,
        audit_logs.room_id,
        rooms.room_no,
        audit_logs.action_type,
        audit_logs.user_id,
        audit_logs.user_email,
        audit_logs.previous_state,
        audit_logs.new_state,
        audit_logs.created_at
      FROM audit_logs
      LEFT JOIN rooms ON audit_logs.room_id = rooms.id
      ${whereClause}
      ORDER BY audit_logs.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      logs: logsResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch audit logs' });
  }
});

/**
 * GET /api/audit/:roomId
 * Get audit logs for a specific room
 * Query params: page, limit
 */
router.get('/:roomId', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { roomId } = req.params;
    const roomIdNum = parseInt(roomId);

    if (isNaN(roomIdNum)) {
      res.status(400).json({ success: false, message: 'Invalid room ID' });
      return;
    }

    // Parse and validate pagination params
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
    const offset = (page - 1) * limit;

    // Get total count for this room
    const countResult = await pool.query(
      `
      SELECT COUNT(*) as total
      FROM audit_logs
      WHERE room_id = $1
    `,
      [roomIdNum]
    );

    const total = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(total / limit);

    // Get paginated logs with room_no from LEFT JOIN
    const logsResult = await pool.query(
      `
      SELECT 
        audit_logs.id,
        audit_logs.room_id,
        rooms.room_no,
        audit_logs.action_type,
        audit_logs.user_id,
        audit_logs.user_email,
        audit_logs.previous_state,
        audit_logs.new_state,
        audit_logs.created_at
      FROM audit_logs
      LEFT JOIN rooms ON audit_logs.room_id = rooms.id
      WHERE audit_logs.room_id = $1
      ORDER BY audit_logs.created_at DESC
      LIMIT $2 OFFSET $3
    `,
      [roomIdNum, limit, offset]
    );

    res.json({
      success: true,
      logs: logsResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Get room audit logs error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch room audit logs' });
  }
});

export { router as auditRouter };
