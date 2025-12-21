# 🤖 Cursor AI / Claude Prompt for KUB Weija System

Use this comprehensive prompt with Cursor AI, Claude, or similar AI coding assistants to customize, extend, or build similar systems.

---

## 🎯 Main Prompt

```
I need to build/customize a Room Rental Management System similar to the KUB Weija system. 
The system should have the following architecture and features:

## System Architecture

### Backend (Google Apps Script)
- Multi-admin email-based authentication with password hashing (SHA-256)
- Session management with token-based verification
- CRUD operations for room/tenant data
- Automatic color coding based on date thresholds
- Email notification system with HTML formatting
- Daily automated triggers for maintenance tasks
- RESTful API endpoints (doGet/doPost)

### Frontend (HTML/CSS/JavaScript)
- Modern responsive design with gradient themes
- Login page with first-time password setup
- Dashboard with real-time statistics
- Table view with search and filter capabilities
- Calendar/timeline view for visual representation
- Modal forms for add/edit operations
- Toast notifications for user feedback
- Loading states and empty states
- Mobile-responsive design

### Data Structure (Google Sheets)
- Configurable column mapping
- Auto-generated status and calculation columns
- Date-based calculations for remaining days
- Color coding applied to rows

## Key Features Needed

### Authentication
- Email/password authentication
- First-time password setup flow
- Session token management
- Multi-admin support

### Dashboard Features
- Statistics cards (total, by status categories)
- Search across all fields
- Filter by status/date ranges
- Two view modes: Table and Calendar
- Real-time data updates

### CRUD Operations
- Add new records with validation
- Edit existing records inline
- Delete with confirmation
- Bulk operations (optional enhancement)

### Color Coding System
- Automatic status calculation based on date thresholds
- Color-coded rows (Green/Yellow/Orange/Red)
- Status categories: Safe, Attention, Warning, Critical
- Configurable thresholds in months

### Email Notifications
- Monthly automated reports
- HTML formatted emails
- Categorized by urgency
- Sent to all admins

### Responsive Design
- Mobile-first approach
- Touch-friendly interface
- Adaptive layouts for different screen sizes
- Smooth animations and transitions

## Technical Requirements

### Google Apps Script Configuration
- Config object for easy customization
- Sheet ID and name configuration
- Admin email list
- Column name mapping
- Notification settings
- Color threshold configuration

### Security
- Password hashing (SHA-256)
- Session token generation
- API endpoint authorization
- Input validation

### Performance
- Efficient data loading
- Minimal API calls
- Client-side filtering and sorting
- Optimized rendering

## Customization Points

When building/customizing, I may need to:
1. Change data structure (different columns)
2. Modify color coding thresholds
3. Add new features (payment tracking, document uploads, etc.)
4. Integrate with external APIs
5. Customize email templates
6. Add new views or reports
7. Modify authentication flow
8. Add multi-property support
9. Implement role-based permissions
10. Add export/import functionality

## Code Style Guidelines

- Modern JavaScript (ES6+)
- Semantic HTML5
- CSS3 with flexbox/grid
- Clean, commented code
- Error handling throughout
- User-friendly error messages
- Accessibility considerations
- Browser compatibility (modern browsers)

Please help me [SPECIFIC TASK - e.g., "add payment tracking", "customize email templates", "add SMS notifications", etc.]
```

---

## 📋 Specific Use Case Prompts

### Prompt 1: Adding Payment Tracking

```
I want to enhance the KUB Weija system to track individual payments. 
Please help me:

1. Add payment history columns to the Google Sheet structure
2. Create a payment log table that links to each room
3. Add a "Record Payment" button and modal form in the dashboard
4. Display payment history in the room details
5. Calculate and update rent balance automatically
6. Add payment date, amount, payment method, and receipt number fields
7. Generate a payment receipt (optional - can be PDF or HTML)
```

### Prompt 2: Adding Document Management

```
I need to integrate document storage for tenant agreements and documents. 
Please help me:

1. Add Google Drive integration to store documents
2. Create a "Documents" section in the room edit modal
3. Allow file uploads from the dashboard
4. Display links to uploaded documents
5. Organize documents by room number in Google Drive folders
6. Add document type categorization (lease agreement, ID, receipts, etc.)
```

