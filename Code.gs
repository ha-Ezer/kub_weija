/**
 * KUB Weija Room Rental Management System
 * Google Apps Script Backend
 * 
 * Features:
 * - Multi-admin authentication
 * - CRUD operations
 * - Automatic color coding
 * - Email notifications
 * - Daily triggers
 */

// ============================================================================
// CONFIGURATION
// ============================================================================

const CONFIG = {
  // Admin email addresses (must match Google account emails)
  ADMIN_EMAILS: [
    'ntimeben@gmail.com',
    // Add more admin emails here
  ],
  
  // Google Sheet ID (extract from sheet URL)
  SHEET_ID: '1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA',
  
  // Sheet name
  SHEET_NAME: 'KUB Weija',
  
  // Column names (must match exactly - including spaces and spelling)
  COLUMNS: {
    ROOM_NO: 'Room No.',
    TENANT_NAME: 'Tenant Name',
    START_DATE: 'Start/Renewal of Tenancy ', // Note: has trailing space in sheet
    END_DATE: 'End of Tenancy Aggreement', // Note: spelling is "Aggreement" not "Aggrement"
    TOTAL_DUE: 'Total Amount Due (GHC)',
    TOTAL_PAID: 'Total Amount Paid (GHC)',
    RENT_BALANCE: 'Rent Balance (GHC)',
    TEL_NUMBER: 'Tel Number',
    ECG_METER: 'ECG Meter No.',
    EMAIL: 'E-Mail',
    LINK: 'Link To Tenant Info',
    NOTES: 'Notes',
    STATUS: 'Status', // Auto-generated
    DAYS_REMAINING: 'Days Remaining' // Auto-generated
  },
  
  // Notification settings
  NOTIFICATION_DAY: 1, // Day of month to send notifications (1-28)
  
  // Color coding thresholds (in months)
  // Each status applies when months remaining is > threshold and <= previous threshold
  COLOR_THRESHOLDS: {
    SAFE: 3,      // Green: >3 months
    ATTENTION: 2, // Yellow: >2 and <=3 months
    WARNING: 1,   // Orange: >1 and <=2 months
    CRITICAL: 0   // Red: <=1 month
  }
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Get the active spreadsheet
 */
function getSpreadsheet() {
  try {
    const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
    if (!ss) {
      throw new Error('Unable to open spreadsheet. Check SHEET_ID in CONFIG.');
    }
    return ss;
  } catch (error) {
    Logger.log('Error opening spreadsheet: ' + error.toString());
    throw new Error('Unable to access spreadsheet. Please check: 1) Sheet ID is correct, 2) Script has permission to access the sheet, 3) Sheet exists and is accessible. Error: ' + error.toString());
  }
}

/**
 * Get the data sheet
 */
function getDataSheet() {
  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) {
      throw new Error('Sheet "' + CONFIG.SHEET_NAME + '" not found. Available sheets: ' + ss.getSheets().map(s => s.getName()).join(', '));
    }
    return sheet;
  } catch (error) {
    Logger.log('Error getting data sheet: ' + error.toString());
    throw new Error('Unable to access sheet "' + CONFIG.SHEET_NAME + '". Please check: 1) Sheet name matches exactly (case-sensitive), 2) Sheet exists in the spreadsheet. Error: ' + error.toString());
  }
}

/**
 * Get header row and find column indices
 */
function getColumnIndices() {
  try {
    const sheet = getDataSheet();
    const lastCol = sheet.getLastColumn();
    
    if (lastCol < 1) {
      return {};
    }
    
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    
    const indices = {};
    if (headers && headers.length > 0) {
      headers.forEach((header, index) => {
        Object.keys(CONFIG.COLUMNS).forEach(key => {
          if (CONFIG.COLUMNS[key] === header) {
            indices[key] = index + 1; // 1-indexed
          }
        });
      });
    }
    
    return indices;
  } catch (error) {
    Logger.log('Error getting column indices: ' + error.toString());
    return {};
  }
}

/**
 * Hash password using SHA-256
 */
function hashPassword(password) {
  const rawHash = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    password,
    Utilities.Charset.UTF_8
  );
  return rawHash.map(byte => ('0' + (byte & 0xFF).toString(16)).slice(-2)).join('');
}

/**
 * Generate a simple session token
 */
function generateSessionToken() {
  return Utilities.getUuid() + Date.now().toString();
}

/**
 * Get all data from sheet
 */
