# 🚀 KUB Weija Room Rental Management System - Setup Guide

Complete step-by-step guide to deploy and configure your room rental management system.

## 📋 Prerequisites

Before you begin, make sure you have:

- ✅ A Google Account
- ✅ Access to the Google Sheet (ID: `1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA`)
- ✅ Admin email addresses ready
- ✅ Modern web browser (Chrome, Firefox, Safari, Edge)

## 📝 Step 1: Prepare Your Google Sheet

### 1.1 Open Your Google Sheet

Navigate to your Google Sheet:
```
https://docs.google.com/spreadsheets/d/1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA/edit
```

### 1.2 Verify Column Structure

Ensure your sheet has these exact column names in the first row:

| Column Name | Required | Notes |
|------------|----------|-------|
| Room No. | ✅ Yes | Unique room identifier |
| Tenant Name | ✅ Yes | Name of tenant |
| Start/Renewal of Tenancy | ✅ Yes | Start date of tenancy |
| End of Tenancy Aggrement | ✅ Yes | End date (used for color coding) |
| Total Amount Due (GHC) | No | Monetary amount |
| Total Amount Paid (GHC) | No | Payment tracking |
| Rent Balance (GHC) | No | Outstanding balance |
| Tel Number | No | Contact information |
| ECG Meter No. | No | Utility meter number |
| E-Mail | No | Tenant email |
| Link To Tenant Info | No | URL to additional info |
| Notes | No | Additional notes |

**Note:** The system will automatically add `Status` and `Days Remaining` columns during initialization.

### 1.3 Sample Data Format

| Room No. | Tenant Name | Start/Renewal of Tenancy | End of Tenancy Aggrement | ... |
|----------|-------------|-------------------------|-------------------------|-----|
| 101 | John Doe | 2024-01-01 | 2024-12-31 | ... |
| 102 | Jane Smith | 2024-02-01 | 2025-01-31 | ... |

## 🔧 Step 2: Set Up Google Apps Script

### 2.1 Open Apps Script Editor

1. In your Google Sheet, click **Extensions** → **Apps Script**
2. A new tab will open with the Apps Script editor

### 2.2 Add Code Files

#### Add Code.gs

1. In the Apps Script editor, you should see `Code.gs` by default
2. Delete any existing code
3. Copy the entire contents of `Code.gs` from this package
4. Paste into the editor

#### Add Login.html

1. Click the **+** button next to "Files"
2. Select **HTML**
3. Name it `Login` (exactly, case-sensitive)
4. Copy the entire contents of `Login.html` from this package
5. Paste into the editor

#### Add Dashboard.html

1. Click the **+** button again
2. Select **HTML**
3. Name it `Dashboard` (exactly, case-sensitive)
4. Copy the entire contents of `Dashboard.html` from this package
5. Paste into the editor

### 2.3 Configure Settings

In `Code.gs`, locate the `CONFIG` object and update:

```javascript
const CONFIG = {
  // Update with your admin email addresses
  ADMIN_EMAILS: [
    'ntimeben@gmail.com',
    'admin2@example.com', // Add more as needed
  ],
  
  // Verify your Sheet ID (extract from URL)
  SHEET_ID: '1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA',
  
  // Verify sheet name matches your sheet tab name
  SHEET_NAME: 'KUB Weija',
  
  // Optional: Change notification day (1-28)
  NOTIFICATION_DAY: 1, // Sends emails on the 1st of each month
};
```

**Important:**
- Add all admin email addresses to `ADMIN_EMAILS`
- Ensure emails match Google account emails exactly
- Verify `SHEET_ID` matches your sheet's ID
- Verify `SHEET_NAME` matches your sheet tab name exactly

### 2.4 Save All Files

1. Click **File** → **Save** (or press `Ctrl+S` / `Cmd+S`)
2. Give your project a name: "KUB Weija Management System"
3. Click **OK**

## ⚙️ Step 3: Initialize the System

### 3.1 Run Initialization Function

1. In the Apps Script editor, click on the function dropdown (top toolbar)
2. Select `initializeSystem`
3. Click the **Run** button (▶️)
4. You may see an authorization prompt - click **Review Permissions**
5. Select your Google account
6. Click **Advanced** → **Go to [Project Name] (unsafe)**
7. Click **Allow**

**What this does:**
- Adds `Status` and `Days Remaining` columns if missing
- Sets up automatic daily triggers
- Updates color coding for all rows

### 3.2 Verify Initialization

