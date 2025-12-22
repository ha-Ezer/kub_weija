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
  SAFE: 3, // Green: >3 months
  ATTENTION: 2, // Yellow: >2 and <=3 months
  WARNING: 1, // Orange: >1 and <=2 months
  CRITICAL: 0, // Red: <=1 month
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
    await pool.query(
      `
      INSERT INTO audit_logs (room_id, action_type, user_id, user_email, previous_state, new_state)
      VALUES ($1, $2, $3, $4, $5, $6)
    `,
      [
        roomId,
        actionType,
        userId,
        userEmail,
        previousState ? JSON.stringify(previousState) : null,
        newState ? JSON.stringify(newState) : null,
      ]
    );
  } catch (error) {
    // Log error but don't throw - audit logging failure shouldn't break main operation
    console.error('Audit logging failed:', error);
  }
}

/**
 * Calculate days remaining and status
 */
function calculateStatus(endDate: Date | null): {
  daysRemaining: number | null;
  status: string;
  color: string;
} {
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
 * Get rooms with optional pagination and search
 * Query params: page, limit, search, status
 * If no pagination params provided, returns all rooms (backward compatible)
 */
router.get('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    // Parse pagination params (optional - if not provided, return all)
    const pageParam = req.query.page as string | undefined;
    const limitParam = req.query.limit as string | undefined;
    const searchParam = req.query.search as string | undefined;
    const statusParam = req.query.status as string | undefined;

    const isPaginated = pageParam !== undefined || limitParam !== undefined;
    const page = Math.max(1, parseInt(pageParam || '1'));
    const limit = Math.min(100, Math.max(1, parseInt(limitParam || '50')));
    const offset = (page - 1) * limit;

    // Build WHERE clause for search
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (searchParam && searchParam.trim()) {
      const searchTerm = `%${searchParam.trim().toLowerCase()}%`;
      conditions.push(`(
        LOWER(room_no) LIKE $${paramIndex} OR 
        LOWER(tenant_name) LIKE $${paramIndex} OR 
        LOWER(tel_number) LIKE $${paramIndex} OR
        LOWER(email) LIKE $${paramIndex}
      )`);
      params.push(searchTerm);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count for pagination
    const countResult = await pool.query(
      `
      SELECT COUNT(*) as total FROM rooms ${whereClause}
    `,
      params
    );
    const total = parseInt(countResult.rows[0].total);

    // Build main query
    let query = `
      SELECT 
        id, room_no, tenant_name, start_date, end_date,
        total_due, total_paid, rent_balance,
        tel_number, ecg_meter_no, email,
        link_to_tenant_info, notes,
        created_at, updated_at
      FROM rooms
      ${whereClause}
      ORDER BY 
        CASE 
          WHEN room_no ~ '^[0-9]+$' THEN CAST(room_no AS INTEGER)
          ELSE 999999
        END,
        room_no
    `;

    // Add pagination only if requested
    if (isPaginated) {
      query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(limit, offset);
    }

    const result = await pool.query(query, params);

    const rooms = result.rows.map((row) => {
      const { daysRemaining, status, color } = calculateStatus(row.end_date);
      return {
        ...row,
        status,
        daysRemaining,
        _color: color,
      };
    });

    // Filter by status on the server side if requested
    let filteredRooms = rooms;
    if (statusParam && statusParam !== 'all') {
      if (statusParam === 'balance') {
        filteredRooms = rooms.filter((room) => parseFloat(room.rent_balance) > 0);
      } else {
        filteredRooms = rooms.filter(
          (room) => room.status.toLowerCase() === statusParam.toLowerCase()
        );
      }
    }

    // Return response with pagination info
    const response: any = {
      success: true,
      rooms: filteredRooms,
      count: filteredRooms.length,
    };

    if (isPaginated) {
      response.pagination = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    }

    res.json(response);
  } catch (error) {
    console.error('Get rooms error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch rooms' });
  }
});

/**
 * GET /api/rooms/export
 * Export all rooms as CSV
 */