function getAllData() {
  try {
    const sheet = getDataSheet();
    
    // Handle empty sheets
    let lastRow = 0;
    let lastCol = 0;
    
    try {
      lastRow = sheet.getLastRow();
      lastCol = sheet.getLastColumn();
    } catch (dimError) {
      Logger.log('Error getting sheet dimensions: ' + dimError.toString());
      // Return empty data if we can't get dimensions
      return { headers: [], rows: [] };
    }
    
    // Return empty data if sheet has no rows or columns
    if (lastRow <= 0 || lastCol <= 0) {
      Logger.log('Sheet is empty - returning empty data');
      return { headers: [], rows: [] };
    }
    
    // If only header row exists, return headers with no data rows
    if (lastRow <= 1) {
      try {
        const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        return { headers: headers || [], rows: [] };
      } catch (headerError) {
        Logger.log('Error reading headers: ' + headerError.toString());
        return { headers: [], rows: [] };
      }
    }
    
    // Get all data including headers
    let values;
    try {
      const range = sheet.getRange(1, 1, lastRow, lastCol);
      values = range.getValues();
    } catch (rangeError) {
      Logger.log('Error getting range: ' + rangeError.toString());
      throw new Error('Error reading data range from sheet: ' + rangeError.toString());
    }
    
    if (!values || values.length === 0) {
      return { headers: [], rows: [] };
    }
    
    const headers = values[0] || [];
    const rows = values.slice(1).map((row, index) => {
      const obj = {};
      if (headers && headers.length > 0) {
        headers.forEach((header, colIndex) => {
          obj[header] = row[colIndex];
        });
      }
      obj['_rowIndex'] = index + 2; // +2 because of header and 1-indexing
      return obj;
    });
    
    return { headers, rows };
  } catch (error) {
    Logger.log('Error getting all data: ' + error.toString());
    Logger.log('Stack: ' + (error.stack || 'No stack'));
    throw new Error('Error reading data from sheet: ' + error.toString());
  }
}

/**
 * Calculate days remaining until end date
 */
function calculateDaysRemaining(endDate) {
  if (!endDate || !(endDate instanceof Date)) {
    return null;
  }
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);
  
  const diffTime = end - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return diffDays;
}

/**
 * Get status color based on days remaining
 */
function getStatusColor(daysRemaining) {
  if (daysRemaining === null) return '#808080'; // Gray for invalid dates
  
  const monthsRemaining = daysRemaining / 30;
  
  if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.SAFE) {
    return '#4CAF50'; // Green - Safe
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.ATTENTION) {
    return '#FFC107'; // Yellow - Attention
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.WARNING) {
    return '#FF9800'; // Orange - Warning
  } else {
    return '#F44336'; // Red - Critical
  }
}

/**
 * Get status text based on days remaining
 */
function getStatusText(daysRemaining) {
  if (daysRemaining === null) return 'Invalid Date';
  
  const monthsRemaining = daysRemaining / 30;
  
  if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.SAFE) {
    return 'Safe';        // >3 months
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.ATTENTION) {
    return 'Attention';   // >2 and <=3 months
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.WARNING) {
    return 'Warning';     // >1 and <=2 months
  } else {
    return 'Critical';    // <=1 month
  }
}

/**
 * Update color coding for all rows
 */
function updateColorCoding() {
  const sheet = getDataSheet();
  const indices = getColumnIndices();
  const lastRow = sheet.getLastRow();
  
  if (lastRow <= 1) return;
  
  const endDateCol = indices.END_DATE;
  if (!endDateCol) return;
  
  // Update status and days remaining columns
  const statusCol = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    .indexOf(CONFIG.COLUMNS.STATUS) + 1;
  const daysCol = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    .indexOf(CONFIG.COLUMNS.DAYS_REMAINING) + 1;
  
  for (let row = 2; row <= lastRow; row++) {
    const endDate = sheet.getRange(row, endDateCol).getValue();
    const daysRemaining = calculateDaysRemaining(endDate);
    const status = getStatusText(daysRemaining);
    const color = getStatusColor(daysRemaining);
    
    // Update status
    if (statusCol > 0) {
      sheet.getRange(row, statusCol).setValue(status);
      sheet.getRange(row, statusCol).setBackground(color);
    }
    
    // Update days remaining
    if (daysCol > 0) {
      sheet.getRange(row, daysCol).setValue(daysRemaining !== null ? daysRemaining : '');
    }
    
    // Color code the entire row
    const rowRange = sheet.getRange(row, 1, 1, sheet.getLastColumn());
    rowRange.setBackground(color);
    rowRange.setFontColor('#FFFFFF');
  }
}

// ============================================================================
// AUTHENTICATION
// ============================================================================

/**
 * PropertiesService for storing passwords
 */
function getUserProperty(email) {
  return PropertiesService.getUserProperties().getProperty('admin_' + email);
}

function setUserProperty(email, value) {
  PropertiesService.getUserProperties().setProperty('admin_' + email, value);
}

/**
 * Check if email is admin
 */
function isAdmin(email) {
  return CONFIG.ADMIN_EMAILS.includes(email);
}

/**
 * Verify password
 */
function verifyPassword(email, password) {
  const storedHash = getUserProperty(email);
  if (!storedHash) {
    return false;
  }
  return storedHash === hashPassword(password);
}

/**
 * Set password (for first-time setup)
 */
function setPassword(email, password) {
  if (!isAdmin(email)) {
    return { success: false, message: 'Email is not an admin' };
  }
  
  setUserProperty(email, hashPassword(password));
  return { success: true, message: 'Password set successfully' };
}

/**
 * Authenticate user
 */
function authenticate(email, password) {
  if (!isAdmin(email)) {
    return { success: false, message: 'Unauthorized email' };
  }
  
  if (!verifyPassword(email, password)) {
    return { success: false, message: 'Invalid password' };
  }
  
  const sessionToken = generateSessionToken();
  setUserProperty('session_' + email, sessionToken);
  
  return {
    success: true,
    sessionToken: sessionToken,
    email: email
  };
}

/**
 * Verify session
 */
