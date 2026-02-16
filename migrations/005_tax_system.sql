-- Migration: 005_tax_system.sql
-- Description: Add comprehensive tax calculation and reporting system
-- Date: 2024-02-06

BEGIN;

-- ============================================
-- TAX CONFIGURATION TABLES
-- ============================================

-- Tax jurisdictions (Federal, State, Local)
CREATE TABLE tax_jurisdictions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('federal', 'state', 'local', 'county', 'city')),
    code VARCHAR(50), -- e.g., 'US', 'CA', 'NYC'
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tax types and rates by jurisdiction
CREATE TABLE tax_types (
    id SERIAL PRIMARY KEY,
    jurisdiction_id INTEGER REFERENCES tax_jurisdictions(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL, -- e.g., 'Income Tax', 'Sales Tax', 'Self-Employment Tax'
    code VARCHAR(50) NOT NULL, -- e.g., 'FED_INCOME', 'STATE_SALES'
    type VARCHAR(50) NOT NULL CHECK (type IN ('income', 'sales', 'payroll', 'property', 'excise', 'other')),
    rate_type VARCHAR(50) CHECK (rate_type IN ('percentage', 'flat', 'bracketed')),
    default_rate DECIMAL(10, 4), -- Percentage or flat amount
    is_deductible BOOLEAN DEFAULT false,
    filing_frequency VARCHAR(50), -- 'monthly', 'quarterly', 'annually'
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tax brackets (for progressive income tax)
CREATE TABLE tax_brackets (
    id SERIAL PRIMARY KEY,
    tax_type_id INTEGER REFERENCES tax_types(id) ON DELETE CASCADE,
    min_income DECIMAL(15, 2) NOT NULL,
    max_income DECIMAL(15, 2), -- NULL for highest bracket
    rate DECIMAL(10, 4) NOT NULL,
    filing_status VARCHAR(50), -- 'single', 'married_joint', 'married_separate', 'head_of_household'
    tax_year INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- TAX TRANSACTIONS AND CALCULATIONS
-- ============================================

-- Tax calculations for transactions
CREATE TABLE transaction_taxes (
    id SERIAL PRIMARY KEY,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE CASCADE,
    tax_type_id INTEGER REFERENCES tax_types(id) ON DELETE SET NULL,
    tax_jurisdiction_id INTEGER REFERENCES tax_jurisdictions(id) ON DELETE SET NULL,
    taxable_amount DECIMAL(15, 2) NOT NULL,
    tax_rate DECIMAL(10, 4) NOT NULL,
    tax_amount DECIMAL(15, 2) NOT NULL,
    is_included BOOLEAN DEFAULT false, -- Tax included in price vs added on top
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tax calculations for invoices
CREATE TABLE invoice_taxes (
    id SERIAL PRIMARY KEY,
    invoice_id INTEGER REFERENCES invoices(id) ON DELETE CASCADE,
    tax_type_id INTEGER REFERENCES tax_types(id) ON DELETE SET NULL,
    tax_jurisdiction_id INTEGER REFERENCES tax_jurisdictions(id) ON DELETE SET NULL,
    taxable_amount DECIMAL(15, 2) NOT NULL,
    tax_rate DECIMAL(10, 4) NOT NULL,
    tax_amount DECIMAL(15, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- TAX FILINGS AND RETURNS
-- ============================================

-- Tax filing periods
CREATE TABLE tax_filing_periods (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    tax_type_id INTEGER REFERENCES tax_types(id) ON DELETE CASCADE,
    period_type VARCHAR(50) NOT NULL CHECK (period_type IN ('monthly', 'quarterly', 'annually')),
    tax_year INTEGER NOT NULL,
    period_number INTEGER, -- e.g., Q1, Q2, Month 1, etc.
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    due_date DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'filed', 'paid', 'overdue')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tax returns/filings
CREATE TABLE tax_filings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    filing_period_id INTEGER REFERENCES tax_filing_periods(id) ON DELETE SET NULL,
    tax_type_id INTEGER REFERENCES tax_types(id) ON DELETE CASCADE,
    filing_type VARCHAR(100), -- '1040', '1099', 'W2', 'Sales Tax Return', etc.
    tax_year INTEGER NOT NULL,
    gross_income DECIMAL(15, 2),
    total_deductions DECIMAL(15, 2),
    taxable_income DECIMAL(15, 2),
    tax_calculated DECIMAL(15, 2),
    tax_withheld DECIMAL(15, 2),
    tax_paid DECIMAL(15, 2),
    tax_owed DECIMAL(15, 2),
    refund_due DECIMAL(15, 2),
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'filed', 'accepted', 'rejected', 'amended')),
    filed_date DATE,
    confirmation_number VARCHAR(100),
    filing_method VARCHAR(50), -- 'e-file', 'mail', 'in_person'
    notes TEXT,
    attachment_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tax payments made
CREATE TABLE tax_payments (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    tax_filing_id INTEGER REFERENCES tax_filings(id) ON DELETE SET NULL,
    tax_type_id INTEGER REFERENCES tax_types(id) ON DELETE CASCADE,
    payment_date DATE NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    payment_method VARCHAR(50),
    reference_number VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- TAX DEDUCTIONS AND CREDITS
-- ============================================

-- Deduction categories
CREATE TABLE deduction_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    category_type VARCHAR(50) CHECK (category_type IN ('above_line', 'itemized', 'standard', 'business')),
    max_amount DECIMAL(15, 2), -- Annual limit if applicable
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User deductions
CREATE TABLE tax_deductions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    deduction_category_id INTEGER REFERENCES deduction_categories(id) ON DELETE SET NULL,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    tax_year INTEGER NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    description TEXT,
    documentation_url TEXT,
    is_verified BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tax credits
CREATE TABLE tax_credits (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50),
    credit_type VARCHAR(50), -- 'refundable', 'non_refundable'
    tax_year INTEGER NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    description TEXT,
    is_verified BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- TAX FORMS AND DOCUMENTS
-- ============================================

-- 1099/W2 forms for contractors/employees
CREATE TABLE tax_forms_1099 (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    recipient_type VARCHAR(50) CHECK (recipient_type IN ('contractor', 'vendor', 'employee')),
    recipient_id INTEGER, -- Could reference vendors or a separate contractors table
    recipient_name VARCHAR(255) NOT NULL,
    recipient_ssn_ein VARCHAR(20),
    recipient_address TEXT,
    tax_year INTEGER NOT NULL,
    form_type VARCHAR(50) NOT NULL, -- '1099-NEC', '1099-MISC', '1099-INT', etc.
    box_1_amount DECIMAL(15, 2), -- Nonemployee compensation
    box_2_amount DECIMAL(15, 2),
    box_3_amount DECIMAL(15, 2),
    box_4_amount DECIMAL(15, 2), -- Federal income tax withheld
    total_amount DECIMAL(15, 2) NOT NULL,
    is_sent BOOLEAN DEFAULT false,
    sent_date DATE,
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'sent', 'filed')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_tax_jurisdictions_user_id ON tax_jurisdictions(user_id);
CREATE INDEX idx_tax_types_jurisdiction_id ON tax_types(jurisdiction_id);
CREATE INDEX idx_tax_brackets_tax_type_id ON tax_brackets(tax_type_id);
CREATE INDEX idx_transaction_taxes_transaction_id ON transaction_taxes(transaction_id);
CREATE INDEX idx_invoice_taxes_invoice_id ON invoice_taxes(invoice_id);
CREATE INDEX idx_tax_filing_periods_user_id ON tax_filing_periods(user_id);
CREATE INDEX idx_tax_filing_periods_status ON tax_filing_periods(status);
CREATE INDEX idx_tax_filings_user_id ON tax_filings(user_id);
CREATE INDEX idx_tax_filings_tax_year ON tax_filings(tax_year);
CREATE INDEX idx_tax_filings_status ON tax_filings(status);
CREATE INDEX idx_tax_payments_user_id ON tax_payments(user_id);
CREATE INDEX idx_tax_deductions_user_id ON tax_deductions(user_id);
CREATE INDEX idx_tax_deductions_tax_year ON tax_deductions(tax_year);
CREATE INDEX idx_tax_credits_user_id ON tax_credits(user_id);
CREATE INDEX idx_tax_forms_1099_user_id ON tax_forms_1099(user_id);
CREATE INDEX idx_tax_forms_1099_tax_year ON tax_forms_1099(tax_year);

-- ============================================
-- TRIGGERS
-- ============================================

CREATE TRIGGER update_tax_filing_periods_updated_at BEFORE UPDATE ON tax_filing_periods
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tax_filings_updated_at BEFORE UPDATE ON tax_filings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tax_forms_1099_updated_at BEFORE UPDATE ON tax_forms_1099
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- SEED DEFAULT TAX DATA (US-based)
-- ============================================

-- Federal jurisdiction
INSERT INTO tax_jurisdictions (user_id, name, type, code) 
VALUES (1, 'United States Federal', 'federal', 'US');

-- Federal Income Tax
INSERT INTO tax_types (jurisdiction_id, name, code, type, rate_type, filing_frequency)
SELECT id, 'Federal Income Tax', 'FED_INCOME', 'income', 'bracketed', 'annually'
FROM tax_jurisdictions WHERE code = 'US' LIMIT 1;

-- 2024 Federal Tax Brackets (Single filers)
INSERT INTO tax_brackets (tax_type_id, min_income, max_income, rate, filing_status, tax_year)
SELECT id, 0, 11600, 10.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME'
UNION ALL
SELECT id, 11600, 47150, 12.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME'
UNION ALL
SELECT id, 47150, 100525, 22.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME'
UNION ALL
SELECT id, 100525, 191950, 24.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME'
UNION ALL
SELECT id, 191950, 243725, 32.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME'
UNION ALL
SELECT id, 243725, 609350, 35.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME'
UNION ALL
SELECT id, 609350, NULL, 37.0, 'single', 2024 FROM tax_types WHERE code = 'FED_INCOME';

-- Self-Employment Tax
INSERT INTO tax_types (jurisdiction_id, name, code, type, rate_type, default_rate, filing_frequency)
SELECT id, 'Self-Employment Tax', 'FED_SELF_EMP', 'payroll', 'percentage', 15.3, 'quarterly'
FROM tax_jurisdictions WHERE code = 'US' LIMIT 1;

-- Default deduction categories
INSERT INTO deduction_categories (name, code, category_type, description) VALUES
('Home Office Deduction', 'HOME_OFFICE', 'business', 'Deduction for business use of home'),
('Vehicle Expenses', 'VEHICLE', 'business', 'Business mileage and vehicle expenses'),
('Office Supplies', 'OFFICE_SUPPLIES', 'business', 'Office supplies and equipment'),
('Professional Services', 'PROF_SERVICES', 'business', 'Legal, accounting, consulting fees'),
('Advertising', 'ADVERTISING', 'business', 'Marketing and advertising expenses'),
('Travel', 'TRAVEL', 'business', 'Business travel expenses'),
('Meals & Entertainment', 'MEALS_ENT', 'business', 'Business meals (50% deductible)'),
('Insurance', 'INSURANCE', 'business', 'Business insurance premiums'),
('Depreciation', 'DEPRECIATION', 'business', 'Asset depreciation'),
('Utilities', 'UTILITIES', 'business', 'Business utilities'),
('Rent', 'RENT', 'business', 'Business rent'),
('Interest', 'INTEREST', 'business', 'Business loan interest'),
('Health Insurance', 'HEALTH_INS', 'above_line', 'Self-employed health insurance'),
('Retirement Contributions', 'RETIREMENT', 'above_line', 'SEP IRA, Solo 401k contributions'),
('Charitable Contributions', 'CHARITABLE', 'itemized', 'Charitable donations'),
('State and Local Taxes', 'SALT', 'itemized', 'State and local taxes (capped at $10,000)'),
('Mortgage Interest', 'MORTGAGE_INT', 'itemized', 'Home mortgage interest'),
('Medical Expenses', 'MEDICAL', 'itemized', 'Medical and dental expenses exceeding 7.5% of AGI');

COMMIT;
