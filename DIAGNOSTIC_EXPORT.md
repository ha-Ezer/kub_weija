# KUB Weija Room Rental Management System - Diagnostic Export

**Export Date:** December 17, 2024
**Issue:** 500 Internal Server Error after successful login, when accessing Dashboard

---

## ISSUE SUMMARY

The user has a Google Apps Script web app for room rental management. After successfully:
1. Setting up the system
2. Running `initializeSystem()` (granted permissions)
3. Running `testSheetAccess()` (all tests passed)
4. Logging in successfully

**The Problem:** When redirected to the Dashboard, a 500 Internal Server Error occurs.

---

## DIAGNOSTIC RESULTS (All Passed)

```
7:16:50 PM	Notice	Execution started
7:16:50 PM	Info	=== Starting Sheet Access Test ===
7:16:50 PM	Info	Test 1: Opening spreadsheet with ID: 1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA
7:16:51 PM	Info	✓ Spreadsheet opened successfully
7:16:51 PM	Info	  Spreadsheet name: Tenancy Records
7:16:51 PM	Info	
Test 2: Listing all sheets in spreadsheet
7:16:51 PM	Info	  Available sheets:
7:16:51 PM	Info	    - "KUB Weija" (Looking for: "KUB Weija")
7:16:51 PM	Info	    - "Sheet6" (Looking for: "KUB Weija")
7:16:51 PM	Info	    - "KUB - Kasoa" (Looking for: "KUB Weija")
7:16:51 PM	Info	    - "KUB -Bolga" (Looking for: "KUB Weija")
7:16:51 PM	Info	
Test 3: Getting sheet "KUB Weija"
7:16:51 PM	Info	✓ Sheet found successfully
7:16:51 PM	Info	  Sheet name: KUB Weija
7:16:51 PM	Info	
Test 4: Checking sheet dimensions
7:16:51 PM	Info	  Last row: 22
7:16:51 PM	Info	  Last column: 14
7:16:51 PM	Info	
Test 5: Reading headers
7:16:51 PM	Info	  Headers found: 14
7:16:51 PM	Info	    Column 1: "Room No."
7:16:51 PM	Info	    Column 2: "Tenant Name"
7:16:51 PM	Info	    Column 3: "Start/Renewal of Tenancy "   <-- Note trailing space
7:16:51 PM	Info	    Column 4: "End of Tenancy Aggreement"   <-- Note spelling
7:16:51 PM	Info	    Column 5: "Total Amount Due (GHC)"
7:16:51 PM	Info	    Column 6: "Total Amount Paid (GHC)"
7:16:51 PM	Info	    Column 7: "Rent Balance (GHC)"
7:16:51 PM	Info	    Column 8: "Tel Number"
7:16:51 PM	Info	    Column 9: "ECG Meter No."
7:16:51 PM	Info	    Column 10: "E-Mail"
7:16:51 PM	Info	    Column 11: "Link To Tenant Info"
7:16:51 PM	Info	    Column 12: "Notes"
7:16:51 PM	Info	    Column 13: "Days Remaining"
7:16:51 PM	Info	    Column 14: "Status"
7:16:51 PM	Info	
Test 6: Checking for required columns
7:16:51 PM	Info	  "Room No.": ✓ Found
7:16:51 PM	Info	  "Tenant Name": ✓ Found
7:16:51 PM	Info	  "Start/Renewal of Tenancy ": ✓ Found
7:16:51 PM	Info	  "End of Tenancy Aggreement": ✓ Found
7:16:51 PM	Info	  "Total Amount Due (GHC)": ✓ Found
7:16:51 PM	Info	  "Total Amount Paid (GHC)": ✓ Found
7:16:51 PM	Info	  "Rent Balance (GHC)": ✓ Found
7:16:51 PM	Info	  "Tel Number": ✓ Found
7:16:51 PM	Info	  "ECG Meter No.": ✓ Found
7:16:51 PM	Info	  "E-Mail": ✓ Found
7:16:51 PM	Info	  "Link To Tenant Info": ✓ Found
7:16:51 PM	Info	  "Notes": ✓ Found
7:16:51 PM	Info	  "Status": ✓ Found
7:16:51 PM	Info	  "Days Remaining": ✓ Found
7:16:51 PM	Info	
Test 7: Testing getAllData() function
7:16:52 PM	Info	✓ getAllData() succeeded
7:16:52 PM	Info	  Headers: 14
7:16:52 PM	Info	  Rows: 21
7:16:52 PM	Info	
Test 8: Testing getData() function
7:16:52 PM	Info	✓ getData() succeeded
7:16:52 PM	Info	  Headers: 14
7:16:52 PM	Info	  Rows: 21
7:16:52 PM	Info	
=== All Tests Passed! ===
```

