-- KUB Weija Room Rental Management System
-- PostgreSQL Schema

-- Create database (run this separately if needed)
-- CREATE DATABASE kub_weija;

-- Users table for authentication
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Rooms/Tenants table
CREATE TABLE IF NOT EXISTS rooms (
    id SERIAL PRIMARY KEY,
    room_no VARCHAR(50) NOT NULL,
    tenant_name VARCHAR(255),
    start_date DATE,
    end_date DATE,
    total_due DECIMAL(12, 2) DEFAULT 0,
    total_paid DECIMAL(12, 2) DEFAULT 0,
    rent_balance DECIMAL(12, 2) DEFAULT 0,
    tel_number VARCHAR(50),
    ecg_meter_no VARCHAR(100),
    email VARCHAR(255),
    link_to_tenant_info TEXT,
    notes TEXT,
    status VARCHAR(50),
    days_remaining INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for common queries
CREATE INDEX IF NOT EXISTS idx_rooms_room_no ON rooms(room_no);
CREATE INDEX IF NOT EXISTS idx_rooms_tenant_name ON rooms(tenant_name);
CREATE INDEX IF NOT EXISTS idx_rooms_end_date ON rooms(end_date);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);

-- Sessions table for JWT refresh tokens (optional)
CREATE TABLE IF NOT EXISTS sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update updated_at
DROP TRIGGER IF EXISTS update_rooms_updated_at ON rooms;
CREATE TRIGGER update_rooms_updated_at
    BEFORE UPDATE ON rooms
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    room_id INTEGER,  -- NULL for deleted rooms (room no longer exists)
    action_type VARCHAR(20) NOT NULL CHECK (action_type IN ('CREATE', 'UPDATE', 'DELETE')),
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    user_email VARCHAR(255) NOT NULL,  -- Denormalized for historical record
    previous_state JSONB,              -- null for CREATE
    new_state JSONB,                   -- null for DELETE
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_room_id ON audit_logs(room_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_type ON audit_logs(action_type);

-- Index for common query pattern (room history)
CREATE INDEX IF NOT EXISTS idx_audit_logs_room_created ON audit_logs(room_id, created_at DESC);

-- Comment on tables
COMMENT ON TABLE users IS 'Admin users with email/password authentication';
COMMENT ON TABLE rooms IS 'Room rental records imported from Google Sheets';
COMMENT ON TABLE sessions IS 'User session tokens for authentication';
COMMENT ON TABLE audit_logs IS 'Audit trail for all room operations (create, update, delete)';