### Prompt 3: Adding SMS Notifications

```
I want to add SMS notifications using Twilio API. Please help me:

1. Integrate Twilio API into the Google Apps Script backend
2. Add SMS notification function similar to email notifications
3. Send SMS alerts for critical rooms (≤1 month remaining)
4. Add SMS configuration to the CONFIG object
5. Create a UI toggle for SMS preferences per tenant
6. Add SMS sending logs for tracking
```

### Prompt 4: Creating Tenant Portal

```
I want to create a separate tenant-facing portal where tenants can:
1. View their room information
2. See their payment history
3. Make payment requests (integration with payment gateway)
4. Submit maintenance requests
5. Update their contact information
6. Download receipts and documents

Please help me create a tenant login system and dashboard separate from the admin dashboard.
```

### Prompt 5: Adding Analytics Dashboard

```
I need to add analytics and reporting features:
1. Revenue charts (monthly/yearly)
2. Occupancy rate calculations
3. Average rent per room
4. Payment collection rate
5. Expiring contracts timeline
6. Export reports to PDF/CSV
7. Generate printable reports

Please help me build a comprehensive analytics page with charts using a charting library.
```

### Prompt 6: Multi-Property Support

```
I manage multiple properties. Please help me:
1. Add property selection dropdown
2. Support multiple Google Sheets (one per property)
3. Aggregate statistics across all properties
4. Property-specific admin access
5. Unified dashboard with property filter
6. Property management settings
```

### Prompt 7: Customizing Email Templates

```
I want to customize the email notification templates:
1. Add company branding/logo
2. Include property images
3. Create different templates for different status levels
4. Add personalized greetings
5. Include action buttons (view dashboard, contact tenant)
6. Make templates responsive for email clients
7. Add unsubscribe options (optional)
```

### Prompt 8: Adding Bulk Operations

```
I need bulk operation features:
1. Bulk status updates
2. Bulk email sending
3. Bulk data export
4. Bulk room creation (upload CSV)
5. Bulk payment recording
6. Select multiple rooms with checkboxes
7. Bulk actions toolbar
```

---

## 🔧 Modification Prompts

### Change Color Thresholds

```
In the KUB Weija system, I want to change the color coding thresholds:
- Safe: currently >3 months, change to >6 months
- Attention: currently 3 months, change to 4-6 months  
- Warning: currently 2 months, change to 2-3 months
- Critical: currently ≤1 month, change to <2 months

Please update the COLOR_THRESHOLDS in Code.gs and ensure the logic works correctly.
```

### Add New Column

```
I want to add a new column "Deposit Amount" to the KUB Weija system:
1. Add to Google Sheet structure
2. Add to CONFIG.COLUMNS in Code.gs
3. Add input field to add/edit modal in Dashboard.html
4. Include in table and calendar views
5. Add to statistics if relevant
```

### Customize Styling

```
I want to change the theme of the KUB Weija dashboard:
- Change gradient from purple/blue to green/teal
- Update button styles to be more rounded
- Change font to [specific font]
- Modify card shadows and spacing
- Update color scheme throughout

Please update all CSS files accordingly.
```

---

## 🐛 Debugging Prompts

### Fix Login Issues

```
I'm experiencing login issues in the KUB Weija system:
- Users can't set passwords on first login
- Session tokens expire immediately
- "Unauthorized" errors appear randomly
- Password reset functionality needed

Please help me debug and fix these authentication issues.
```

### Performance Optimization

```
The KUB Weija dashboard is slow when loading large datasets (100+ rooms):
- Initial load takes too long
- Filtering is laggy
- Calendar view doesn't render smoothly
- Statistics take time to calculate

Please help me optimize the performance with:
- Data pagination
- Lazy loading
- Client-side caching
- Optimized rendering
```

---

## 🆕 Feature Addition Prompts

### Add Calendar Integration