**Key Observation:** All backend functions work correctly when called directly. The 500 error only occurs via HTTP POST request from the Dashboard.

---

## CONFIGURATION

```javascript
const CONFIG = {
  ADMIN_EMAILS: ['ntimeben@gmail.com'],
  SHEET_ID: '1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA',
  SHEET_NAME: 'KUB Weija',
  COLUMNS: {
    ROOM_NO: 'Room No.',
    TENANT_NAME: 'Tenant Name',
    START_DATE: 'Start/Renewal of Tenancy ', // Note: has trailing space
    END_DATE: 'End of Tenancy Aggreement',   // Note: spelling is "Aggreement"
    TOTAL_DUE: 'Total Amount Due (GHC)',
    TOTAL_PAID: 'Total Amount Paid (GHC)',
    RENT_BALANCE: 'Rent Balance (GHC)',
    TEL_NUMBER: 'Tel Number',
    ECG_METER: 'ECG Meter No.',
    EMAIL: 'E-Mail',
    LINK: 'Link To Tenant Info',
    NOTES: 'Notes',
    STATUS: 'Status',
    DAYS_REMAINING: 'Days Remaining'
  },
  NOTIFICATION_DAY: 1,
  COLOR_THRESHOLDS: {
    SAFE: 3,
    ATTENTION: 3,
    WARNING: 2,
    CRITICAL: 1
  }
};
```

---

## POTENTIAL ISSUES TO INVESTIGATE

### 1. Deployment vs Editor Execution Context
- `testSheetAccess()` runs in the Apps Script Editor context (as the owner)
- HTTP POST requests run in the web app deployment context
- These may have different permission scopes

### 2. Session Token Verification
The Dashboard sends:
```javascript
{
  action: 'getData',
  email: userEmail,        // from localStorage
  sessionToken: sessionToken  // from localStorage
}
```
If session verification fails silently or throws, it could cause a 500.

### 3. CORS Response Headers
Google Apps Script has limitations with `setHeaders()` on `ContentService.TextOutput`. The headers may not actually be applied, which could cause issues.

### 4. JSON Serialization of Date Objects
The sheet contains Date objects. When serializing to JSON, if dates aren't handled properly, `JSON.stringify()` might fail.

### 5. Web App Access Settings
- Should be: "Anyone" (no Google login required)
- Execute as: "Me" (the owner)

### 6. Stale Deployment
After code changes, if not redeployed as a NEW VERSION, old code runs.

---

## TROUBLESHOOTING CHECKLIST

1. [ ] Check Apps Script Executions tab for the exact error when 500 occurs
2. [ ] Verify deployment is set to "Anyone" access
3. [ ] Create a NEW deployment version after code changes
4. [ ] Clear browser localStorage and try fresh login
5. [ ] Check browser Network tab for the actual response body (may contain error details)
6. [ ] Check if the error occurs on the first getData call or getStats call

---

## CODE FILES

### Code.gs (Backend - 1202 lines)

