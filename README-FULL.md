# Inverta - Complete Accounting Platform with Authentication & Role-Based Access Control

A full-stack accounting application with React frontend, Node.js/PostgreSQL backend, complete authentication system, role-based permissions, and CSV import functionality.

![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)

## 🎯 **NEW FEATURES in v2.0**

### ✅ **Complete Authentication System**
- Email/password registration with validation
- Email verification workflow
- Password reset functionality
- OAuth support (Google & Microsoft) - ready for integration
- Secure JWT-based sessions
- Remember me functionality

### ✅ **Role-Based Access Control (RBAC)**
- 5 pre-defined roles: Admin, Manager, Accountant, Sales, Viewer
- 40+ granular permissions
- Custom permission assignment per user
- Admin dashboard for staff management
- Audit logging for all user actions

### ✅ **CSV Import System**
- Drag-and-drop file upload
- Support for 5 data types: Transactions, Invoices, Bills, Clients, Vendors
- Batch processing with error handling
- Import history and tracking
- Template and sample file downloads
- Real-time validation and feedback

### ✅ **Staff Management (Admin Only)**
- Add/edit/remove staff members
- Assign roles and custom permissions
- Track staff activity
- Department and title management
- Fine-grained access control

---

## 📦 **What's Included**

### **Frontend Components**
- **auth-page.jsx** - Complete login/register page with email validation
- **staff-management.jsx** - Admin interface for managing team members
- **csv-import.jsx** - Drag-and-drop CSV import with validation
- **accounting-app.jsx** - Main dashboard (transactions, invoices, reports)

### **Backend API**
- **routes/auth.js** - Authentication endpoints (login, register, verify, reset)
- **routes/admin.js** - Staff and permission management
- **routes/import.js** - CSV import processing
- **middleware/auth.js** - JWT verification and permission checking
- **server.js** - Main Express server with all routes

### **Database (19 Tables)**
- **Authentication**: users, user_sessions, audit_log
- **Authorization**: roles, permissions, role_permissions, user_roles, user_permissions
- **Staff**: staff table
- **Core**: clients, vendors, categories, transactions
- **Invoicing**: invoices, invoice_items, invoice_payments
- **Bills**: bills, bill_items, bill_payments
- **Supporting**: bank_accounts, tax_rates, recurring_transactions, attachments
- **Import**: csv_imports

---

## 🚀 **Quick Start**

### **1. Install Prerequisites**
- PostgreSQL 12+
- Node.js 14+
- npm or yarn

### **2. Extract and Setup**
```bash
unzip accountingpro-project.zip
cd accountingpro-project
```

### **3. Database Setup**
```bash
chmod +x setup-db.sh
./setup-db.sh
```

Or manually:
```bash
createdb accountingpro
psql -d accountingpro -f migrations/001_initial_setup.sql
psql -d accountingpro -f migrations/002_seed_data.sql
psql -d accountingpro -f migrations/003_authentication_and_rbac.sql
```

### **4. Configure Environment**
Edit `.env` file:
```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=accountingpro
DB_USER=postgres
DB_PASSWORD=your_secure_password  # CHANGE THIS

# Application
NODE_ENV=development
PORT=3000
JWT_SECRET=your_jwt_secret_minimum_32_characters  # CHANGE THIS
FRONTEND_URL=http://localhost:3000

# Email (Optional - for production)
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=your_sendgrid_api_key
```

### **5. Install Dependencies**
```bash
npm install
```

### **6. Start Server**
```bash
npm run dev  # Development with auto-reload
# or
npm start    # Production
```

---

## 👥 **Default Login Credentials**

### Admin Account
- **Email**: `admin@accountingpro.com`
- **Password**: `admin123`
- **Access**: Full system access

⚠️ **IMPORTANT**: Change these credentials immediately after first login!

---

## 🔐 **Security Features**

### Password Security
- Minimum 8 characters required
- Must contain uppercase, lowercase, number, and special character
- Bcrypt hashing with salt rounds
- Password reset with time-limited tokens

### Email Verification
- Account activation via email
- 24-hour verification window
- Resend verification option

### Session Management
- JWT tokens with 7-day expiration
- Session tracking in database
- IP address and user agent logging
- Logout invalidates all sessions