function verifySession(email, sessionToken) {
  const storedToken = getUserProperty('session_' + email);
  if (!storedToken || storedToken !== sessionToken) {
    return false;
  }
  return isAdmin(email);
}

// ============================================================================
// WEB APP ENDPOINTS
// ============================================================================

/**
 * Serve the login page
 */
function doGet(e) {
  const action = e.parameter.action;
  
  if (action === 'login') {
    return HtmlService.createTemplateFromFile('Login').evaluate()
      .setTitle('KUB Weija - Login')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } else if (action === 'dashboard') {
    return HtmlService.createTemplateFromFile('Dashboard').evaluate()
      .setTitle('KUB Weija - Dashboard')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } else {
    // Default to login
    return HtmlService.createTemplateFromFile('Login').evaluate()
      .setTitle('KUB Weija - Login')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
}

/**
 * Handle OPTIONS requests (CORS preflight)
 * Note: Google Apps Script may not always route OPTIONS to this function
 * CORS headers are also set in doPost responses
 */
function doOptions(e) {
  return ContentService.createTextOutput(JSON.stringify({status: 'OK'}))
    .setMimeType(ContentService.MimeType.JSON)
    .setHeaders({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '3600'
    });
}

/**
 * Create response with CORS headers
 * Always include CORS headers to handle cross-origin requests
 */
function createCorsResponse(data) {
  try {
    // Ensure data is valid
    if (!data) {
      Logger.log('WARNING: createCorsResponse called with null/undefined data');
      data = { success: false, message: 'Internal server error: No data to return' };
    }
    
    // Stringify the data
    let jsonString;
    try {
      jsonString = JSON.stringify(data);
    } catch (jsonError) {
      Logger.log('Error stringifying response: ' + jsonError.toString());
      jsonString = JSON.stringify({
        success: false,
        message: 'Error formatting response: ' + jsonError.toString()
      });
    }
    
    // Create and return response
    return ContentService.createTextOutput(jsonString)
      .setMimeType(ContentService.MimeType.JSON)
      .setHeaders({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '3600'
      });
  } catch (error) {
    Logger.log('CRITICAL: Error in createCorsResponse: ' + error.toString());
    // Last resort - return a simple error response
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: 'Critical error creating response: ' + error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Handle POST requests
 */
function doPost(e) {
  Logger.log('=== doPost called ===');
  try {
    // Handle empty post data (might happen with some clients)
    if (!e || !e.postData || !e.postData.contents) {
      Logger.log('No post data received');
      return createCorsResponse({
        success: false,
        message: 'No data received'
      });
    }
    
    Logger.log('Post data received, length: ' + e.postData.contents.length);
    
    // Parse JSON with error handling
    let data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseError) {
      return createCorsResponse({
        success: false,
        message: 'Invalid JSON data: ' + parseError.toString()
      });
    }
    
    // Validate action exists
    if (!data || !data.action) {
      return createCorsResponse({
        success: false,
        message: 'Action is required'
      });
    }
    
    const action = data.action;
    Logger.log('Action: ' + action);
    
    // Verify session for protected endpoints
    if (action !== 'authenticate' && action !== 'setPassword') {
      Logger.log('Verifying session for: ' + data.email);
      const sessionValid = verifySession(data.email, data.sessionToken);
      Logger.log('Session valid: ' + sessionValid);
      if (!sessionValid) {
        Logger.log('Session verification failed');
        return createCorsResponse({
          success: false,
          message: 'Unauthorized'
        });
      }
    }
    
    let result;
    
    switch (action) {
      case 'authenticate':
        if (!data.email || !data.password) {
          result = { success: false, message: 'Email and password are required' };
        } else {
          result = authenticate(data.email, data.password);
        }
        break;
        
      case 'setPassword':
        if (!data.email || !data.password) {
          result = { success: false, message: 'Email and password are required' };
        } else {
          result = setPassword(data.email, data.password);
        }
        break;
        
      case 'getData':
        try {
          Logger.log('getData action called');
          result = getData();
          Logger.log('getData result success: ' + result.success);
          if (!result.success) {
            Logger.log('getData error: ' + result.message);
          }
        } catch (getDataError) {
          Logger.log('Error in getData action: ' + getDataError.toString());
          Logger.log('Stack: ' + (getDataError.stack || 'No stack'));
          result = {
            success: false,
            message: 'Error loading data: ' + getDataError.toString()
          };
        }
        break;
        
      case 'addRoom':
        try {
          if (!data.roomData) {
            result = { success: false, message: 'Room data is required' };
          } else {
            result = addRoom(data.roomData);
          }
        } catch (addRoomError) {
          Logger.log('Error in addRoom action: ' + addRoomError.toString());
          result = {
            success: false,
            message: 'Error adding room: ' + addRoomError.toString()
          };
        }
        break;
        
      case 'updateRoom':
        try {
          if (!data.rowIndex || !data.roomData) {
            result = { success: false, message: 'Row index and room data are required' };
          } else {
            result = updateRoom(data.rowIndex, data.roomData);
          }
        } catch (updateRoomError) {
          Logger.log('Error in updateRoom action: ' + updateRoomError.toString());
          result = {
            success: false,
            message: 'Error updating room: ' + updateRoomError.toString()
          };
        }
        break;
        
      case 'deleteRoom':
        try {
          if (!data.rowIndex) {
            result = { success: false, message: 'Row index is required' };
          } else {
            result = deleteRoom(data.rowIndex);
          }
        } catch (deleteRoomError) {
          Logger.log('Error in deleteRoom action: ' + deleteRoomError.toString());
          result = {
            success: false,
            message: 'Error deleting room: ' + deleteRoomError.toString()
          };
        }
        break;
        
      case 'getStats':
        try {
          Logger.log('getStats action called');
          result = getStats();
          Logger.log('getStats result success: ' + result.success);
        } catch (getStatsError) {
          Logger.log('Error in getStats action: ' + getStatsError.toString());
          result = {
            success: false,
            message: 'Error loading statistics: ' + getStatsError.toString()
          };
        }
        break;
        
      default:
        result = { success: false, message: 'Unknown action: ' + action };
    }
    
    // Ensure result is always defined
    if (!result) {
      Logger.log('WARNING: result is undefined for action: ' + action);
      result = { success: false, message: 'No result returned for action: ' + action };
    }
    
    Logger.log('Returning result for action: ' + action + ', success: ' + result.success);
    return createCorsResponse(result);
      
  } catch (error) {
    // Log detailed error information
    const errorMsg = error.toString();
    const errorStack = error.stack || 'No stack trace available';
    
    Logger.log('=== doPost Error ===');
    Logger.log('Error message: ' + errorMsg);
    Logger.log('Stack trace: ' + errorStack);
    
    // Safely attempt to extract action from post data (don't let this mask the original error)
    let actionAttempted = 'unknown';
    try {
      if (e && e.postData && e.postData.contents) {
        const parsed = JSON.parse(e.postData.contents);
        actionAttempted = parsed.action || 'no action in payload';
      }
    } catch (parseError) {
      actionAttempted = 'failed to parse request body';
    }
    Logger.log('Action attempted: ' + actionAttempted);
    
    // Provide user-friendly error message
    let friendlyMessage = errorMsg;
    
    if (errorMsg.includes('SHEET_ID') || errorMsg.includes('spreadsheet') || errorMsg.includes('openById')) {
      friendlyMessage = 'Unable to access Google Sheet. Please check: 1) Sheet ID is correct in CONFIG, 2) Script has permission to access the sheet, 3) Sheet exists and is shared with the script owner.';
    } else if (errorMsg.includes('SHEET_NAME') || errorMsg.includes('Sheet') || errorMsg.includes('not found')) {
      friendlyMessage = 'Unable to find sheet "' + CONFIG.SHEET_NAME + '". Please check: 1) Sheet name matches exactly (case-sensitive), 2) Sheet exists in the spreadsheet.';
    } else if (errorMsg.includes('getRange') || errorMsg.includes('getValues')) {
      friendlyMessage = 'Error reading data from sheet. The sheet might be empty or have an unexpected structure. Run testSheetAccess() function to diagnose.';
    } else if (errorMsg.includes('Cannot find method') || errorMsg.includes('null')) {
      friendlyMessage = 'Unexpected error accessing sheet data. Please run testSheetAccess() function to diagnose the issue.';
    }
    
    return createCorsResponse({
      success: false,
      message: friendlyMessage,
      error: errorMsg, // Include original error for debugging
      debug: 'Run testSheetAccess() function in Apps Script to get detailed diagnostics'
    });
  }
}

// ============================================================================
// CRUD OPERATIONS
// ============================================================================

/**
 * Get all room data
 */
function getData() {
  try {
    const data = getAllData();
    const headers = data.headers || [];
    const rows = data.rows || [];
    
    // Calculate status for each row
    const processedRows = rows.map(row => {
      try {
        const endDate = row[CONFIG.COLUMNS.END_DATE];
        const daysRemaining = calculateDaysRemaining(endDate);
        const status = getStatusText(daysRemaining);
        const color = getStatusColor(daysRemaining);
        
        // Use Object.assign instead of spread operator for better compatibility
        const processedRow = {};
        // Copy all existing properties
        for (const key in row) {
          if (row.hasOwnProperty(key)) {
            processedRow[key] = row[key];
          }
        }
        // Add calculated properties
        processedRow[CONFIG.COLUMNS.STATUS] = status;
        processedRow[CONFIG.COLUMNS.DAYS_REMAINING] = daysRemaining;
        processedRow._color = color;
        
        return processedRow;
      } catch (rowError) {
        // If processing a single row fails, return it with default values
        Logger.log('Error processing row: ' + rowError.toString());
        const errorRow = {};
        // Copy all existing properties
        for (const key in row) {
          if (row.hasOwnProperty(key)) {
            errorRow[key] = row[key];
          }
        }
        // Add default values
        errorRow[CONFIG.COLUMNS.STATUS] = 'Unknown';
        errorRow[CONFIG.COLUMNS.DAYS_REMAINING] = null;
        errorRow._color = '#808080';
        return errorRow;
      }
    });
    
    return {
      success: true,
      headers: headers,
      rows: processedRows
    };
  } catch (error) {
    Logger.log('Error in getData: ' + error.toString());
    Logger.log('Stack trace: ' + error.stack);
    return {
      success: false,
      message: 'Error loading data: ' + error.toString()
    };
  }
}

/**
 * Add a new room
 */
function addRoom(roomData) {
  try {
    const sheet = getDataSheet();
    const indices = getColumnIndices();
    
    const newRow = [];
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    
    headers.forEach(header => {
      if (roomData.hasOwnProperty(header)) {
        newRow.push(roomData[header]);
      } else {
        newRow.push('');
      }
    });
    
    sheet.appendRow(newRow);
    
    // Update color coding
    updateColorCoding();
    
    return {
      success: true,
      message: 'Room added successfully'
    };
  } catch (error) {
    return {
      success: false,
      message: error.toString()
    };
  }
}

/**
 * Update a room
 */
function updateRoom(rowIndex, roomData) {
  try {
    const sheet = getDataSheet();
    const indices = getColumnIndices();
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    
    headers.forEach((header, colIndex) => {
      if (roomData.hasOwnProperty(header)) {
        sheet.getRange(rowIndex, colIndex + 1).setValue(roomData[header]);
      }
    });
    
    // Update color coding
    updateColorCoding();
    
    return {
      success: true,
      message: 'Room updated successfully'
    };
  } catch (error) {
    return {
      success: false,
      message: error.toString()
    };
  }
}

/**
 * Delete a room
 */
function deleteRoom(rowIndex) {
  try {
    const sheet = getDataSheet();
    sheet.deleteRow(rowIndex);
    
    return {
      success: true,
      message: 'Room deleted successfully'
    };
  } catch (error) {
    return {
      success: false,
      message: error.toString()
    };
  }
}

/**
 * Get statistics
 */
function getStats() {
  try {
    const { rows } = getAllData();
    const indices = getColumnIndices();
    
    let totalRooms = rows.length;
    let safe = 0;
    let attention = 0;
    let warning = 0;
    let critical = 0;
    let totalDue = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    
    rows.forEach(row => {
      const endDate = row[CONFIG.COLUMNS.END_DATE];
      const daysRemaining = calculateDaysRemaining(endDate);
      
      if (daysRemaining !== null) {
        const monthsRemaining = daysRemaining / 30;
        if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.SAFE) {
          safe++;           // >3 months
        } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.ATTENTION) {
          attention++;      // >2 and <=3 months
        } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.WARNING) {
          warning++;        // >1 and <=2 months
        } else {
          critical++;       // <=1 month
        }
      }
      
      // Parse financial data
      const due = parseFloat(row[CONFIG.COLUMNS.TOTAL_DUE]) || 0;
      const paid = parseFloat(row[CONFIG.COLUMNS.TOTAL_PAID]) || 0;
      const balance = parseFloat(row[CONFIG.COLUMNS.RENT_BALANCE]) || 0;
      
      totalDue += due;
      totalPaid += paid;
      totalBalance += balance;
    });
    
    return {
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
    };
  } catch (error) {
    return {
      success: false,
      message: error.toString()
    };
  }
}