```javascript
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
  COLOR_THRESHOLDS: {
    SAFE: 3,      // Green: >3 months
    ATTENTION: 3, // Yellow: 3 months
    WARNING: 2,   // Orange: 2 months
    CRITICAL: 1   // Red: ≤1 month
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
    return '#4CAF50'; // Green
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.WARNING) {
    return '#FFC107'; // Yellow
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.CRITICAL) {
    return '#FF9800'; // Orange
  } else {
    return '#F44336'; // Red
  }
}

/**
 * Get status text based on days remaining
 */
function getStatusText(daysRemaining) {
  if (daysRemaining === null) return 'Invalid Date';
  
  const monthsRemaining = daysRemaining / 30;
  
  if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.SAFE) {
    return 'Safe';
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.WARNING) {
    return 'Attention';
  } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.CRITICAL) {
    return 'Warning';
  } else {
    return 'Critical';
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
    Logger.log('Action attempted: ' + (e && e.postData ? JSON.parse(e.postData.contents).action : 'unknown'));
    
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
          safe++;
        } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.WARNING) {
          attention++;
        } else if (monthsRemaining > CONFIG.COLOR_THRESHOLDS.CRITICAL) {
          warning++;
        } else {
          critical++;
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
  
  if (!hasStatus) {
    sheet.getRange(1, lastCol + 1).setValue(CONFIG.COLUMNS.STATUS);
  }
  
  if (!hasDaysRemaining) {
    sheet.getRange(1, lastCol + (hasStatus ? 2 : 1)).setValue(CONFIG.COLUMNS.DAYS_REMAINING);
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
```

---

