/**
 * Rooms Routes
 * Protected endpoints for room/tenant data management
 */

import { Router, Response } from 'express';
import pool from '../db.js';
import { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

/**
 * Color thresholds (in months) - matching Google Sheets logic
 */
const COLOR_THRESHOLDS = {
  SAFE: 3,      // Green: >3 months
  ATTENTION: 2, // Yellow: >2 and <=3 months
  WARNING: 1,   // Orange: >1 and <=2 months
  CRITICAL: 0   // Red: <=1 month
};

/**
 * Log audit entry for room operations
 * Non-blocking: errors in audit logging don't fail the main operation
 */
async function logAudit(
  actionType: 'CREATE' | 'UPDATE' | 'DELETE',
  roomId: number | null,
  userId: number,
  userEmail: string,
  previousState: any = null,
  newState: any = null
): Promise<void> {
  try {
    await pool.query(`
      INSERT INTO audit_logs (room_id, action_type, user_id, user_email, previous_state, new_state)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      roomId,
      actionType,
      userId,
      userEmail,
      previousState ? JSON.stringify(previousState) : null,
      newState ? JSON.stringify(newState) : null
    ]);
  } catch (error) {
    // Log error but don't throw - audit logging failure shouldn't break main operation
    console.error('Audit logging failed:', error);
  }
}

/**
 * Calculate days remaining and status
 */
function calculateStatus(endDate: Date | null): { daysRemaining: number | null; status: string; color: string } {
  if (!endDate) {
    return { daysRemaining: null, status: 'Invalid Date', color: '#808080' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);

  const diffTime = end.getTime() - today.getTime();
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const monthsRemaining = daysRemaining / 30;

  let status: string;
  let color: string;

  if (monthsRemaining > COLOR_THRESHOLDS.SAFE) {
    status = 'Safe';
    color = '#4CAF50'; // Green - >3 months
  } else if (monthsRemaining > COLOR_THRESHOLDS.ATTENTION) {
    status = 'Attention';
    color = '#FFC107'; // Yellow - >2 and <=3 months
  } else if (monthsRemaining > COLOR_THRESHOLDS.WARNING) {
    status = 'Warning';
    color = '#FF9800'; // Orange - >1 and <=2 months
  } else {
    status = 'Critical';
    color = '#F44336'; // Red - <=1 month
  }

  return { daysRemaining, status, color };
}

/**
 * GET /api/rooms
 * Get all rooms with calculated status
 */
router.get('/', async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT 
        id, room_no, tenant_name, start_date, end_date,
        total_due, total_paid, rent_balance,
        tel_number, ecg_meter_no, email,
        link_to_tenant_info, notes,
        created_at, updated_at
      FROM rooms
      ORDER BY 
        CASE 
          WHEN room_no ~ '^[0-9]+$' THEN CAST(room_no AS INTEGER)
          ELSE 999999
        END,
        room_no
    `);

    const rooms = result.rows.map(row => {
      const { daysRemaining, status, color } = calculateStatus(row.end_date);
      return {
        ...row,
        status,
        daysRemaining,
        _color: color
      };
    });

    res.json({
      success: true,
      rooms,
      count: rooms.length
    });
  } catch (error) {
    console.error('Get rooms error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch rooms' });
  }
});

/**
 * GET /api/rooms/stats
 * Get summary statistics
 */
