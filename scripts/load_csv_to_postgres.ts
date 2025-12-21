/**
 * CSV to PostgreSQL Loader Script
 * 
 * This script reads a CSV file exported from Google Sheets
 * and imports the data into a PostgreSQL database.
 * 
 * Usage:
 *   npm run load-csv -- path/to/export.csv
 *   or
 *   tsx scripts/load_csv_to_postgres.ts path/to/export.csv
 */

import { createReadStream, statSync } from 'fs';
import { parse } from 'csv-parse';
import pg from 'pg';
import { config } from 'dotenv';

// Load environment variables
config();

const { Pool } = pg;

// Column mapping from CSV headers to database columns
const COLUMN_MAP: Record<string, string> = {
  'Room No.': 'room_no',
  'Tenant Name': 'tenant_name',
  'Start/Renewal of Tenancy ': 'start_date', // Note: trailing space in original
  'Start/Renewal of Tenancy': 'start_date',
  'End of Tenancy Aggreement': 'end_date', // Note: original spelling
  'End of Tenancy Agreement': 'end_date',
  'Total Amount Due (GHC)': 'total_due',
  'Total Amount Paid (GHC)': 'total_paid',
  'Rent Balance (GHC)': 'rent_balance',
  'Tel Number': 'tel_number',
  'ECG Meter No.': 'ecg_meter_no',
  'E-Mail': 'email',
  'Link To Tenant Info': 'link_to_tenant_info',
  'Notes': 'notes',
  'Status': 'status',
  'Days Remaining': 'days_remaining'
};

interface RoomRecord {
  room_no: string;
  tenant_name: string | null;
  start_date: Date | null;
  end_date: Date | null;
  total_due: number;
  total_paid: number;
  rent_balance: number;
  tel_number: string | null;
  ecg_meter_no: string | null;
  email: string | null;
  link_to_tenant_info: string | null;
  notes: string | null;
  status: string | null;
  days_remaining: number | null;
}

/**
 * Parse date string to Date object
 */
function parseDate(value: string): Date | null {
  if (!value || value.trim() === '') return null;
  
  // Try different date formats
  const formats = [
    // ISO format: 2024-01-15
    /^(\d{4})-(\d{2})-(\d{2})$/,
    // US format: 01/15/2024 or 1/15/2024
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
    // UK format: 15/01/2024
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
  ];
  
  // Try ISO format first
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
  }
  
  // Try MM/DD/YYYY format
  const usMatch = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usMatch) {
    return new Date(parseInt(usMatch[3]), parseInt(usMatch[1]) - 1, parseInt(usMatch[2]));
  }
  
  // Try native Date parsing as fallback
  const date = new Date(value);
  if (!isNaN(date.getTime())) {
    return date;
  }
  
  console.warn(`Could not parse date: "${value}"`);
  return null;
}

/**
 * Parse numeric value
 */
function parseNumber(value: string): number {
  if (!value || value.trim() === '') return 0;
  const parsed = parseFloat(value.replace(/[,\s]/g, ''));
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Parse integer value
 */
function parseInt2(value: string): number | null {
  if (!value || value.trim() === '') return null;
  const parsed = parseInt(value.replace(/[,\s]/g, ''), 10);
  return isNaN(parsed) ? null : parsed;
}

/**
 * Transform CSV row to database record
 */
function transformRow(row: Record<string, string>, headers: string[]): RoomRecord | null {
  const record: Partial<RoomRecord> = {};
  
  for (const csvHeader of headers) {
    const dbColumn = COLUMN_MAP[csvHeader] || COLUMN_MAP[csvHeader.trim()];
    if (!dbColumn) continue;
    
    const value = row[csvHeader] || '';
    
    switch (dbColumn) {
      case 'room_no':
        record.room_no = value.trim();
        break;
      case 'tenant_name':
        record.tenant_name = value.trim() || null;
        break;
      case 'start_date':
        record.start_date = parseDate(value);
        break;
      case 'end_date':
        record.end_date = parseDate(value);
        break;
      case 'total_due':
        record.total_due = parseNumber(value);
        break;
      case 'total_paid':
        record.total_paid = parseNumber(value);
        break;
      case 'rent_balance':
        record.rent_balance = parseNumber(value);
        break;
      case 'tel_number':
        record.tel_number = value.trim() || null;
        break;
      case 'ecg_meter_no':
        record.ecg_meter_no = value.trim() || null;
        break;
      case 'email':
        record.email = value.trim() || null;
        break;
      case 'link_to_tenant_info':
        record.link_to_tenant_info = value.trim() || null;
        break;
      case 'notes':
        record.notes = value.trim() || null;
        break;
      case 'status':
        record.status = value.trim() || null;
        break;
      case 'days_remaining':
        record.days_remaining = parseInt2(value);
        break;
    }
  }
  
  // Skip rows without room number
  if (!record.room_no) {
    return null;
  }
  
  return record as RoomRecord;
}

/**
 * Load CSV file and return parsed records
 */
async function loadCSV(filePath: string): Promise<RoomRecord[]> {
  return new Promise((resolve, reject) => {
    const records: RoomRecord[] = [];
    let headers: string[] = [];
    
    createReadStream(filePath)
      .pipe(parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      }))
      .on('data', (row: Record<string, string>) => {
        if (headers.length === 0) {
          headers = Object.keys(row);
        }
        const record = transformRow(row, headers);
        if (record) {
          records.push(record);
        }
      })
      .on('error', reject)
      .on('end', () => resolve(records));
  });
}