// ============================================================================
// EMAIL NOTIFICATIONS
// ============================================================================

/**
 * Send notification email to admins
 */
function sendNotificationEmail() {
  try {
    const { rows } = getAllData();
    const indices = getColumnIndices();
    
    // Categorize rooms
    const critical = [];
    const warning = [];
    const attention = [];
    
    rows.forEach(row => {
      const endDate = row[CONFIG.COLUMNS.END_DATE];
      const daysRemaining = calculateDaysRemaining(endDate);
      
      if (daysRemaining !== null && daysRemaining <= 90) {
        const monthsRemaining = daysRemaining / 30;
        const roomInfo = {
          roomNo: row[CONFIG.COLUMNS.ROOM_NO],
          tenantName: row[CONFIG.COLUMNS.TENANT_NAME],
          endDate: endDate,
          daysRemaining: daysRemaining,
          balance: row[CONFIG.COLUMNS.RENT_BALANCE]
        };
        
        if (monthsRemaining <= 1) {
          critical.push(roomInfo);
        } else if (monthsRemaining <= 2) {
          warning.push(roomInfo);
        } else {
          attention.push(roomInfo);
        }
      }
    });
    
    // Don't send if no rooms need attention
    if (critical.length === 0 && warning.length === 0 && attention.length === 0) {
      return;
    }
    
    // Build HTML email
    let htmlBody = '<h2>KUB Weija Monthly Room Status Report</h2>';
    
    if (critical.length > 0) {
      htmlBody += '<h3 style="color: #F44336;">🔴 Critical - Expiring in ≤1 Month</h3>';
      htmlBody += '<table border="1" cellpadding="5" style="border-collapse: collapse;">';
      htmlBody += '<tr><th>Room No.</th><th>Tenant</th><th>End Date</th><th>Days Left</th><th>Balance (GHC)</th></tr>';
      critical.forEach(room => {
        htmlBody += `<tr>
          <td>${room.roomNo}</td>
          <td>${room.tenantName}</td>
          <td>${Utilities.formatDate(room.endDate, Session.getScriptTimeZone(), 'MM/dd/yyyy')}</td>
          <td>${room.daysRemaining}</td>
          <td>${room.balance || 0}</td>
        </tr>`;
      });
      htmlBody += '</table><br>';
    }
    
    if (warning.length > 0) {
      htmlBody += '<h3 style="color: #FF9800;">🟠 Warning - Expiring in 2 Months</h3>';
      htmlBody += '<table border="1" cellpadding="5" style="border-collapse: collapse;">';
      htmlBody += '<tr><th>Room No.</th><th>Tenant</th><th>End Date</th><th>Days Left</th><th>Balance (GHC)</th></tr>';
      warning.forEach(room => {
        htmlBody += `<tr>
          <td>${room.roomNo}</td>
          <td>${room.tenantName}</td>
          <td>${Utilities.formatDate(room.endDate, Session.getScriptTimeZone(), 'MM/dd/yyyy')}</td>
          <td>${room.daysRemaining}</td>
          <td>${room.balance || 0}</td>
        </tr>`;
      });
      htmlBody += '</table><br>';
    }
    
    if (attention.length > 0) {
      htmlBody += '<h3 style="color: #FFC107;">🟡 Attention - Expiring in 3 Months</h3>';
      htmlBody += '<table border="1" cellpadding="5" style="border-collapse: collapse;">';
      htmlBody += '<tr><th>Room No.</th><th>Tenant</th><th>End Date</th><th>Days Left</th><th>Balance (GHC)</th></tr>';
      attention.forEach(room => {
        htmlBody += `<tr>
          <td>${room.roomNo}</td>
          <td>${room.tenantName}</td>
          <td>${Utilities.formatDate(room.endDate, Session.getScriptTimeZone(), 'MM/dd/yyyy')}</td>
          <td>${room.daysRemaining}</td>
          <td>${room.balance || 0}</td>
        </tr>`;
      });
      htmlBody += '</table><br>';
    }
    
    htmlBody += '<p><a href="' + ScriptApp.getService().getUrl() + '?action=dashboard">View Dashboard</a></p>';
    
    // Send to all admins
    CONFIG.ADMIN_EMAILS.forEach(email => {
      MailApp.sendEmail({
        to: email,
        subject: 'KUB Weija - Monthly Room Status Report',
        htmlBody: htmlBody
      });
    });
    
  } catch (error) {
    Logger.log('Error sending notification email: ' + error.toString());
  }
}

