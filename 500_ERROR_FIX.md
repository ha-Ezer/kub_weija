# 🔧 Fixing 500 Internal Server Error

## What the 500 Error Means

A 500 error means the Google Apps Script backend encountered an error while processing your request. This is different from CORS errors - it's a server-side issue.

## Common Causes & Solutions

### 1. ✅ Sheet Access Issues (Most Common)

**Problem:** Script can't access the Google Sheet

**Solutions:**

1. **Check Sheet ID**
   - Open your Google Sheet
   - Look at the URL: `https://docs.google.com/spreadsheets/d/[SHEET_ID]/edit`
   - Copy the `[SHEET_ID]` part
   - In `Code.gs`, verify `CONFIG.SHEET_ID` matches exactly

2. **Check Sheet Name**
   - Open your Google Sheet
   - Look at the tab name at the bottom (e.g., "KUB Weija")
   - In `Code.gs`, verify `CONFIG.SHEET_NAME` matches exactly (case-sensitive)
   - Available sheet names are shown in error messages if wrong

3. **Check Permissions**
   - The script needs permission to access the sheet
   - Make sure the Google account running the script has access to the sheet
   - Share the sheet with the script owner if needed

### 2. ✅ Authorization Issues

**Problem:** Script hasn't been authorized to access Sheets

**Solution:**
1. In Apps Script editor, run any function (e.g., `initializeSystem`)
2. Authorize the script when prompted
3. Grant all requested permissions

### 3. ✅ Sheet Structure Issues

**Problem:** Sheet is empty or missing headers

**Solution:**
1. Ensure your sheet has a header row (Row 1)
2. Verify required column names match exactly:
   - Room No.
   - Tenant Name
   - Start/Renewal of Tenancy
   - End of Tenancy Aggrement
   - (etc.)

### 4. ✅ Empty Sheet

**Problem:** Sheet exists but has no data

**Solution:**
- This is OK! The system will return empty data
- The error handling now handles this gracefully

## 🔍 How to Debug

### Step 1: Check Apps Script Execution Logs

1. **Open Apps Script Editor**
2. **Click "Executions" (clock icon)** in left sidebar
3. **Look for recent executions**
4. **Click on failed execution**
5. **Read the error message**

The logs will show exactly what went wrong.

### Step 2: Test Individual Functions

Run these functions manually to test:

1. **Test Sheet Access:**
   ```javascript
   function testSheetAccess() {
     try {
       const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
       Logger.log('Spreadsheet opened successfully');
       const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
       Logger.log('Sheet found: ' + sheet.getName());
       Logger.log('Last row: ' + sheet.getLastRow());
       return 'Success!';
     } catch (error) {
       Logger.log('Error: ' + error.toString());
       return 'Error: ' + error.toString();
     }
   }
   ```

2. **Run it:**
   - Select `testSheetAccess` from function dropdown
   - Click Run
   - Check View → Logs for results

### Step 3: Verify CONFIG Settings

In `Code.gs`, check:
```javascript
const CONFIG = {
  SHEET_ID: '1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA', // Verify this
  SHEET_NAME: 'KUB Weija', // Verify this matches your tab name exactly
  ADMIN_EMAILS: [
    'ntimeben@gmail.com', // Verify this
  ],
};
```

## 📋 Quick Fix Checklist

- [ ] Sheet ID in CONFIG matches URL
- [ ] Sheet name in CONFIG matches tab name exactly (case-sensitive)
- [ ] Script has been authorized (run `initializeSystem` once)
- [ ] Sheet is shared with script owner
- [ ] Sheet has at least a header row
- [ ] Check Apps Script execution logs for specific error

## ✅ What I Fixed

I've added comprehensive error handling to:

1. **`getSpreadsheet()`** - Better error messages for sheet access
2. **`getDataSheet()`** - Lists available sheets if name is wrong
3. **`getAllData()`** - Handles empty sheets gracefully
4. **`getData()`** - Better error handling and logging
5. **`doPost()`** - User-friendly error messages

All functions now:
- Catch errors properly
- Log errors for debugging
- Return helpful error messages
- Handle edge cases (empty sheets, missing data, etc.)

## 🚀 Next Steps

1. **Save all files** in Apps Script editor
2. **Check the execution logs** to see the specific error
3. **Verify CONFIG settings** match your sheet
4. **Run `testSheetAccess()`** function to diagnose
5. **Redeploy** if you changed CONFIG settings

## 💡 Getting Help

If errors persist:
1. Check Apps Script execution logs (View → Logs)
2. Copy the exact error message
3. Verify CONFIG.SHEET_ID and CONFIG.SHEET_NAME
4. Ensure the sheet exists and is accessible
5. Try running `initializeSystem` function again

The improved error messages will now tell you exactly what's wrong!