1. Go back to your Google Sheet
2. Check that `Status` and `Days Remaining` columns were added
3. Verify rows are color-coded

## 🚀 Step 4: Deploy as Web App

### 4.1 Create Deployment

1. In Apps Script editor, click **Deploy** → **New deployment**
2. Click the gear icon (⚙️) next to "Select type"
3. Choose **Web app**

### 4.2 Configure Deployment Settings

Fill in the deployment settings:

- **Description:** `Initial deployment` (or any description)
- **Execute as:** `Me (your-email@gmail.com)`
- **Who has access:** 
  - For testing: `Only myself`
  - For production with multiple admins: `Anyone with Google account` (recommended)
  - **Important:** Do NOT use "Anyone" unless you want public access
- **Web app URL:** (will be generated after deployment)

**Note:** The "Who has access" setting affects CORS behavior. If you get CORS errors, try changing this setting and redeploying.

### 4.3 Deploy

1. Click **Deploy**
2. You may need to authorize the app again - click **Authorize access**
3. Complete the authorization process
4. Copy the **Web app URL** - you'll need this!

### 4.4 Test the Deployment

1. Open the Web app URL in a new browser tab
2. You should see the Login page
3. Try logging in with an admin email

## 🔐 Step 5: First-Time Login Setup

### 5.1 Access the Login Page

1. Open your Web app URL
2. You'll see the login form

### 5.2 Set Password

Since this is the first time, you'll need to set a password:

1. Enter your admin email address
2. Enter a password
3. If the system detects no password is set, you'll see "Set Password" button
4. Click **Set Password**
5. Wait for confirmation
6. Now you can login with your email and password

### 5.3 Login

1. Enter your email
2. Enter your password
3. Click **Login**
4. You should be redirected to the Dashboard

## ✅ Step 6: Verify Everything Works

### 6.1 Test Dashboard

- [ ] Statistics cards display correctly
- [ ] Room data loads in table view
- [ ] Search functionality works
- [ ] Status filters work
- [ ] Calendar view displays correctly

### 6.2 Test CRUD Operations

- [ ] Add a new room
- [ ] Edit an existing room
- [ ] Delete a room (with confirmation)
- [ ] Verify changes reflect in Google Sheet

### 6.3 Test Color Coding

- [ ] Rows are color-coded based on end date
- [ ] Status column shows correct status
- [ ] Days Remaining column shows correct count

### 6.4 Test Responsive Design

- [ ] Open on mobile device
- [ ] Test on tablet
- [ ] Verify all features work on different screen sizes

## 🔔 Step 7: Configure Email Notifications

### 7.1 Verify Notification Settings

In `Code.gs`, check:
```javascript
NOTIFICATION_DAY: 1, // Change this to your preferred day (1-28)
```

### 7.2 Test Email Notifications (Optional)

1. In Apps Script editor, select `sendNotificationEmail` function
2. Click **Run**
3. Check your email inbox
4. You should receive a formatted email with room statuses

**Note:** Automatic emails are sent on the configured day each month at 9 AM.

## 🔒 Step 8: Security Settings (Optional)

### 8.1 Change Deployment Access

If you want to share with other admins:

1. Go to **Deploy** → **Manage deployments**
2. Click the pencil icon (✏️) next to your deployment
3. Change **Who has access** to:
   - `Anyone` (for public access - not recommended)
   - `Anyone with Google account` (recommended for trusted users)
4. Click **Update**

### 8.2 Best Practices

- ✅ Use strong, unique passwords for each admin
- ✅ Regularly review admin email list
- ✅ Keep your deployment URL private
- ✅ Regularly backup your Google Sheet
- ✅ Monitor Apps Script execution logs

## 🐛 Troubleshooting

### Problem: "Unauthorized email" error

**Solution:**
- Verify the email is in `ADMIN_EMAILS` array in `Code.gs`
- Ensure email matches Google account email exactly
- Case-sensitive - check spelling

### Problem: Data not loading

**Solution:**
- Check Sheet ID is correct in `CONFIG.SHEET_ID`
- Verify Sheet name matches `CONFIG.SHEET_NAME` exactly
- Check that you have edit access to the sheet
- Review Apps Script execution logs (View → Execution log)

### Problem: Login page shows but can't login

**Solution:**
- Ensure you've set a password (first-time setup)
- Check browser console for errors (F12)
- Verify session is not expired (try logging out and back in)
- Clear browser cache and cookies

### Problem: CORS error or 405 Method Not Allowed