/**
 * Check and send notifications if it's the notification day
 */
function checkAndSendNotifications() {
  const today = new Date();
  if (today.getDate() === CONFIG.NOTIFICATION_DAY) {
    sendNotificationEmail();
  }
}

// ============================================================================
// DIAGNOSTIC FUNCTIONS
// ============================================================================

/**
 * Test function to diagnose sheet access issues
 * Run this function to see detailed diagnostics
 */
function testSheetAccess() {
  try {
    Logger.log('=== Starting Sheet Access Test ===');
    
    // Test 1: Open spreadsheet
    Logger.log('Test 1: Opening spreadsheet with ID: ' + CONFIG.SHEET_ID);
    const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
    Logger.log('✓ Spreadsheet opened successfully');
    Logger.log('  Spreadsheet name: ' + ss.getName());
    
    // Test 2: List all sheets
    Logger.log('\nTest 2: Listing all sheets in spreadsheet');
    const allSheets = ss.getSheets();
    Logger.log('  Available sheets:');
    allSheets.forEach(sheet => {
      Logger.log('    - "' + sheet.getName() + '" (Looking for: "' + CONFIG.SHEET_NAME + '")');
    });
    
    // Test 3: Get specific sheet
    Logger.log('\nTest 3: Getting sheet "' + CONFIG.SHEET_NAME + '"');
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) {
      throw new Error('Sheet "' + CONFIG.SHEET_NAME + '" not found!');
    }
    Logger.log('✓ Sheet found successfully');
    Logger.log('  Sheet name: ' + sheet.getName());
    
    // Test 4: Check sheet dimensions
    Logger.log('\nTest 4: Checking sheet dimensions');
    let lastRow = 0;
    let lastCol = 0;
    try {
      lastRow = sheet.getLastRow();
      lastCol = sheet.getLastColumn();
      Logger.log('  Last row: ' + lastRow);
      Logger.log('  Last column: ' + lastCol);
      
      if (lastRow === 0 || lastCol === 0) {
        Logger.log('  ⚠️ WARNING: Sheet appears to be empty (no data rows)');
      }
    } catch (dimError) {
      Logger.log('  ✗ Error getting dimensions: ' + dimError.toString());
    }
    
    // Test 5: Get headers
    if (lastRow >= 1 && lastCol >= 1) {
      Logger.log('\nTest 5: Reading headers');
      const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      Logger.log('  Headers found: ' + headers.length);
      headers.forEach((header, index) => {
        Logger.log('    Column ' + (index + 1) + ': "' + header + '"');
      });
      
      // Test 6: Check required columns
      Logger.log('\nTest 6: Checking for required columns');
      const requiredColumns = Object.values(CONFIG.COLUMNS);
      requiredColumns.forEach(reqCol => {
        const found = headers.includes(reqCol);
        Logger.log('  "' + reqCol + '": ' + (found ? '✓ Found' : '✗ Missing'));
      });
    }
    
    // Test 7: Try getAllData
    Logger.log('\nTest 7: Testing getAllData() function');
    try {
      const data = getAllData();
      Logger.log('✓ getAllData() succeeded');
      Logger.log('  Headers: ' + data.headers.length);
      Logger.log('  Rows: ' + data.rows.length);
    } catch (err) {
      Logger.log('✗ getAllData() failed: ' + err.toString());
      throw err;
    }
    
    // Test 8: Try getData
    Logger.log('\nTest 8: Testing getData() function');
    try {
      const result = getData();
      if (result.success) {
        Logger.log('✓ getData() succeeded');
        Logger.log('  Headers: ' + result.headers.length);
        Logger.log('  Rows: ' + result.rows.length);
      } else {
        Logger.log('✗ getData() returned error: ' + result.message);
      }
    } catch (err) {
      Logger.log('✗ getData() failed: ' + err.toString());
      throw err;
    }
    
    Logger.log('\n=== All Tests Passed! ===');
    return 'All tests passed! Check View → Logs for details.';
    
  } catch (error) {
    Logger.log('\n=== Test Failed ===');
    Logger.log('Error: ' + error.toString());
    Logger.log('Stack: ' + (error.stack || 'No stack trace'));
    return 'Test failed! Check View → Logs for error details. Error: ' + error.toString();
  }
}