/**
 * Insert records into PostgreSQL
 */
async function insertRecords(pool: pg.Pool, records: RoomRecord[], clearExisting: boolean): Promise<void> {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    if (clearExisting) {
      console.log('Clearing existing room records...');
      await client.query('DELETE FROM rooms');
    }
    
    const insertQuery = `
      INSERT INTO rooms (
        room_no, tenant_name, start_date, end_date,
        total_due, total_paid, rent_balance,
        tel_number, ecg_meter_no, email,
        link_to_tenant_info, notes, status, days_remaining
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    `;
    
    let inserted = 0;
    for (const record of records) {
      await client.query(insertQuery, [
        record.room_no,
        record.tenant_name,
        record.start_date,
        record.end_date,
        record.total_due,
        record.total_paid,
        record.rent_balance,
        record.tel_number,
        record.ecg_meter_no,
        record.email,
        record.link_to_tenant_info,
        record.notes,
        record.status,
        record.days_remaining
      ]);
      inserted++;
    }
    
    await client.query('COMMIT');
    console.log(`Successfully inserted ${inserted} records`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Main function
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.error('Usage: npm run load-csv -- <path-to-csv-file> [--clear]');
    console.error('');
    console.error('Options:');
    console.error('  --clear    Clear existing records before importing');
    console.error('');
    console.error('Environment variables (or use .env file):');
    console.error('  DATABASE_URL    PostgreSQL connection string');
    console.error('  or');
    console.error('  PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE');
    process.exit(1);
  }
  
  const csvPath = args[0];
  const clearExisting = args.includes('--clear');
  
  // Validate file path
  try {
    const stats = statSync(csvPath);
    if (stats.isDirectory()) {
      console.error(`Error: "${csvPath}" is a directory, not a file.`);
      console.error('Please provide the full path to a CSV file.');
      console.error('');
      console.error('Example:');
      console.error(`  npm run load-csv -- /Users/pilgrim_13_1/Downloads/kub_weija_export_2025-12-21_03-23.csv --clear`);
      process.exit(1);
    }
    if (!stats.isFile()) {
      console.error(`Error: "${csvPath}" is not a valid file.`);
      process.exit(1);
    }
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      console.error(`Error: File not found: "${csvPath}"`);
      console.error('Please check the file path and try again.');
    } else {
      console.error(`Error checking file: ${error.message}`);
    }
    process.exit(1);
  }
  
  // Create database pool
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    // Or use individual env vars: PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE
  });
  
  try {
    console.log(`Loading CSV from: ${csvPath}`);
    const records = await loadCSV(csvPath);
    console.log(`Parsed ${records.length} valid records from CSV`);
    
    if (records.length === 0) {
      console.warn('No valid records found in CSV file');
      return;
    }
    
    console.log('Connecting to PostgreSQL...');
    await insertRecords(pool, records, clearExisting);
    
    console.log('Import completed successfully!');
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