**Solution:**
- **Redeploy the web app** - this is CRITICAL after code changes
  1. Go to Deploy → Manage deployments
  2. Click Edit (pencil icon)  
  3. Create new version
  4. Click Deploy
  5. Copy the NEW Web App URL
- Change "Who has access" setting:
  - Try `Anyone with Google account` instead of `Only myself`
  - Redeploy after changing
- Ensure you're accessing via the deployed Web App URL:
  - URL should look like: `https://script.google.com/macros/s/.../exec`
  - NOT the Apps Script editor preview URL
  - If you see `/dev` in URL, use the deployed URL instead
- Clear browser cache and cookies (or use incognito/private window)
- Verify all code files are saved before deploying:
  - Code.gs
  - Login.html  
  - Dashboard.html
- After redeploying, wait 1-2 minutes for changes to propagate
- Try accessing the URL in a new incognito/private browser window

**Important Notes:**
- The 405 error usually means the deployment is outdated or the URL is wrong
- The "exec" endpoint in the URL is correct - don't change it
- If errors persist after redeploying, check Apps Script execution logs for detailed errors

### Problem: Color coding not working

**Solution:**
- Run `initializeSystem` function again
- Verify end dates are in correct date format
- Check that `Status` and `Days Remaining` columns exist
- Run `updateColorCoding` function manually to test

### Problem: Email notifications not sending

**Solution:**
- Check that triggers are set up (Run `setupDailyTriggers`)
- Verify `NOTIFICATION_DAY` is between 1-28
- Check Apps Script execution logs for errors
- Ensure you've authorized email sending permissions

### Problem: "Script function not found" error

**Solution:**
- Verify all function names match exactly (case-sensitive)
- Check that `Code.gs` is saved properly
- Try redeploying the web app
- Clear browser cache

### Problem: Modal forms not working

**Solution:**
- Check browser console for JavaScript errors (F12)
- Ensure all HTML files are saved correctly
- Verify you're using a modern browser
- Check that `scriptUrl` is correct in HTML files

## 📊 Advanced Configuration

### Change Color Thresholds

In `Code.gs`, modify:
```javascript
COLOR_THRESHOLDS: {
  SAFE: 3,      // Green: >3 months
  ATTENTION: 3, // Yellow: 3 months
  WARNING: 2,   // Orange: 2 months
  CRITICAL: 1   // Red: ≤1 month
}
```

### Customize Email Format

Edit the `sendNotificationEmail` function in `Code.gs` to customize email HTML.

### Add More Columns

1. Add column to Google Sheet
2. Add column name to `CONFIG.COLUMNS` in `Code.gs`
3. Add input field to modal form in `Dashboard.html`

## 🔄 Updating the System

### Update Code

1. Make changes in Apps Script editor
2. Click **Save**
3. Go to **Deploy** → **Manage deployments**
4. Click **Edit** (pencil icon)
5. Create new version
6. Click **Deploy**

### Add New Admins

1. Edit `ADMIN_EMAILS` array in `Code.gs`
2. Click **Save**
3. New admin can now set password and login
4. No redeployment needed!

## 📱 Mobile Access

The system is fully responsive and works on:
- ✅ iPhone/iPad (Safari)
- ✅ Android phones/tablets (Chrome)
- ✅ Desktop browsers
- ✅ Tablet devices

Simply open the Web app URL on any device.

## 🆘 Getting Help

If you encounter issues:

1. Check this guide's troubleshooting section
2. Review Apps Script execution logs
3. Check browser console (F12) for errors
4. Verify all configuration settings
5. Ensure all files are saved correctly

## ✅ Deployment Checklist

Before going live, verify:

- [ ] Admin emails configured correctly
- [ ] Sheet ID and name are correct
- [ ] `initializeSystem` function has been run
- [ ] Web app is deployed and accessible
- [ ] All admins can login successfully
- [ ] CRUD operations work correctly
- [ ] Color coding is working
- [ ] Search and filters work
- [ ] Calendar view displays correctly
- [ ] Mobile responsive design works
- [ ] Email notifications configured (optional)
- [ ] Regular backups scheduled (Google Sheet export)

## 🎉 You're All Set!

Your KUB Weija Room Rental Management System is now ready to use!

**Next Steps:**
1. Start adding rooms
2. Train your team on using the system
3. Set up regular backups
4. Monitor the system regularly

---

**Need more help?** Check the `CURSOR_PROMPT.md` for customization guidance or review the inline code comments.