router.get('/export', async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT 
        room_no, tenant_name, start_date, end_date,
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

    // Add calculated fields
    const rooms = result.rows.map((row) => {
      const { daysRemaining, status } = calculateStatus(row.end_date);
      return {
        ...row,
        status,
        days_remaining: daysRemaining,
      };
    });

    // CSV Headers
    const headers = [
      'Room No',
      'Tenant Name',
      'Start Date',
      'End Date',
      'Days Remaining',
      'Status',
      'Total Due',
      'Total Paid',
      'Rent Balance',
      'Phone Number',
      'ECG Meter No',
      'Email',
      'Link to Tenant Info',
      'Notes',
      'Created At',
      'Updated At',
    ];

    // Helper to escape CSV values
    const escapeCSV = (value: any): string => {
      if (value === null || value === undefined) {
        return '';
      }
      const str = String(value);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    // Format date for CSV
    const formatDate = (dateStr: string | null): string => {
      if (!dateStr) {
        return '';
      }
      const date = new Date(dateStr);
      return date.toISOString().split('T')[0];
    };

    // Build CSV content
    const csvRows = [headers.join(',')];

    for (const room of rooms) {
      const row = [
        escapeCSV(room.room_no),
        escapeCSV(room.tenant_name),
        escapeCSV(formatDate(room.start_date)),
        escapeCSV(formatDate(room.end_date)),
        escapeCSV(room.days_remaining),
        escapeCSV(room.status),
        escapeCSV(room.total_due),
        escapeCSV(room.total_paid),
        escapeCSV(room.rent_balance),
        escapeCSV(room.tel_number),
        escapeCSV(room.ecg_meter_no),
        escapeCSV(room.email),
        escapeCSV(room.link_to_tenant_info),
        escapeCSV(room.notes),
        escapeCSV(formatDate(room.created_at)),
        escapeCSV(formatDate(room.updated_at)),
      ];
      csvRows.push(row.join(','));
    }

    const csv = csvRows.join('\n');
    const filename = `kub_weija_rooms_${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    console.error('Export rooms error:', error);
    res.status(500).json({ success: false, message: 'Failed to export rooms' });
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

    const totalRooms = result.rows.length;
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
          safe++; // >3 months
        } else if (monthsRemaining > COLOR_THRESHOLDS.ATTENTION) {
          attention++; // >2 and <=3 months
        } else if (monthsRemaining > COLOR_THRESHOLDS.WARNING) {
          warning++; // >1 and <=2 months
        } else {
          critical++; // <=1 month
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
        totalBalance: totalBalance.toFixed(2),
      },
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

    const result = await pool.query('SELECT * FROM rooms WHERE id = $1', [id]);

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
        _color: color,
      },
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
      room_no,
      tenant_name,
      start_date,
      end_date,
      total_due,
      total_paid,
      rent_balance,
      tel_number,
      ecg_meter_no,
      email,
      link_to_tenant_info,
      notes,
    } = req.body;

    if (!room_no) {
      res.status(400).json({ success: false, message: 'Room number is required' });
      return;
    }

    const result = await pool.query(
      `
      INSERT INTO rooms (
        room_no, tenant_name, start_date, end_date,
        total_due, total_paid, rent_balance,
        tel_number, ecg_meter_no, email,
        link_to_tenant_info, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `,
      [
        room_no,
        tenant_name,
        start_date,
        end_date,
        total_due || 0,
        total_paid || 0,
        rent_balance || 0,
        tel_number,
        ecg_meter_no,
        email,
        link_to_tenant_info,
        notes,
      ]
    );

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
        _color: color,
      },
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
      room_no,
      tenant_name,
      start_date,
      end_date,
      total_due,
      total_paid,
      rent_balance,
      tel_number,
      ecg_meter_no,
      email,
      link_to_tenant_info,
      notes,
    } = req.body;

    // Fetch old state before update for audit logging
    const oldRoomResult = await pool.query('SELECT * FROM rooms WHERE id = $1', [id]);

    if (oldRoomResult.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    const oldRoom = oldRoomResult.rows[0];

    const result = await pool.query(
      `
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
    `,
      [
        room_no,
        tenant_name,
        start_date,
        end_date,
        total_due,
        total_paid,
        rent_balance,
        tel_number,
        ecg_meter_no,
        email,
        link_to_tenant_info,
        notes,
        id,
      ]
    );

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
        _color: color,
      },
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
    const oldRoomResult = await pool.query('SELECT * FROM rooms WHERE id = $1', [id]);

    if (oldRoomResult.rows.length === 0) {
      res.status(404).json({ success: false, message: 'Room not found' });
      return;
    }

    const oldRoom = oldRoomResult.rows[0];

    const result = await pool.query('DELETE FROM rooms WHERE id = $1 RETURNING id', [id]);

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
      message: 'Room deleted successfully',
    });
  } catch (error) {
    console.error('Delete room error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete room' });
  }
});

export { router as roomsRouter };
