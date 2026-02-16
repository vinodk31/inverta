# AccountingPro - Database Documentation

## Overview
This is a comprehensive PostgreSQL database schema for a QuickBooks-like accounting application. The schema supports multi-user functionality with complete accounting features.

## Database Tables

### Core Tables

#### **users**
Stores business/user account information.
- Primary authentication and business profile data
- Supports multi-currency (default USD)
- Each user has their own isolated data set

**Key fields:**
- `id`: Unique user identifier
- `email`: Login email (unique)
- `business_name`: Company/business name
- `currency`: Default currency for transactions

---

#### **clients**
Customer/client management.
- Stores all customer information
- Links to invoices and income transactions
- Tracks client balances via the `client_balances` view

**Key fields:**
- `user_id`: Owner of this client record
- `name`: Client name
- `company`: Client company name
- `is_active`: Soft delete flag

**Used for:**
- Generating invoices
- Tracking accounts receivable
- Customer relationship management

---

#### **vendors**
Supplier/vendor management for expenses.
- Similar to clients but for expenses
- Tracks payment terms
- Links to bills and expense transactions

**Key fields:**
- `payment_terms`: Net 30, Net 15, etc.
- `tax_id`: Vendor's tax ID for reporting

**Used for:**
- Managing bills payable
- Expense tracking
- Vendor relationship management

---

### Financial Tables

#### **categories**
Chart of Accounts - categorization system.
- Supports 5 account types: income, expense, asset, liability, equity
- Hierarchical structure via `parent_id`
- System categories (pre-defined) + user custom categories

**Account Types:**
- **Income**: Revenue sources (Service Revenue, Product Sales, etc.)
- **Expense**: Business costs (Rent, Utilities, Salaries, etc.)
- **Asset**: What you own (Cash, Equipment, Accounts Receivable)
- **Liability**: What you owe (Loans, Credit Cards, Accounts Payable)
- **Equity**: Owner's stake in the business

**Used for:**
- Categorizing all transactions
- Financial reporting (P&L, Balance Sheet)
- Tax preparation

---

#### **transactions**
Core transaction ledger - all money in/out.
- Records every financial transaction
- Can be standalone or linked to invoices/bills
- Supports recurring transactions

**Key fields:**
- `type`: 'income' or 'expense'
- `transaction_date`: When transaction occurred
- `amount`: Transaction amount
- `payment_method`: cash, check, card, bank_transfer, etc.
- `invoice_id`: Links to invoice if applicable
- `receipt_url`: Stores receipt/attachment

**Used for:**
- Daily bookkeeping
- Cash flow tracking
- Financial reports
- Bank reconciliation

---

#### **invoices**
Customer invoices and accounts receivable.
- Complete invoice lifecycle management
- Automatic status updates (draft → sent → pending → paid/overdue)
- Supports tax, discounts, partial payments

**Key fields:**
- `invoice_number`: Unique invoice identifier (e.g., INV-001)
- `status`: draft, sent, pending, paid, overdue, cancelled
- `subtotal`: Before tax/discount
- `total_amount`: Final amount
- `balance_due`: Remaining unpaid amount
- `amount_paid`: How much has been paid

**Workflow:**
1. Create invoice (status: draft)
2. Send to client (status: sent → pending)
3. Receive payment (status: paid)
4. If overdue, auto-updates to overdue

---

#### **invoice_items**
Line items for each invoice.
- Each invoice can have multiple line items
- Calculates amount as quantity × unit_price
- Ordered by `order_index`

**Used for:**
- Detailed invoice breakdowns
- Service/product descriptions
- Revenue categorization

---

#### **invoice_payments**
Tracks payments received for invoices.
- Supports partial payments
- Links to transaction record
- Updates invoice `balance_due` automatically

---

#### **bills**
Vendor bills and accounts payable.
- Mirror of invoices but for money you owe
- Tracks due dates and payment status
- Links to vendors

**Used for:**
- Managing what you owe to vendors
- Expense tracking
- Cash flow planning

---

#### **bill_items** & **bill_payments**
Similar to invoice_items and invoice_payments but for bills.

---

### Supporting Tables

#### **bank_accounts**
Bank account and cash management.
- Track multiple bank accounts
- Monitor balances
- Supports checking, savings, credit cards, cash