// ============================================================================
// INITIALIZATION & TRIGGERS
// ============================================================================

/**
 * Initialize the system
 * Run this function once after deployment
 */
function initializeSystem() {
  const sheet = getDataSheet();
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  // Check if Status and Days Remaining columns exist, add if not
  const hasStatus = headers.includes(CONFIG.COLUMNS.STATUS);
  const hasDaysRemaining = headers.includes(CONFIG.COLUMNS.DAYS_REMAINING);
  
  const lastCol = sheet.getLastColumn();
  
  // NOTE: Be careful with off-by-one errors here.
  // When both columns are missing, we add:
  // - Status at (lastCol + 1)
  // - Days Remaining at (lastCol + 2)
  // The decision must be based on whether we're ADDING Status, not whether it already existed.
  const willAddStatus = !hasStatus;
  const willAddDaysRemaining = !hasDaysRemaining;
  
  if (willAddStatus) {
    sheet.getRange(1, lastCol + 1).setValue(CONFIG.COLUMNS.STATUS);
  }
  
  if (willAddDaysRemaining) {
    const daysCol = lastCol + (willAddStatus ? 2 : 1);
    sheet.getRange(1, daysCol).setValue(CONFIG.COLUMNS.DAYS_REMAINING);
  }
  
  // Update color coding
  updateColorCoding();
  
  // Set up daily triggers
  setupDailyTriggers();
  
  Logger.log('System initialized successfully!');
  return 'System initialized successfully!';
}

