# 🔧 CORS & 405 Error Troubleshooting Guide

## Current Error Analysis

You're seeing:
- **CORS error** on fetch requests
- **405 Method Not Allowed** on preflight (OPTIONS) requests

This indicates that either:
1. The deployment URL is incorrect
2. The deployment hasn't been updated after code changes
3. The deployment permissions are wrong
4. The browser is using a cached/old version

## ✅ Step-by-Step Fix

### Step 1: Verify Deployment Settings

1. **Open Apps Script Editor**
2. **Go to Deploy → Manage deployments**
3. **Click Edit (pencil icon)** on your deployment
4. **Verify these settings:**
   - **Execute as:** `Me (your-email@gmail.com)`
   - **Who has access:** `Anyone with Google account` (try this if currently set to "Only myself")
5. **Click "New version"** checkbox
6. **Click Deploy**
7. **Copy the NEW Web App URL** - it should look like:
   ```
   https://script.google.com/macros/s/[SCRIPT_ID]/exec
   ```

### Step 2: Clear All Caches

**In Browser:**
1. Open DevTools (F12)
2. Right-click the refresh button
3. Select "Empty Cache and Hard Reload"
   
**Or use Incognito/Private Window:**
- Open a new incognito/private window
- Navigate to your deployment URL
- Test login there

### Step 3: Verify the URL

**Check the URL in browser console:**
1. Open DevTools (F12)
2. Go to Console tab
3. You should see: `Script URL: https://script.google.com/macros/s/.../exec`
4. Verify it matches your deployment URL exactly

### Step 4: Test with Direct API Call

**In Browser Console, run:**
```javascript
fetch('YOUR_DEPLOYMENT_URL', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({action: 'authenticate', email: 'test@test.com', password: 'test'})
})
.then(r => r.json())
.then(console.log)
.catch(console.error);
```

Replace `YOUR_DEPLOYMENT_URL` with your actual deployment URL.

**Expected Result:**
- Should return JSON with `{success: false, message: "Unauthorized email"}` or similar
- Should NOT return CORS error
- Should NOT return 405 error

### Step 5: Check Apps Script Execution Logs

1. **In Apps Script Editor:**
   - Click "Executions" (clock icon) in left sidebar
   - Look for recent executions
   - Check for any errors in the logs

2. **If you see errors:**
   - Click on the error
   - Read the error message
   - Fix the issue in code
   - Redeploy

## 🔍 Common Issues & Solutions

### Issue 1: URL Mismatch

**Symptom:** CORS errors even after redeploying

**Solution:**
- The URL in your HTML must match the deployment URL exactly
- Current code uses `window.location.href` to ensure same-origin
- Check browser console for the actual URL being used

### Issue 2: Deployment Not Updated

**Symptom:** Still getting 405 errors after code changes

**Solution:**
- **MUST create a NEW VERSION when deploying**
- Old deployments don't get updated code automatically
- Always check "New version" checkbox when deploying

### Issue 3: Test Mode vs Production

**Symptom:** Works in one mode but not the other

**Solution:**
- `/dev` URLs are for testing in Apps Script editor
- `/exec` URLs are for deployed web apps
- Always use the `/exec` URL from deployment
- Don't test with the Apps Script editor preview

### Issue 4: Browser Cache

**Symptom:** Old errors persist even after fixes

**Solution:**
- Hard refresh (Ctrl+Shift+R or Cmd+Shift+R)
- Clear browser cache
- Use incognito/private window
- Clear localStorage: `localStorage.clear()` in console

### Issue 5: Deployment Permissions

**Symptom:** Works for you but not others (or vice versa)

**Solution:**
- Change "Who has access" to `Anyone with Google account`
- Redeploy after changing
- Each deployment version has its own permissions

## 📋 Pre-Deployment Checklist

Before deploying, verify:

- [ ] All files saved (Code.gs, Login.html, Dashboard.html)
- [ ] No syntax errors (check Apps Script editor for red underlines)
- [ ] Deployment settings correct (Execute as: Me, Access: Anyone with Google account)
- [ ] "New version" checkbox checked when deploying
- [ ] New deployment URL copied

## 🧪 Testing After Deployment

1. **Open deployment URL in new incognito window**
2. **Open DevTools (F12)**
3. **Check Console tab:**
   - Should see: `Script URL: [your-url]/exec`
   - Should NOT see CORS errors
   - Should NOT see 405 errors

4. **Check Network tab:**
   - Click on "exec" requests
   - Status should be 200 (or appropriate status)
   - Should NOT see "CORS error" or "405"

5. **Try logging in:**
   - Enter admin email
   - Enter password
   - Click Login
   - Should redirect to dashboard or show appropriate error

## 🚨 If Errors Persist

### Debug Information to Collect

1. **Browser Console Screenshot:**
   - All errors visible
   - Network tab showing failed requests

2. **Apps Script Execution Log:**
   - View → Executions
   - Screenshot of recent executions

3. **Deployment URL:**
   - Copy the exact URL from Deploy → Manage deployments

4. **Browser Information:**
   - Browser name and version
   - Operating system

### Manual Testing

**Test OPTIONS endpoint directly:**
```bash
curl -X OPTIONS "YOUR_DEPLOYMENT_URL" \
  -H "Origin: https://script.google.com" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type" \
  -v
```

Should return CORS headers, not 405.

## 💡 Key Points

1. **Always create NEW VERSION when deploying** - this is critical!
2. **Use the deployment URL from Deploy → Manage deployments** - not the editor preview
3. **URL must end with `/exec`** - this is the correct endpoint
4. **CORS headers are in the code** - make sure you've saved and redeployed
5. **Clear browser cache** - old code can cause issues

## ✅ Success Indicators

You'll know it's working when:
- ✅ No CORS errors in console
- ✅ No 405 errors in network tab
- ✅ Login requests return proper JSON responses
- ✅ Status codes are 200 (or appropriate error codes like 401)
- ✅ Can successfully authenticate and access dashboard

---

**Still having issues?** Check the Apps Script execution logs for detailed server-side errors.