### Login.html (Frontend Login Page - 498 lines)

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>KUB Weija - Login</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20px;
    }
    
    .login-container {
      background: white;
      border-radius: 20px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      padding: 40px;
      width: 100%;
      max-width: 420px;
      animation: fadeIn 0.5s ease-in;
    }
    
    @keyframes fadeIn {
      from {
        opacity: 0;
        transform: translateY(-20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    .logo {
      text-align: center;
      margin-bottom: 30px;
    }
    
    .logo h1 {
      color: #667eea;
      font-size: 32px;
      font-weight: 700;
      margin-bottom: 5px;
    }
    
    .logo p {
      color: #666;
      font-size: 14px;
    }
    
    .form-group {
      margin-bottom: 20px;
    }
    
    label {
      display: block;
      margin-bottom: 8px;
      color: #333;
      font-weight: 500;
      font-size: 14px;
    }
    
    input {
      width: 100%;
      padding: 12px 16px;
      border: 2px solid #e0e0e0;
      border-radius: 10px;
      font-size: 16px;
      transition: all 0.3s ease;
    }
    
    input:focus {
      outline: none;
      border-color: #667eea;
      box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
    }
    
    .btn {
      width: 100%;
      padding: 14px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 10px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.3s ease;
      margin-top: 10px;
    }
    
    .btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 10px 20px rgba(102, 126, 234, 0.3);
    }
    
    .btn:active {
      transform: translateY(0);
    }
    
    .btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }
    
    .alert {
      padding: 12px 16px;
      border-radius: 10px;
      margin-bottom: 20px;
      font-size: 14px;
      animation: slideDown 0.3s ease;
    }
    
    @keyframes slideDown {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    .alert-error {
      background: #fee;
      color: #c33;
      border: 1px solid #fcc;
    }
    
    .alert-success {
      background: #efe;
      color: #3c3;
      border: 1px solid #cfc;
    }
    
    .alert-info {
      background: #eef;
      color: #33c;
      border: 1px solid #ccf;
    }
    
    .loading {
      display: inline-block;
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.3);
      border-radius: 50%;
      border-top-color: white;
      animation: spin 0.8s linear infinite;
      margin-right: 8px;
      vertical-align: middle;
    }
    
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    
    .setup-mode {
      background: #fff3cd;
      border: 1px solid #ffc107;
      border-radius: 10px;
      padding: 15px;
      margin-bottom: 20px;
      color: #856404;
      font-size: 14px;
    }
    
    .setup-mode h3 {
      margin-bottom: 10px;
      color: #856404;
    }
    
    .hidden {
      display: none;
    }
    
    .footer {
      text-align: center;
      margin-top: 30px;
      color: #999;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="login-container">
    <div class="logo">
      <h1>🏢 KUB Weija</h1>
      <p>Room Rental Management System</p>
    </div>
    
    <div id="setupMode" class="setup-mode hidden">
      <h3>🔐 First Time Setup</h3>
      <p>This appears to be your first login. Please set a password for your account.</p>
    </div>
    
    <div id="alertContainer"></div>
    
    <form id="loginForm">
      <div class="form-group">
        <label for="email">Email Address</label>
        <input 
          type="email" 
          id="email" 
          name="email" 
          required 
          placeholder="your-email@example.com"
          autocomplete="email"
        >
      </div>
      
      <div class="form-group">
        <label for="password">Password</label>
        <input 
          type="password" 
          id="password" 
          name="password" 
          required 
          placeholder="Enter your password"
          autocomplete="current-password"
        >
      </div>
      
      <button type="submit" id="submitBtn" class="btn">
        <span id="btnText">Login</span>
        <span id="btnLoader" class="loading hidden"></span>
      </button>
      
      <button type="button" id="setupBtn" class="btn hidden" style="background: linear-gradient(135deg, #ff9800 0%, #f57c00 100%);">
        <span id="setupBtnText">Set Password</span>
        <span id="setupBtnLoader" class="loading hidden"></span>
      </button>
    </form>
    
    <div class="footer">
      <p>© 2024 KUB Weija Management</p>
    </div>
  </div>

  <script>
    // Get script URL - use current page URL to ensure same-origin requests
    // This avoids CORS issues when HTML and API are on the same domain
    let scriptUrl = window.location.href.split('?')[0];
    
    // Ensure URL uses /exec endpoint (required for POST requests)
    // If it's /dev (test mode), we need to use /exec for the actual deployment
    if (scriptUrl.endsWith('/dev')) {
      // In dev mode, we need the deployed URL, but for now use exec
      scriptUrl = scriptUrl.replace('/dev', '/exec');
    } else if (!scriptUrl.endsWith('/exec')) {
      // Ensure it ends with /exec
      scriptUrl = scriptUrl.replace(/\/$/, '') + '/exec';
    }
    
    // Store for debugging
    console.log('Script URL:', scriptUrl);
    
    let isSetupMode = false;
    
    // Check if we're in setup mode (no password set yet)
    document.getElementById('email').addEventListener('blur', async function() {
      const email = this.value.trim();
      if (email) {
        // Try to login first - if it fails with "password not set", enable setup mode
        // For now, we'll detect setup mode after first failed login attempt
      }
    });
    
    // Handle form submission
    document.getElementById('loginForm').addEventListener('submit', async function(e) {
      e.preventDefault();
      
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      
      if (!email || !password) {
        showAlert('Please fill in all fields', 'error');
        return;
      }
      
      if (isSetupMode) {
        await setupPassword(email, password);
      } else {
        await authenticate(email, password);
      }
    });
    
    // Setup password button
    document.getElementById('setupBtn').addEventListener('click', async function() {
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      
      if (!email || !password) {
        showAlert('Please fill in all fields', 'error');
        return;
      }
      
      await setupPassword(email, password);
    });
    
    async function authenticate(email, password) {
      const submitBtn = document.getElementById('submitBtn');
      const btnText = document.getElementById('btnText');
      const btnLoader = document.getElementById('btnLoader');
      
      setLoading(submitBtn, btnText, btnLoader, true);
      hideAlert();
      
      try {
        console.log('Making request to:', scriptUrl);
        console.log('Request origin:', window.location.origin);
        console.log('Target origin:', new URL(scriptUrl).origin);
        
        const response = await fetch(scriptUrl, {
          method: 'POST',
          mode: 'cors', // Explicitly enable CORS
          cache: 'no-cache',
          credentials: 'omit',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'authenticate',
            email: email,
            password: password
          })
        });
        
        console.log('Response status:', response.status);
        console.log('Response headers:', [...response.headers.entries()]);
        
        if (!response.ok) {
          // Handle HTTP errors
          if (response.status === 405) {
            throw new Error('Method not allowed. Please redeploy the web app as a new version.');
          }
          const errorText = await response.text().catch(() => 'Unknown error');
          throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
        }
        
        // Parse JSON with error handling
        let result;
        try {
          const responseText = await response.text();
          result = JSON.parse(responseText);
        } catch (parseError) {
          throw new Error('Invalid response from server. Please check the deployment.');
        }
        
        if (result.success) {
          // Store session
          localStorage.setItem('sessionToken', result.sessionToken);
          localStorage.setItem('userEmail', result.email);
          
          showAlert('Login successful! Redirecting...', 'success');
          
          // Redirect to dashboard
          setTimeout(() => {
            // Ensure we use the correct URL format (remove /exec if present, it will be added back)
            const dashboardUrl = scriptUrl.replace('/exec', '') + '?action=dashboard';
            window.location.href = dashboardUrl;
          }, 1000);
        } else {
          // Check if password needs to be set
          if (result.message && result.message.includes('not set')) {
            enableSetupMode();
          } else {
            showAlert(result.message || 'Invalid email or password', 'error');
          }
        }
      } catch (error) {
        const errorMessage = error.message || 'Connection error. Please try again.';
        showAlert(errorMessage, 'error');
        console.error('Authentication error:', error);
      } finally {
        setLoading(submitBtn, btnText, btnLoader, false);
      }
    }
    
    async function setupPassword(email, password) {
      const setupBtn = document.getElementById('setupBtn');
      const setupBtnText = document.getElementById('setupBtnText');
      const setupBtnLoader = document.getElementById('setupBtnLoader');
      
      setLoading(setupBtn, setupBtnText, setupBtnLoader, true);
      hideAlert();
      
      try {
        console.log('Making setPassword request to:', scriptUrl);
        
        const response = await fetch(scriptUrl, {
          method: 'POST',
          mode: 'cors', // Explicitly enable CORS
          cache: 'no-cache',
          credentials: 'omit',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'setPassword',
            email: email,
            password: password
          })
        });
        
        if (!response.ok) {
          if (response.status === 405) {
            throw new Error('Method not allowed. Please redeploy the web app as a new version.');
          }
          const errorText = await response.text().catch(() => 'Unknown error');
          throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
        }
        
        // Parse JSON with error handling
        let result;
        try {
          const responseText = await response.text();
          result = JSON.parse(responseText);
        } catch (parseError) {
          throw new Error('Invalid response from server. Please check the deployment.');
        }
        
        if (result.success) {
          showAlert('Password set successfully! You can now login.', 'success');
          isSetupMode = false;
          document.getElementById('setupMode').classList.add('hidden');
          document.getElementById('setupBtn').classList.add('hidden');
          document.getElementById('submitBtn').classList.remove('hidden');
          document.getElementById('password').value = '';
        } else {
          showAlert(result.message || 'Failed to set password', 'error');
        }
      } catch (error) {
        const errorMessage = error.message || 'Connection error. Please try again.';
        showAlert(errorMessage, 'error');
        console.error('Setup error:', error);
      } finally {
        setLoading(setupBtn, setupBtnText, setupBtnLoader, false);
      }
    }
    
    function enableSetupMode() {
      isSetupMode = true;
      document.getElementById('setupMode').classList.remove('hidden');
      document.getElementById('setupBtn').classList.remove('hidden');
      document.getElementById('submitBtn').classList.add('hidden');
    }
    
    function setLoading(btn, text, loader, loading) {
      if (loading) {
        btn.disabled = true;
        text.textContent = 'Please wait...';
        loader.classList.remove('hidden');
      } else {
        btn.disabled = false;
        text.textContent = isSetupMode ? 'Set Password' : 'Login';
        loader.classList.add('hidden');
      }
    }
    
    function showAlert(message, type = 'info') {
      const container = document.getElementById('alertContainer');
      container.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
      container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    
    function hideAlert() {
      document.getElementById('alertContainer').innerHTML = '';
    }
    
    // Check if already logged in
    window.addEventListener('DOMContentLoaded', function() {
      const sessionToken = localStorage.getItem('sessionToken');
      const userEmail = localStorage.getItem('userEmail');
      
      if (sessionToken && userEmail) {
        // Verify session is still valid by redirecting to dashboard
        window.location.href = scriptUrl + '?action=dashboard';
      }
    });
  </script>
</body>
</html>
```

---

### Dashboard.html (Frontend Dashboard - 1180 lines)

[Due to length, key parts shown below]

**Script URL Logic:**
```javascript
// Get script URL - use current page URL to ensure same-origin requests
let scriptUrl = window.location.href.split('?')[0];

// Ensure URL uses /exec endpoint (required for POST requests)
if (scriptUrl.endsWith('/dev')) {
  scriptUrl = scriptUrl.replace('/dev', '/exec');
} else if (!scriptUrl.endsWith('/exec')) {
  scriptUrl = scriptUrl.replace(/\/$/, '') + '/exec';
}

console.log('Script URL:', scriptUrl);
```

**Data Loading:**
```javascript
async function loadData() {
  const sessionToken = localStorage.getItem('sessionToken');
  const userEmail = localStorage.getItem('userEmail');
  
  try {
    const response = await fetch(scriptUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'getData',
        email: userEmail,
        sessionToken: sessionToken
      })
    });
    
    if (!response.ok) {
      if (response.status === 405) {
        throw new Error('Method not allowed. Please redeploy the web app as a new version.');
      }
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
    }
    
    let result;
    try {
      const responseText = await response.text();
      result = JSON.parse(responseText);
    } catch (parseError) {
      throw new Error('Invalid response from server. Please check the deployment.');
    }
    
    if (result.success) {
      allData = result;
      filteredData = result.rows;
      document.getElementById('loadingState').style.display = 'none';
      renderData();
    } else {
      if (result.message === 'Unauthorized') {
        logout();
      } else {
        showToast('Error loading data: ' + result.message, 'error');
      }
    }
  } catch (error) {
    showToast(error.message || 'Connection error. Please try again.', 'error');
    console.error('Load data error:', error);
  }
}
```

---

## RECOMMENDED DEBUGGING STEPS

### Step 1: Check Execution Logs
In Apps Script Editor:
1. Click "Executions" (clock icon in left sidebar)
2. Find the failed execution when the 500 error occurred
3. Click to expand and see the detailed error

### Step 2: Test doPost Directly
Create a test function:
```javascript
function testDoPost() {
  const mockEvent = {
    postData: {
      contents: JSON.stringify({
        action: 'getData',
        email: 'ntimeben@gmail.com',
        sessionToken: 'test-token-here' // Get from localStorage after login
      })
    }
  };
  
  const result = doPost(mockEvent);
  Logger.log('Result: ' + result.getContent());
}
```

### Step 3: Check Browser Network Tab
1. Open Chrome DevTools (F12)
2. Go to Network tab
3. Clear network log
4. Try to access the dashboard
5. Look at the POST request that failed
6. Check the Response tab for actual error content

### Step 4: Verify Deployment Settings
1. Deploy → Manage deployments
2. Check that access is "Anyone"
3. Check that it executes as "Me"
4. Create a new version after any code changes

### Step 5: Clear Browser Data
```javascript
localStorage.removeItem('sessionToken');
localStorage.removeItem('userEmail');
```
Then try a fresh login.

---

## KNOWN ISSUES / LIMITATIONS

1. **Google Apps Script CORS**: `setHeaders()` on `ContentService.TextOutput` may not actually set headers. Google handles CORS internally for web apps.

2. **JSON Date Serialization**: Date objects in Google Sheets become JavaScript Date objects. When serialized to JSON, they become ISO strings. Frontend needs to handle this.

3. **Session Storage**: Sessions are stored in `PropertiesService.getUserProperties()`, which is tied to the script owner's account.

4. **Web App Execution Context**: Web app runs as "Me" (owner), but permissions may differ from editor execution.

---

## END OF DIAGNOSTIC EXPORT







