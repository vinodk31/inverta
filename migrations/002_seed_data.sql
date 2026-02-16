-- Migration: 002_seed_data.sql
-- Description: Add default categories, sample data, and admin user
-- Date: 2024-02-06

BEGIN;

-- Create default admin user
-- Password: admin123 (CHANGE THIS IN PRODUCTION!)
INSERT INTO users (email, password_hash, merchant_name, business_name, is_admin, email_verified, oauth_provider)
VALUES (
  'admin@accountingpro.com',
  '$2b$10$YPHnZfEVKQDKvJ6XZZcRs.hGqZzKKkWqw1p5hYTJJLPOr9qKzVYKm',
  'System Administrator',
  'AccountingPro',
  true,
  true,
  'local'
);

-- Get the admin user ID for references
DO $$
DECLARE
  admin_id INTEGER;
BEGIN
  SELECT id INTO admin_id FROM users WHERE email = 'admin@accountingpro.com';
  
  -- Assign Admin role to admin user
  INSERT INTO user_roles (user_id, role_id)
  SELECT admin_id, id FROM roles WHERE name = 'Admin' LIMIT 1;
END $$;

-- Insert default system categories for Income (user_id 1 = admin)
INSERT INTO categories (user_id, name, type, is_system, description) VALUES
(1, 'Service Revenue', 'income', true, 'Revenue from services provided'),
(1, 'Product Sales', 'income', true, 'Revenue from product sales'),
(1, 'Consulting', 'income', true, 'Revenue from consulting services'),
(1, 'Interest Income', 'income', true, 'Interest earned on accounts'),
(1, 'Other Income', 'income', true, 'Miscellaneous income');

-- Insert default system categories for Expenses
INSERT INTO categories (user_id, name, type, is_system, description) VALUES
(1, 'Office Supplies', 'expense', true, 'Office supplies and equipment'),
(1, 'Software', 'expense', true, 'Software subscriptions and licenses'),
(1, 'Marketing', 'expense', true, 'Marketing and advertising expenses'),
(1, 'Utilities', 'expense', true, 'Utilities and internet'),
(1, 'Rent', 'expense', true, 'Office or workspace rent'),
(1, 'Salaries', 'expense', true, 'Employee salaries and wages'),
(1, 'Professional Services', 'expense', true, 'Legal, accounting, consulting'),
(1, 'Travel', 'expense', true, 'Business travel expenses'),
(1, 'Meals & Entertainment', 'expense', true, 'Business meals and entertainment'),
(1, 'Insurance', 'expense', true, 'Business insurance'),
(1, 'Taxes', 'expense', true, 'Business taxes'),
(1, 'Bank Fees', 'expense', true, 'Banking and payment processing fees'),
(1, 'Depreciation', 'expense', true, 'Asset depreciation'),
(1, 'Other Expenses', 'expense', true, 'Miscellaneous expenses');

-- Insert default system categories for Assets
INSERT INTO categories (user_id, name, type, is_system, description) VALUES
(1, 'Cash', 'asset', true, 'Cash on hand'),
(1, 'Bank Accounts', 'asset', true, 'Bank account balances'),
(1, 'Accounts Receivable', 'asset', true, 'Money owed by customers'),
(1, 'Equipment', 'asset', true, 'Business equipment'),
(1, 'Inventory', 'asset', true, 'Product inventory');

-- Insert default system categories for Liabilities
INSERT INTO categories (user_id, name, type, is_system, description) VALUES
(1, 'Accounts Payable', 'liability', true, 'Money owed to vendors'),
(1, 'Credit Cards', 'liability', true, 'Credit card balances'),
(1, 'Loans', 'liability', true, 'Business loans');

-- Insert sample clients
INSERT INTO clients (user_id, name, email, phone, company, address, city, state, zip_code, country) VALUES
(1, 'Acme Corp', 'contact@acmecorp.com', '555-0101', 'Acme Corporation', '123 Business St', 'New York', 'NY', '10001', 'USA'),
(1, 'Tech Startup Inc', 'info@techstartup.com', '555-0102', 'Tech Startup Inc', '456 Innovation Ave', 'San Francisco', 'CA', '94102', 'USA'),
(1, 'Global Solutions', 'billing@globalsolutions.com', '555-0103', 'Global Solutions LLC', '789 Enterprise Blvd', 'Austin', 'TX', '78701', 'USA');

-- Insert sample vendors
INSERT INTO vendors (user_id, name, email, phone, company, payment_terms) VALUES
(1, 'Office Depot', 'billing@officedepot.com', '555-0201', 'Office Depot', 'Net 30'),
(1, 'Adobe Systems', 'billing@adobe.com', '555-0202', 'Adobe Inc', 'Immediate'),
(1, 'AWS', 'billing@aws.amazon.com', '555-0203', 'Amazon Web Services', 'Net 15');

-- Insert sample transactions
INSERT INTO transactions (user_id, transaction_date, type, category_id, client_id, amount, description, payment_method) VALUES
(1, '2024-02-01', 'income', 1, 1, 2500.00, 'Web Development Project', 'bank_transfer'),
(1, '2024-02-03', 'expense', 7, NULL, 99.00, 'Adobe Creative Cloud Subscription', 'credit_card'),
(1, '2024-02-05', 'income', 3, 2, 1800.00, 'Business Consultation Services', 'check'),
(1, '2024-02-06', 'expense', 6, NULL, 234.00, 'Office Furniture Purchase', 'credit_card');

-- Insert sample invoices
INSERT INTO invoices (user_id, client_id, invoice_number, invoice_date, due_date, status, subtotal, total_amount, balance_due) VALUES
(1, 1, 'INV-001', '2024-02-01', '2024-03-01', 'paid', 2500.00, 2500.00, 0.00),
(1, 2, 'INV-002', '2024-02-05', '2024-03-05', 'pending', 1800.00, 1800.00, 1800.00),
(1, 3, 'INV-003', '2024-02-10', '2024-03-10', 'pending', 3200.00, 3200.00, 3200.00);

-- Insert invoice line items
INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, amount, category_id) VALUES
(1, 'Website Development', 1, 2500.00, 2500.00, 1),
(2, 'Business Consulting - 6 hours', 6, 300.00, 1800.00, 3),
(3, 'Software Development Sprint', 1, 3200.00, 3200.00, 1);

-- Insert sample bank accounts
INSERT INTO bank_accounts (user_id, account_name, account_type, bank_name, balance) VALUES
(1, 'Business Checking', 'checking', 'Chase Bank', 15000.00),
(1, 'Savings Account', 'savings', 'Chase Bank', 25000.00),
(1, 'Business Credit Card', 'credit_card', 'American Express', -1500.00);

-- Insert sample tax rates
INSERT INTO tax_rates (user_id, name, rate, is_default) VALUES
(1, 'Sales Tax (8.5%)', 8.5, true),
(1, 'VAT (20%)', 20.0, false);

COMMIT;