```
I want to add Google Calendar integration:
1. Create calendar events for lease end dates
2. Send calendar invites to admins
3. Sync renewal dates automatically
4. Display calendar events in the dashboard
5. Allow editing events from the dashboard
```

### Add Automated Reminders

```
I need automated reminder system:
1. Email reminders at 90, 60, 30, and 7 days before lease end
2. Different reminder templates for each stage
3. Reminder history tracking
4. Admin dashboard to view sent reminders
5. Ability to customize reminder timing
```

### Add Payment Gateway Integration

```
I want to integrate a payment gateway (Paystack/Stripe):
1. Add "Pay Online" button for each room
2. Process payments through gateway
3. Update rent balance automatically after payment
4. Send payment confirmation emails
5. Track payment transactions
6. Generate payment receipts
```

---

## 📚 Learning & Understanding Prompts

### Explain Authentication Flow

```
Can you explain how the authentication system works in the KUB Weija system?
Include:
- How passwords are hashed and stored
- Session token generation and validation
- First-time password setup flow
- Security considerations
```

### Explain Color Coding Algorithm

```
Please explain the color coding system in detail:
- How days remaining are calculated
- How status categories are determined
- How colors are applied
- What happens when dates are invalid
- How to modify thresholds
```

---

## 🎨 UI/UX Enhancement Prompts

### Improve Mobile Experience

```
The mobile experience needs improvement:
1. Larger touch targets for buttons
2. Swipe gestures for navigation
3. Bottom navigation bar
4. Simplified forms for mobile
5. Pull-to-refresh functionality
6. Mobile-optimized calendar view

Please enhance the mobile UI/UX.
```

### Add Dark Mode

```
I want to add a dark mode toggle to the dashboard:
1. Toggle button in header
2. Dark theme CSS variables
3. Persist preference in localStorage
4. Smooth theme transitions
5. Accessible color contrasts
```

---

## 🔐 Security Enhancement Prompts

### Add Two-Factor Authentication

```
I want to add 2FA to the KUB Weija system:
1. Generate QR codes for Google Authenticator
2. Require 2FA code on login
3. Backup codes for recovery
4. Admin settings to enable/disable 2FA
5. Email verification as alternative
```

### Implement Audit Logging

```
I need an audit log system to track:
1. All login attempts (successful and failed)
2. All CRUD operations (who, what, when)
3. Configuration changes
4. Export audit logs
5. View audit log in dashboard
```

---

## 📊 Reporting Prompts

### Generate Custom Reports

```
I need a custom report generator:
1. Select date ranges
2. Filter by status, property, etc.
3. Include/exclude specific columns
4. Export to PDF with formatting
5. Email reports automatically
6. Schedule recurring reports
```

### Create Financial Dashboard

```
I want a dedicated financial dashboard showing:
1. Monthly revenue trends
2. Outstanding balances by status
3. Payment collection rates
4. Top-paying tenants
5. Financial forecasts
6. Export financial summaries
```

---

## 💡 Tips for Using These Prompts

1. **Be Specific**: Include exact requirements and constraints
2. **Provide Context**: Mention the existing codebase structure
3. **Ask for Explanations**: Request code comments and documentation
4. **Request Testing**: Ask for testing instructions
5. **Security First**: Always ask about security implications
6. **Mobile Consideration**: Request mobile responsiveness checks

## 🎯 Example Complete Customization Request

```
I'm customizing the KUB Weija system for a commercial office space rental business. 
I need the following changes:

1. Change terminology:
   - "Room" → "Office"
   - "Tenant" → "Client"
   - Update all UI text accordingly

2. Add new fields:
   - Office size (sq ft)
   - Parking spaces included
   - Amenities checklist
   - Floor number

3. Modify color coding:
   - Add "Premium" status for offices >12 months remaining
   - Change critical threshold to 45 days instead of 30

4. Add features:
   - Office photo gallery
   - Virtual tour links
   - Availability calendar for viewings

5. Customize emails:
   - Add company logo
   - Include office specifications
   - Professional formatting

Please provide:
- Updated code with all changes
- Migration guide for existing data
- Testing checklist
- Deployment steps
```

---

**Remember**: Always test changes in a development environment before deploying to production!

