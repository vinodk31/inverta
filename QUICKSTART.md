# AccountingPro - Quick Start Guide

## 🚀 Getting Started

This guide will help you set up AccountingPro with PostgreSQL database connectivity.

---

## 📋 Prerequisites

Before you begin, ensure you have:

- **PostgreSQL 12+** installed and running
- **Node.js 14+** installed
- **npm** or **yarn** package manager
- Basic knowledge of command line

---

## 🛠️ Installation Steps

### Step 1: Install PostgreSQL

If you don't have PostgreSQL installed:

**macOS (using Homebrew):**
```bash
brew install postgresql
brew services start postgresql
```

**Ubuntu/Debian:**
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

**Windows:**
Download from https://www.postgresql.org/download/windows/

### Step 2: Setup Database

Run the automated setup script:

```bash
# Make script executable
chmod +x setup-db.sh

# Run setup (will prompt for database details)
./setup-db.sh
```

**Or manually:**

```bash
# Create database
createdb accountingpro

# Run migrations
psql -d accountingpro -f migrations/001_initial_setup.sql
psql -d accountingpro -f migrations/002_seed_data.sql
```

### Step 3: Configure Environment

Edit the `.env` file created by the setup script:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=accountingpro
DB_USER=postgres
DB_PASSWORD=your_actual_password_here  # ⚠️ CHANGE THIS

# Application Configuration
NODE_ENV=development
PORT=3000
JWT_SECRET=change_this_to_random_string  # ⚠️ CHANGE THIS

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

### Step 4: Install Node Dependencies

```bash
npm install
```

### Step 5: Start the Backend Server

```bash
# Development mode (with auto-restart)
npm run dev

# Or production mode
npm start
```

You should see:
```
╔═══════════════════════════════════════════╗
║   AccountingPro API Server Started       ║
╚═══════════════════════════════════════════╝

🚀 Server running on port 3000
```

---

## 🧪 Test the API

### Using curl:

```bash
# Health check
curl http://localhost:3000/api/health

# Get dashboard data
curl http://localhost:3000/api/dashboard

# Get all transactions
curl http://localhost:3000/api/transactions

# Get all clients
curl http://localhost:3000/api/clients
```

### Using a browser:

Open http://localhost:3000/api/health in your browser.

---

## 📊 Database Structure

### Main Tables Created:

1. **users** - User accounts and business info
2. **clients** - Customer/client management
3. **vendors** - Supplier/vendor management
4. **categories** - Chart of accounts (income/expense categories)
5. **transactions** - All financial transactions
6. **invoices** - Customer invoices
7. **invoice_items** - Invoice line items
8. **invoice_payments** - Payment tracking
9. **bills** - Vendor bills
10. **bill_items** - Bill line items
11. **bill_payments** - Bill payment tracking
12. **bank_accounts** - Bank account management
13. **tax_rates** - Tax rate definitions
14. **recurring_transactions** - Recurring transaction templates
15. **attachments** - File attachments

### Sample Data Included:

- **3 clients**: Acme Corp, Tech Startup Inc, Global Solutions
- **3 vendors**: Office Depot, Adobe Systems, AWS
- **4 transactions**: 2 income, 2 expense
- **3 invoices**: Various statuses (paid, pending)
- **Default categories**: Standard income/expense categories
- **1 demo user**: demo@accountingpro.com

---

## 🔌 Connecting the Frontend

Update your React frontend to connect to the API:

```javascript
// In your React app
const API_BASE_URL = 'http://localhost:3000/api';

// Fetch dashboard data
const fetchDashboard = async () => {
  const response = await fetch(`${API_BASE_URL}/dashboard`);
  const data = await response.json();
  return data.data;
};

// Create transaction
const createTransaction = async (transactionData) => {
  const response = await fetch(`${API_BASE_URL}/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(transactionData)
  });
  return await response.json();
};
```

---

## 📁 Project Structure

```
accountingpro/
├── db/
│   ├── config.js          # Database connection
│   └── models.js          # Data models and queries
├── migrations/
│   ├── 001_initial_setup.sql
│   └── 002_seed_data.sql
├── server.js              # Express API server
├── package.json           # Node dependencies
├── .env                   # Environment config
├── setup-db.sh           # Database setup script
├── DATABASE_README.md     # Database documentation
└── accounting-app.jsx     # React frontend

