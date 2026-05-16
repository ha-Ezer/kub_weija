# KUB Weija / Kivah — see **LOCAL_DEV.md** for the Nest + Vite + Docker stack.

A complete, production-ready room rental management system with Google Sheets backend, automated notifications, and a beautiful modern UI.

## 📦 What's Included

This package contains everything you need to deploy a fully functional room management system:

### Files in This Package

1. **Code.gs** - Google Apps Script backend
   - Authentication system (multi-admin support)
   - CRUD operations
   - Automatic color coding
   - Email notification system
   - Daily triggers setup

2. **Login.html** - Login page
   - Modern gradient design
   - Email/password authentication
   - First-time password setup
   - Session management
   - Fully responsive

3. **Dashboard.html** - Main application
   - Statistics dashboard
   - Table view with search/filter
   - Calendar view with visual timeline
   - CRUD operations
   - Real-time updates
   - Responsive design

4. **SETUP_GUIDE.md** - Complete setup instructions
   - Step-by-step deployment
   - Configuration options
   - Troubleshooting tips
   - Best practices

5. **CURSOR_PROMPT.md** - Prompt for AI assistance
   - Use this in Cursor AI or Claude
   - Build similar systems
   - Customization guide
   - Advanced features

## ⚡ Quick Start

### 5-Minute Setup

1. **Open Your Google Sheet**
   ```
   https://docs.google.com/spreadsheets/d/1pn54895oOzWE7tK1t6e8Y7hgeJXmOPcYOrQJJsettEA/edit
   ```

2. **Open Apps Script**
   - Extensions → Apps Script

3. **Paste the Code**
   - Copy `Code.gs` → Paste into Code.gs
   - Add HTML file: `Login` → Copy `Login.html` → Paste
   - Add HTML file: `Dashboard` → Copy `Dashboard.html` → Paste

4. **Configure Admins**
   ```javascript
   ADMIN_EMAILS: [
     'your-email@example.com',
     'admin2@example.com',
   ]
   ```

5. **Initialize & Deploy**
   - Run `initializeSystem` function
   - Deploy → New deployment → Web app
   - Copy the URL and start using!

**Full setup details in `SETUP_GUIDE.md`**

## ✨ Features

### 🔐 Security
- Multi-admin email authentication
- Password hashing (SHA-256)
- Session management
- Secure backend API

### 📊 Dashboard
- Real-time statistics
- Color-coded status tracking
- Search and filter capabilities
- Two view modes (Table & Calendar)

### 🎨 Color Coding System
- **Green**: Safe (>3 months)
- **Yellow**: Attention (3 months)
- **Orange**: Warning (2 months)
- **Red**: Critical (≤1 month)

### 📧 Automated Emails
- Monthly notifications to all admins
- Categorized by urgency
- HTML formatted
- Configurable send day

### 📱 Responsive Design
- Works on desktop, tablet, mobile
- Touch-friendly interface
- Adaptive layouts
- Smooth animations

### ⚙️ CRUD Operations
- Add new rooms
- Edit existing rooms
- Delete with confirmation
- Inline actions

## 🎯 Use Cases

Perfect for:
- Property managers
- Landlords
- Real estate agencies
- University housing
- Co-working spaces
- Storage facilities
- Any rental management

## 📋 Requirements

- Google Account
- Google Sheet with proper structure
- Modern web browser
- Admin email addresses

## 🔧 Configuration

### Admin Emails
```javascript
ADMIN_EMAILS: [
  'ntimeben@gmail.com',
  // Add more emails here
]
```

### Notification Settings
```javascript
NOTIFICATION_DAY: 1, // Day of month (1-28)
```

### Sheet Configuration
```javascript
SHEET_ID: 'your-sheet-id',
SHEET_NAME: 'KUB Weija',
```

## 📊 Sheet Structure