### Permission System
- Row-level security
- Permission inheritance from roles
- Custom permission overrides
- Real-time permission checking

---

## 📊 **User Roles**

| Role | Description | Default Permissions |
|------|-------------|---------------------|
| **Admin** | Full system access | All permissions |
| **Manager** | Manage most features | View/edit transactions, invoices, bills, clients, reports |
| **Accountant** | Financial management | Transactions, invoices, bills, reports, categories |
| **Sales** | Client & invoice focus | View/edit clients and invoices only |
| **Viewer** | Read-only access | View all data, no edit/delete |

### Permission Categories
- Dashboard
- Transactions (view, create, edit, delete)
- Invoices (view, create, edit, delete, send)
- Bills (view, create, edit, delete, pay)
- Clients (view, create, edit, delete)
- Vendors (view, create, edit, delete)
- Reports (view, export)
- Categories (view, create, edit, delete)
- Bank Accounts (view, create, edit, delete)
- CSV Import (import, view history)
- Staff Management (view, create, edit, delete, manage permissions) - Admin only
- Settings (view, edit)

---

## 📥 **CSV Import Guide**

### Supported Import Types

#### 1. Transactions
**Required columns**: `date`, `type`, `category`, `amount`, `description`, `payment_method`, `client_name`

**Example**:
```csv
date,type,category,amount,description,payment_method,client_name
2024-02-01,income,Service Revenue,2500.00,Web Development,bank_transfer,Acme Corp
2024-02-03,expense,Software,99.00,Adobe Subscription,credit_card,
```

#### 2. Invoices
**Required columns**: `invoice_number`, `client_name`, `date`, `due_date`, `amount`, `status`, `description`

#### 3. Bills
**Required columns**: `bill_number`, `vendor_name`, `date`, `due_date`, `amount`, `status`, `description`

#### 4. Clients
**Required columns**: `name`, `email`, `phone`, `company`, `address`, `city`, `state`, `zip_code`

#### 5. Vendors
**Required columns**: `name`, `email`, `phone`, `company`, `address`, `payment_terms`

### Import Process
1. Select import type
2. Download template or sample file
3. Fill in your data
4. Drag and drop CSV file
5. Review import results
6. Check import history

---

## 🛠️ **API Endpoints**

### Authentication
- `POST /api/auth/register` - Create new account
- `POST /api/auth/login` - Login
- `POST /api/auth/verify-email` - Verify email
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password` - Reset password
- `POST /api/auth/logout` - Logout
- `GET /api/auth/google` - Google OAuth (placeholder)
- `GET /api/auth/microsoft` - Microsoft OAuth (placeholder)

### Admin (Requires Admin Role)
- `GET /api/admin/staff` - List all staff
- `POST /api/admin/staff` - Create staff member
- `PUT /api/admin/staff/:id` - Update staff member
- `DELETE /api/admin/staff/:id` - Deactivate staff member
- `GET /api/admin/roles` - List all roles
- `GET /api/admin/permissions` - List all permissions
- `GET /api/admin/staff/:id/permissions` - Get staff permissions
- `GET /api/admin/audit-log` - View audit log

### CSV Import
- `POST /api/import/csv` - Upload and import CSV
- `GET /api/import/history` - Import history
- `GET /api/import/history/:id` - Import details

### Dashboard & Data
- `GET /api/dashboard` - Dashboard metrics
- `GET /api/transactions` - List transactions
- `POST /api/transactions` - Create transaction
- `GET /api/invoices` - List invoices
- `POST /api/invoices` - Create invoice
- `GET /api/clients` - List clients
- `POST /api/clients` - Create client
- `GET /api/categories` - List categories
- `GET /api/reports/profit-loss` - P&L report
- `GET /api/reports/monthly` - Monthly comparison

---

## 📁 **Project Structure**

```
accountingpro-project/
├── README.md                        # This file
├── QUICKSTART.md                    # Quick setup guide
├── DATABASE_README.md               # Database documentation
│
├── Frontend/
│   ├── auth-page.jsx               # Login/Register page
│   ├── staff-management.jsx        # Admin staff management
│   ├── csv-import.jsx              # CSV import interface
│   └── accounting-app.jsx          # Main dashboard
│
├── Backend/
│   ├── server.js                   # Main Express server
│   ├── package.json                # Dependencies
│   ├── middleware/
│   │   └── auth.js                 # Auth & permission middleware
│   ├── routes/
│   │   ├── auth.js                 # Authentication routes
│   │   ├── admin.js                # Admin routes
│   │   └── import.js               # CSV import routes
│   └── db/
│       ├── config.js               # Database connection
│       └── models.js               # Data models
│
├── Database/
│   ├── setup-db.sh                 # Setup script
│   ├── database-schema.sql         # Complete schema
│   └── migrations/
│       ├── 001_initial_setup.sql
│       ├── 002_seed_data.sql
│       └── 003_authentication_and_rbac.sql
│
└── .env                            # Configuration
```

---

## 🔧 **Configuration**

### Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DB_HOST` | PostgreSQL host | localhost |
| `DB_PORT` | PostgreSQL port | 5432 |
| `DB_NAME` | Database name | accountingpro |
| `DB_USER` | Database user | postgres |
| `DB_PASSWORD` | Database password | your_password |
| `JWT_SECRET` | JWT signing key (min 32 chars) | generate_random_string_here |
| `NODE_ENV` | Environment | development/production |
| `PORT` | Server port | 3000 |
| `FRONTEND_URL` | Frontend URL | http://localhost:3000 |