```

---

## 🔍 Common Issues & Solutions

### Issue: "Connection refused to PostgreSQL"

**Solution:**
```bash
# Check if PostgreSQL is running
pg_isready

# If not running:
# macOS
brew services start postgresql

# Ubuntu
sudo systemctl start postgresql
```

### Issue: "Permission denied for database"

**Solution:**
```bash
# Grant permissions
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE accountingpro TO your_user;"
```

### Issue: "relation does not exist"

**Solution:**
```bash
# Re-run migrations
psql -d accountingpro -f migrations/001_initial_setup.sql
```

---

## 🔐 Security Notes

**Before deploying to production:**

1. ✅ Change `DB_PASSWORD` in `.env`
2. ✅ Change `JWT_SECRET` to a random string
3. ✅ Implement proper JWT authentication (currently using demo user)
4. ✅ Add input validation and sanitization
5. ✅ Enable HTTPS
6. ✅ Set up proper user authentication/registration
7. ✅ Add rate limiting
8. ✅ Use environment-specific configs

---

## 📚 API Endpoints Reference

### Dashboard
- `GET /api/dashboard` - Get all dashboard metrics

### Transactions
- `GET /api/transactions` - List all transactions
- `POST /api/transactions` - Create new transaction
- `GET /api/transactions/summary` - Get financial summary

### Invoices
- `GET /api/invoices` - List all invoices
- `GET /api/invoices/:id` - Get invoice details
- `POST /api/invoices` - Create new invoice
- `GET /api/invoices/outstanding/total` - Get total outstanding

### Clients
- `GET /api/clients` - List all clients
- `POST /api/clients` - Create new client
- `PUT /api/clients/:id` - Update client

### Categories
- `GET /api/categories` - List all categories
- `POST /api/categories` - Create new category

### Reports
- `GET /api/reports/profit-loss` - Profit & Loss report
- `GET /api/reports/monthly` - Monthly comparison

---

## 🎯 Next Steps

Now that your database is connected:

1. **Integrate the React frontend** with the API endpoints
2. **Add authentication** - JWT tokens, login/register
3. **File uploads** - For receipts and attachments
4. **PDF generation** - For invoices and reports
5. **Email notifications** - For invoice reminders
6. **Advanced features** - See DATABASE_README.md for ideas

---

## 📖 Additional Resources

- **Database Schema**: See `DATABASE_README.md`
- **SQL Files**: Check `migrations/` folder
- **API Code**: Review `server.js` and `db/models.js`

---

## 💡 Tips

- Use **Postman** or **Insomnia** for API testing
- Check **PostgreSQL logs** if queries are slow
- Use `psql` command line to explore data:
  ```bash
  psql -d accountingpro
  \dt              # List all tables
  \d+ tablename    # Describe table structure
  SELECT * FROM clients LIMIT 5;
  ```

---

## 🆘 Need Help?

If you encounter issues:
1. Check the PostgreSQL logs
2. Verify `.env` configuration
3. Ensure all migrations ran successfully
4. Check Node.js console for errors

---

## ✅ Verification Checklist

Before moving forward, verify:

- [ ] PostgreSQL is installed and running
- [ ] Database `accountingpro` exists
- [ ] All migrations completed successfully
- [ ] `.env` file is configured
- [ ] Node dependencies installed
- [ ] Server starts without errors
- [ ] API endpoints respond correctly
- [ ] Sample data is visible in database

---

**You're all set! Happy coding! 🎉**