Required columns (exact names):
1. Room No.
2. Tenant Name
3. Start/Renewal of Tenancy
4. End of Tenancy Aggrement
5. Total Amount Due (GHC)
6. Total Amount Paid (GHC)
7. Rent Balance (GHC)
8. Tel Number
9. ECG Meter No.
10. E-Mail
11. Link To Tenant Info
12. Notes

## 🎨 Design Highlights

- Modern gradient theme (purple/blue)
- Smooth animations and transitions
- Card-based layouts
- Floating action buttons
- Toast notifications
- Modal dialogs
- Loading states
- Empty states

## 🚀 Deployment

### Method 1: Google Apps Script (Recommended)
1. Follow `SETUP_GUIDE.md`
2. Deploy as Web App
3. Share URL with admins

### Method 2: GitHub Pages (Alternative)
- Static HTML can be hosted
- Requires CORS setup
- Limited by Google Apps Script CORS

## 📖 Documentation

- **SETUP_GUIDE.md**: Complete deployment guide
- **CURSOR_PROMPT.md**: AI assistant prompt for customization
- Inline code comments throughout
- JSDoc style documentation

## 🔄 Updates & Maintenance

### To Update Code
1. Edit in Apps Script
2. Save changes
3. Deploy → Manage deployments → New version

### To Update Admins
1. Edit ADMIN_EMAILS array
2. Save (no redeployment needed)

### Daily Maintenance
- Automatic color coding updates (2 AM)
- Automatic email checks (9 AM)
- No manual intervention needed

## 🐛 Troubleshooting

Common issues and solutions in `SETUP_GUIDE.md`:
- Login problems
- Data not loading
- Email not sending
- Color coding issues
- Authorization errors

## 💡 Tips

1. **Use Strong Passwords**: Each admin should use unique passwords
2. **Regular Backups**: Export sheet periodically
3. **Monitor Logs**: Check Apps Script execution logs
4. **Test Thoroughly**: Test all features after deployment
5. **Mobile Testing**: Check on actual mobile devices

## 🎓 Learning

This project demonstrates:
- Google Apps Script development
- Modern HTML/CSS/JavaScript
- Responsive web design
- Authentication systems
- CRUD operations
- Email automation
- Calendar algorithms
- State management
- Error handling
- User experience design

## 🔐 Security Notes

- Never share your deployment URL publicly
- Use strong passwords
- Regularly review admin list
- Monitor execution logs
- Keep backup of data
- Don't store sensitive data in plain text

## 📈 Future Enhancements

Ideas for expansion:
- SMS notifications (Twilio)
- Payment integration
- Document uploads (Google Drive)
- Tenant portal
- Mobile app
- Analytics dashboard
- Bulk operations
- Export to PDF/CSV
- Multi-property support
- Internationalization

## 🤝 Support

For questions or issues:
1. Check SETUP_GUIDE.md
2. Review code comments
3. Check browser console (F12)
4. Review Apps Script logs
5. Contact: ntimeben@gmail.com

## 📄 License

This project is provided as-is for educational and commercial use.

## 🙏 Acknowledgments

Built with:
- Google Apps Script
- Modern JavaScript (ES6+)
- CSS3 animations
- HTML5 semantic markup

## ✅ Testing Checklist

Before going live:
- [ ] Admin emails configured
- [ ] Sheet ID correct
- [ ] Test login with each admin
- [ ] Test add/edit/delete operations
- [ ] Test search and filters
- [ ] Test calendar view
- [ ] Test on mobile device
- [ ] Verify email notifications
- [ ] Check color coding
- [ ] Test error handling
- [ ] Review security settings

## 🎉 Get Started Now!

1. Open `SETUP_GUIDE.md`
2. Follow the steps
3. Start managing rooms in 5 minutes!

---

**Made with ❤️ for efficient room management**

For customization or similar projects, use the comprehensive prompt in `CURSOR_PROMPT.md` with Cursor AI or Claude.