---

## 🧪 **Testing**

### Test Authentication
```bash
# Register new user
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!@#","merchantName":"John Doe"}'

# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@accountingpro.com","password":"admin123"}'
```

### Test Protected Routes
```bash
# Get dashboard (with token)
curl http://localhost:3000/api/dashboard \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get staff list (admin only)
curl http://localhost:3000/api/admin/staff \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"
```

---

## 🚨 **Production Checklist**

Before deploying to production:

- [ ] Change default admin password
- [ ] Generate secure JWT_SECRET (32+ characters)
- [ ] Update database password
- [ ] Enable HTTPS/SSL
- [ ] Configure email service (SendGrid, AWS SES, etc.)
- [ ] Set up Google OAuth credentials
- [ ] Set up Microsoft OAuth credentials
- [ ] Configure CORS for production domain
- [ ] Set up error monitoring (Sentry, etc.)
- [ ] Enable rate limiting
- [ ] Set up automated backups
- [ ] Configure firewall rules
- [ ] Review and update security headers
- [ ] Set up logging and monitoring
- [ ] Test all authentication flows
- [ ] Test permission system thoroughly

---

## 📚 **Documentation**

- **Quick Start**: See [QUICKSTART.md](QUICKSTART.md)
- **Database Schema**: See [DATABASE_README.md](DATABASE_README.md)
- **API Reference**: See server.js and route files

---

## 🐛 **Troubleshooting**

### Cannot login
- Verify email is verified in database
- Check password hash in database
- Ensure JWT_SECRET is set in .env
- Check server logs for errors

### Permission denied errors
- Verify user has correct role assigned
- Check user_roles table
- Review user_all_permissions view
- Ensure migrations ran successfully

### CSV import fails
- Check file encoding (must be UTF-8)
- Verify column names match exactly
- Check for required fields
- Review import error log in database

### Email not sending
- Email functionality is placeholder by default
- Integrate SendGrid, AWS SES, or similar
- Update sendEmail function in routes/auth.js

---

## 🎓 **Learning Resources**

- **JWT Authentication**: https://jwt.io/
- **bcrypt**: https://github.com/kelektiv/node.bcrypt.js
- **Role-Based Access Control**: https://en.wikipedia.org/wiki/Role-based_access_control
- **PostgreSQL**: https://www.postgresql.org/docs/
- **Express.js**: https://expressjs.com/
- **React**: https://react.dev/

---

## 📄 **License**

MIT License - See LICENSE file for details

---

## 🙏 **Acknowledgments**

Built with:
- React + Tailwind CSS
- Node.js + Express
- PostgreSQL
- JWT + bcrypt
- Multer + csv-parser
- Lucide Icons

---

**Version 2.0.0** | Last Updated: February 2024

**NEW**: Authentication, RBAC, CSV Import, Staff Management