/**
 * Set up daily triggers for automation
 */
function setupDailyTriggers() {
  // Delete existing triggers
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(trigger => {
    if (trigger.getHandlerFunction() === 'checkAndSendNotifications' || 
        trigger.getHandlerFunction() === 'updateColorCodingDaily') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  
  // Create trigger for color coding update (2 AM daily)
  ScriptApp.newTrigger('updateColorCodingDaily')
    .timeBased()
    .everyDays(1)
    .atHour(2)
    .create();
  
  // Create trigger for notification check (9 AM daily)
  ScriptApp.newTrigger('checkAndSendNotifications')
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .create();
}

/**
 * Daily trigger function for color coding
 */
function updateColorCodingDaily() {
  updateColorCoding();
}

// ============================================================================
// CSV EXPORT FUNCTIONS
// ============================================================================

/**
 * Export all room data as CSV string
 * This can be called manually or via menu to download the data
 */
function exportDataAsCSV() {
  try {
    const sheet = getDataSheet();
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    
    if (lastRow < 1 || lastCol < 1) {
      return { success: false, message: 'Sheet is empty' };
    }
    
    const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    const csvContent = convertToCSV(data);
    
    return {
      success: true,
      csv: csvContent,
      filename: 'kub_weija_export_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HH-mm') + '.csv'
    };
  } catch (error) {
    Logger.log('Error exporting CSV: ' + error.toString());
    return { success: false, message: error.toString() };
  }
}

/**
 * Convert 2D array to CSV string
 */
function convertToCSV(data) {
  return data.map(row => {
    return row.map(cell => {
      // Handle different cell types
      if (cell === null || cell === undefined) {
        return '';
      }
      
      // Format dates
      if (cell instanceof Date) {
        return Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      
      // Convert to string
      let cellStr = String(cell);
      
      // Escape double quotes and wrap in quotes if contains comma, newline, or quote
      if (cellStr.includes(',') || cellStr.includes('\n') || cellStr.includes('"')) {
        cellStr = '"' + cellStr.replace(/"/g, '""') + '"';
      }
      
      return cellStr;
    }).join(',');
  }).join('\n');
}

/**
 * Create a downloadable CSV file and save to Google Drive
 * Returns the file URL for download
 */
function exportCSVToDrive() {
  try {
    const result = exportDataAsCSV();
    
    if (!result.success) {
      return result;
    }
    
    // Create the file in Drive
    const blob = Utilities.newBlob(result.csv, 'text/csv', result.filename);
    const file = DriveApp.createFile(blob);
    
    // Make it accessible
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    
    return {
      success: true,
      message: 'CSV exported to Google Drive',
      fileUrl: file.getUrl(),
      downloadUrl: file.getDownloadUrl(),
      filename: result.filename
    };
  } catch (error) {
    Logger.log('Error exporting CSV to Drive: ' + error.toString());
    return { success: false, message: error.toString() };
  }
}

/**
 * Serve CSV download directly (for web app)
 */
function doGetCSV() {
  const result = exportDataAsCSV();
  
  if (!result.success) {
    return ContentService.createTextOutput('Error: ' + result.message)
      .setMimeType(ContentService.MimeType.TEXT);
  }
  
  return ContentService.createTextOutput(result.csv)
    .setMimeType(ContentService.MimeType.CSV)
    .downloadAsFile(result.filename);
}

/**
 * Add custom menu for CSV export
 */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('KUB Weija Tools')
    .addItem('Export Data as CSV', 'showExportDialog')
    .addItem('Export CSV to Drive', 'showDriveExportResult')
    .addSeparator()
    .addItem('Update Color Coding', 'updateColorCoding')
    .addItem('Run Diagnostics', 'testSheetAccess')
    .addToUi();
}

/**
 * Show export dialog with CSV content
 * NOTE: This function must be called from the spreadsheet UI (menu), not from script editor
 * Use exportCSVForScriptEditor() if running from script editor
 */
function showExportDialog() {
  const result = exportDataAsCSV();
  
  if (!result.success) {
    SpreadsheetApp.getUi().alert('Export Error', result.message, SpreadsheetApp.getUi().ButtonSet.OK);
    return;
  }
  
  const html = HtmlService.createHtmlOutput(
    '<html><head><style>' +
    'body { font-family: Arial, sans-serif; padding: 20px; }' +
    'button { background: #4285f4; color: white; border: none; padding: 10px 20px; cursor: pointer; border-radius: 4px; margin: 5px; }' +
    'button:hover { background: #357abd; }' +
    'textarea { width: 100%; height: 200px; margin: 10px 0; font-family: monospace; font-size: 12px; }' +
    '</style></head><body>' +
    '<h3>CSV Export: ' + result.filename + '</h3>' +
    '<p>Copy the CSV content below or click "Download" to save the file.</p>' +
    '<textarea id="csvContent" readonly>' + result.csv.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</textarea>' +
    '<br><button onclick="copyToClipboard()">Copy to Clipboard</button>' +
    '<button onclick="downloadCSV()">Download File</button>' +
    '<script>' +
    'function copyToClipboard() {' +
    '  var textarea = document.getElementById("csvContent");' +
    '  textarea.select();' +
    '  document.execCommand("copy");' +
    '  alert("Copied to clipboard!");' +
    '}' +
    'function downloadCSV() {' +
    '  var content = document.getElementById("csvContent").value;' +
    '  var blob = new Blob([content], {type: "text/csv"});' +
    '  var url = URL.createObjectURL(blob);' +
    '  var a = document.createElement("a");' +
    '  a.href = url;' +
    '  a.download = "' + result.filename + '";' +
    '  a.click();' +
    '}' +
    '</script></body></html>'
  )
  .setWidth(600)
  .setHeight(400);
  
  SpreadsheetApp.getUi().showModalDialog(html, 'Export CSV');
}

/**
 * Export CSV for script editor (can be run from script editor)
 * This function logs the CSV to Logger and optionally exports to Drive
 * Check the Execution log (View > Execution log) to see the CSV content
 */
function exportCSVForScriptEditor() {
  const result = exportDataAsCSV();
  
  if (!result.success) {
    Logger.log('Export Error: ' + result.message);
    return result;
  }
  
  Logger.log('=== CSV Export: ' + result.filename + ' ===');
  Logger.log(result.csv);
  Logger.log('=== End of CSV ===');
  
  // Also export to Drive for easy access
  const driveResult = exportCSVToDrive();
  if (driveResult.success) {
    Logger.log('CSV also exported to Google Drive:');
    Logger.log('File URL: ' + driveResult.fileUrl);
    Logger.log('Download URL: ' + driveResult.downloadUrl);
  }
  
  return {
    success: true,
    message: 'CSV exported. Check Execution log (View > Execution log) for CSV content.',
    filename: result.filename,
    csv: result.csv,
    driveUrl: driveResult.success ? driveResult.fileUrl : null
  };
}

/**
 * Show result of Drive export
 * NOTE: This function must be called from the spreadsheet UI (menu), not from script editor
 * Use exportCSVToDrive() directly if running from script editor
 */
function showDriveExportResult() {
  const result = exportCSVToDrive();
  
  if (!result.success) {
    SpreadsheetApp.getUi().alert('Export Error', result.message, SpreadsheetApp.getUi().ButtonSet.OK);
    return;
  }
  
  const html = HtmlService.createHtmlOutput(
    '<html><head><style>' +
    'body { font-family: Arial, sans-serif; padding: 20px; }' +
    'a { color: #4285f4; }' +
    '.success { color: #4CAF50; }' +
    '</style></head><body>' +
    '<h3 class="success">✓ CSV Exported Successfully!</h3>' +
    '<p><strong>Filename:</strong> ' + result.filename + '</p>' +
    '<p><a href="' + result.fileUrl + '" target="_blank">View in Google Drive</a></p>' +
    '<p><a href="' + result.downloadUrl + '" target="_blank">Direct Download Link</a></p>' +
    '</body></html>'
  )
  .setWidth(400)
  .setHeight(200);
  
  SpreadsheetApp.getUi().showModalDialog(html, 'Export Complete');
}