router.get('/stats', async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT 
        end_date,
        total_due,
        total_paid,
        rent_balance
      FROM rooms
    `);

    let totalRooms = result.rows.length;
    let safe = 0;
    let attention = 0;
    let warning = 0;
    let critical = 0;
    let totalDue = 0;
    let totalPaid = 0;
    let totalBalance = 0;

    for (const row of result.rows) {
      const { daysRemaining } = calculateStatus(row.end_date);
      
      if (daysRemaining !== null) {
        const monthsRemaining = daysRemaining / 30;
        if (monthsRemaining > COLOR_THRESHOLDS.SAFE) {
          safe++;           // >3 months
        } else if (monthsRemaining > COLOR_THRESHOLDS.ATTENTION) {
          attention++;      // >2 and <=3 months
        } else if (monthsRemaining > COLOR_THRESHOLDS.WARNING) {
          warning++;        // >1 and <=2 months
        } else {
          critical++;       // <=1 month
        }
      }

      totalDue += parseFloat(row.total_due) || 0;
      totalPaid += parseFloat(row.total_paid) || 0;
      totalBalance += parseFloat(row.rent_balance) || 0;
    }

    res.json({
      success: true,
      stats: {
        totalRooms,
        safe,
        attention,
        warning,
        critical,
        totalDue: totalDue.toFixed(2),
        totalPaid: totalPaid.toFixed(2),
        totalBalance: totalBalance.toFixed(2)
      }
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch statistics' });
  }
});

/**
 * GET /api/rooms/:id
 * Get single room by ID
 */
router.get('/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      'SELECT * FROM rooms WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    const room = result.rows[0];
    const { daysRemaining, status, color } = calculateStatus(room.end_date);

    res.json({
      success: true,
      room: {
        ...room,
        status,
        daysRemaining,
        _color: color
      }
    });
  } catch (error) {
    console.error('Get room error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch room' });
  }
});

/**
 * POST /api/rooms
 * Create new room
 */
router.post('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      room_no, tenant_name, start_date, end_date,
      total_due, total_paid, rent_balance,
      tel_number, ecg_meter_no, email,
      link_to_tenant_info, notes
    } = req.body;

    if (!room_no) {
      res.status(400).json({ success: false, message: 'Room number is required' });
      return;
    }

    const result = await pool.query(`
      INSERT INTO rooms (
        room_no, tenant_name, start_date, end_date,
        total_due, total_paid, rent_balance,
        tel_number, ecg_meter_no, email,
        link_to_tenant_info, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [
      room_no, tenant_name, start_date, end_date,
      total_due || 0, total_paid || 0, rent_balance || 0,
      tel_number, ecg_meter_no, email,
      link_to_tenant_info, notes
    ]);

    const room = result.rows[0];
    const { daysRemaining, status, color } = calculateStatus(room.end_date);

    // Log audit entry (non-blocking)
    if (req.user) {
      // Store full room object (excluding computed fields which aren't in DB anyway)
      logAudit('CREATE', room.id, req.user.userId, req.user.email, null, room).catch(() => {
        // Already handled in logAudit, just prevent unhandled rejection
      });
    }

    res.status(201).json({
      success: true,
      message: 'Room created successfully',
      room: {
        ...room,
        status,
        daysRemaining,
        _color: color
      }
    });
  } catch (error) {
    console.error('Create room error:', error);
    res.status(500).json({ success: false, message: 'Failed to create room' });
  }
});

/**
 * PUT /api/rooms/:id
 * Update room
 */
router.put('/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      room_no, tenant_name, start_date, end_date,
      total_due, total_paid, rent_balance,
      tel_number, ecg_meter_no, email,
      link_to_tenant_info, notes
    } = req.body;

    // Fetch old state before update for audit logging
    const oldRoomResult = await pool.query(
      'SELECT * FROM rooms WHERE id = $1',
      [id]
    );

    if (oldRoomResult.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    const oldRoom = oldRoomResult.rows[0];

    const result = await pool.query(`
      UPDATE rooms SET
        room_no = COALESCE($1, room_no),
        tenant_name = COALESCE($2, tenant_name),
        start_date = COALESCE($3, start_date),
        end_date = COALESCE($4, end_date),
        total_due = COALESCE($5, total_due),
        total_paid = COALESCE($6, total_paid),
        rent_balance = COALESCE($7, rent_balance),
        tel_number = COALESCE($8, tel_number),
        ecg_meter_no = COALESCE($9, ecg_meter_no),
        email = COALESCE($10, email),
        link_to_tenant_info = COALESCE($11, link_to_tenant_info),
        notes = COALESCE($12, notes)
      WHERE id = $13
      RETURNING *
    `, [
      room_no, tenant_name, start_date, end_date,
      total_due, total_paid, rent_balance,
      tel_number, ecg_meter_no, email,
      link_to_tenant_info, notes, id
    ]);

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    const room = result.rows[0];
    const { daysRemaining, status, color } = calculateStatus(room.end_date);

    // Log audit entry (non-blocking)
    if (req.user) {
      logAudit('UPDATE', room.id, req.user.userId, req.user.email, oldRoom, room).catch(() => {
        // Already handled in logAudit, just prevent unhandled rejection
      });
    }

    res.json({
      success: true,
      message: 'Room updated successfully',
      room: {
        ...room,
        status,
        daysRemaining,
        _color: color
      }
    });
  } catch (error) {
    console.error('Update room error:', error);
    res.status(500).json({ success: false, message: 'Failed to update room' });
  }
});

/**
 * DELETE /api/rooms/:id
 * Delete room
 */
router.delete('/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Fetch old state before delete for audit logging
    const oldRoomResult = await pool.query(
      'SELECT * FROM rooms WHERE id = $1',
      [id]
    );

    if (oldRoomResult.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    const oldRoom = oldRoomResult.rows[0];

    const result = await pool.query(
      'DELETE FROM rooms WHERE id = $1 RETURNING id',
      [id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    // Log audit entry (non-blocking)
    if (req.user) {
      logAudit('DELETE', parseInt(id), req.user.userId, req.user.email, oldRoom, null).catch(() => {
        // Already handled in logAudit, just prevent unhandled rejection
      });
    }

    res.json({
      success: true,
      message: 'Room deleted successfully'
    });
  } catch (error) {
    console.error('Delete room error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete room' });
  }
});

export { router as roomsRouter };