**Used for:**
- Bank reconciliation
- Cash management
- Multi-account tracking

---

#### **tax_rates**
Tax rate definitions.
- Pre-defined tax rates (sales tax, VAT, etc.)
- Apply to invoices and bills
- Can set default rate

---

#### **recurring_transactions**
Template for recurring transactions.
- Auto-generate regular transactions
- Supports various frequencies (daily, weekly, monthly, quarterly, yearly)
- Tracks next occurrence date

**Examples:**
- Monthly rent payment
- Quarterly subscription
- Annual insurance

---

#### **attachments**
File attachments for any entity.
- Generic attachment system
- Links to any record type via `entity_type` and `entity_id`
- Stores file metadata and URL

**Supported entities:**
- Invoices
- Bills
- Transactions
- Clients
- Vendors

---

### Views (Pre-computed Queries)

#### **client_balances**
Real-time client outstanding balances.
- Shows how much each client owes
- Counts pending/overdue invoices
- Used in client list display

---

#### **monthly_summary**
Monthly income/expense aggregation.
- Groups transactions by month and type
- Quick overview of monthly performance
- Used for trend analysis

---

#### **overdue_invoices**
All overdue invoices with client details.
- Automatically includes days overdue
- Shows client contact info
- Critical for collections

---

## Database Features

### Triggers
- **Auto-update timestamps**: `updated_at` automatically updates on record changes
- **Invoice status automation**: Automatically updates invoice status based on payments and due dates

### Indexes
Optimized for common queries:
- User lookups (email)
- Transaction filtering (date, type, category)
- Client/vendor searches (name, email)
- Invoice lookups (number, status, date)

### Constraints
- Foreign key relationships ensure data integrity
- Check constraints enforce valid values (e.g., transaction type must be 'income' or 'expense')
- Unique constraints prevent duplicates (e.g., invoice numbers)

---

## Common Query Patterns

### Get Financial Summary
```sql
SELECT 
  SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
  SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expenses
FROM transactions
WHERE user_id = 1 AND transaction_date BETWEEN '2024-01-01' AND '2024-12-31';
```

### Get Client Outstanding Balance
```sql
SELECT * FROM client_balances WHERE user_id = 1;
```

### Get Overdue Invoices
```sql
SELECT * FROM overdue_invoices WHERE user_id = 1;
```

### Profit & Loss by Category
```sql
SELECT 
  c.name as category,
  c.type,
  SUM(t.amount) as total
FROM transactions t
JOIN categories c ON t.category_id = c.id
WHERE t.user_id = 1
GROUP BY c.name, c.type
ORDER BY c.type, total DESC;
```

---

## Setup Instructions

### 1. Prerequisites
- PostgreSQL 12 or higher
- Node.js 14+ (if using the Node.js backend)

### 2. Database Setup
```bash
# Make setup script executable
chmod +x setup-db.sh

# Run setup
./setup-db.sh
```

### 3. Manual Setup (Alternative)
```bash
# Create database
createdb accountingpro

# Run migrations
psql -d accountingpro -f migrations/001_initial_setup.sql
psql -d accountingpro -f migrations/002_seed_data.sql
```

### 4. Configuration
Update `.env` file with your database credentials:
```
DB_HOST=localhost
DB_PORT=5432
DB_NAME=accountingpro
DB_USER=postgres
DB_PASSWORD=your_password
```

---

## Future Enhancements

Potential tables/features to add:
- **employees**: Staff management and payroll
- **time_tracking**: Billable hours tracking
- **projects**: Project-based accounting
- **inventory**: Product inventory management
- **budgets**: Budget vs actual tracking
- **journal_entries**: Manual accounting entries
- **audit_log**: Track all database changes
- **reports_cache**: Cache complex report results
- **tax_filings**: Tax return tracking
- **purchase_orders**: PO management

---

## Data Relationships Diagram

```
users
  ├── clients
  │     └── invoices
  │           ├── invoice_items
  │           └── invoice_payments
  │                 └── transactions
  ├── vendors
  │     └── bills
  │           ├── bill_items
  │           └── bill_payments
  │                 └── transactions
  ├── categories
  │     └── transactions
  ├── bank_accounts
  ├── tax_rates
  └── recurring_transactions
```

---

## License
MIT

## Support
For questions or issues, please open a GitHub issue.
