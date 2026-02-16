-- Migration: 006_receipt_uploads.sql
-- Description: Add receipt upload and OCR processing capabilities
-- Date: 2024-02-06

BEGIN;

-- ============================================
-- RECEIPT MANAGEMENT
-- ============================================

-- Receipts table
CREATE TABLE receipts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    expense_report_id INTEGER, -- Will reference expense_reports table
    
    -- File information
    file_name VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    file_size INTEGER,
    file_type VARCHAR(50), -- 'image/jpeg', 'image/png', 'application/pdf'
    thumbnail_url TEXT,
    
    -- OCR extracted data
    merchant_name VARCHAR(255),
    transaction_date DATE,
    total_amount DECIMAL(15, 2),
    tax_amount DECIMAL(15, 2),
    currency VARCHAR(3) DEFAULT 'USD',
    payment_method VARCHAR(50),
    category VARCHAR(100),
    
    -- OCR metadata
    ocr_status VARCHAR(50) DEFAULT 'pending' CHECK (ocr_status IN ('pending', 'processing', 'completed', 'failed')),
    ocr_confidence DECIMAL(5, 2), -- OCR confidence score (0-100)
    ocr_text TEXT, -- Full OCR extracted text
    ocr_data JSONB, -- Structured OCR results
    ocr_processed_at TIMESTAMP,
    
    -- Manual verification
    is_verified BOOLEAN DEFAULT false,
    verified_by INTEGER REFERENCES users(id),
    verified_at TIMESTAMP,
    
    -- Notes and tags
    notes TEXT,
    tags TEXT[], -- Array of tags for categorization
    
    -- Status
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'matched', 'unmatched', 'archived')),
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- EXPENSE REPORTS
-- ============================================

-- Expense reports (for employee reimbursements)
CREATE TABLE expense_reports (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    report_number VARCHAR(100) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    
    -- Dates
    report_date DATE NOT NULL,
    period_start DATE,
    period_end DATE,
    
    -- Amounts
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    approved_amount DECIMAL(15, 2),
    reimbursed_amount DECIMAL(15, 2),
    
    -- Status workflow
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'under_review', 'approved', 'rejected', 'paid')),
    
    -- Approval chain
    submitted_at TIMESTAMP,
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TIMESTAMP,
    approved_by INTEGER REFERENCES users(id),
    approved_at TIMESTAMP,
    rejection_reason TEXT,
    
    -- Payment
    payment_date DATE,
    payment_method VARCHAR(50),
    payment_reference VARCHAR(100),
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Expense report line items
CREATE TABLE expense_report_items (
    id SERIAL PRIMARY KEY,
    expense_report_id INTEGER REFERENCES expense_reports(id) ON DELETE CASCADE,
    receipt_id INTEGER REFERENCES receipts(id) ON DELETE SET NULL,
    
    expense_date DATE NOT NULL,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    merchant VARCHAR(255),
    description TEXT NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    
    -- Tax
    tax_amount DECIMAL(15, 2),
    is_billable BOOLEAN DEFAULT false,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    
    -- Approval
    is_approved BOOLEAN DEFAULT false,
    approved_amount DECIMAL(15, 2),
    rejection_reason TEXT,
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- MILEAGE TRACKING (for vehicle expense deductions)
-- ============================================

CREATE TABLE mileage_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    expense_report_id INTEGER REFERENCES expense_reports(id) ON DELETE SET NULL,
    
    trip_date DATE NOT NULL,
    start_location VARCHAR(255) NOT NULL,
    end_location VARCHAR(255) NOT NULL,
    purpose TEXT NOT NULL,
    
    -- Distance
    distance_miles DECIMAL(10, 2) NOT NULL,
    distance_km DECIMAL(10, 2),
    
    -- Calculation
    irs_rate DECIMAL(5, 3), -- e.g., 0.655 for $0.655/mile
    reimbursement_amount DECIMAL(15, 2),
    
    -- Vehicle
    vehicle_type VARCHAR(50),
    
    -- Client/Project
    is_billable BOOLEAN DEFAULT false,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    
    -- GPS tracking (optional)
    route_data JSONB, -- Store GPS coordinates
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- DOCUMENT STORAGE
-- ============================================

-- General document storage (contracts, agreements, etc.)
CREATE TABLE documents (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    
    -- Document info
    title VARCHAR(255) NOT NULL,
    description TEXT,
    document_type VARCHAR(100), -- 'contract', 'agreement', 'license', 'tax_document', etc.
    
    -- File info
    file_name VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    file_size INTEGER,
    file_type VARCHAR(50),
    
    -- Organization
    category VARCHAR(100),
    tags TEXT[],
    folder VARCHAR(255),
    
    -- Related entities
    entity_type VARCHAR(50), -- 'client', 'vendor', 'invoice', 'project'
    entity_id INTEGER,
    
    -- Dates
    document_date DATE,
    expiry_date DATE,
    
    -- Security
    is_confidential BOOLEAN DEFAULT false,
    access_level VARCHAR(50) DEFAULT 'private' CHECK (access_level IN ('private', 'team', 'public')),
    
    -- Version control
    version VARCHAR(20),
    parent_document_id INTEGER REFERENCES documents(id),
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_receipts_user_id ON receipts(user_id);
CREATE INDEX idx_receipts_transaction_id ON receipts(transaction_id);
CREATE INDEX idx_receipts_status ON receipts(status);
CREATE INDEX idx_receipts_ocr_status ON receipts(ocr_status);
CREATE INDEX idx_receipts_transaction_date ON receipts(transaction_date);
CREATE INDEX idx_receipts_merchant ON receipts(merchant_name);

CREATE INDEX idx_expense_reports_user_id ON expense_reports(user_id);
CREATE INDEX idx_expense_reports_submitted_by ON expense_reports(submitted_by);
CREATE INDEX idx_expense_reports_status ON expense_reports(status);
CREATE INDEX idx_expense_reports_report_number ON expense_reports(report_number);

CREATE INDEX idx_expense_report_items_report_id ON expense_report_items(expense_report_id);
CREATE INDEX idx_expense_report_items_receipt_id ON expense_report_items(receipt_id);

CREATE INDEX idx_mileage_logs_user_id ON mileage_logs(user_id);
CREATE INDEX idx_mileage_logs_trip_date ON mileage_logs(trip_date);
CREATE INDEX idx_mileage_logs_expense_report_id ON mileage_logs(expense_report_id);

CREATE INDEX idx_documents_user_id ON documents(user_id);
CREATE INDEX idx_documents_type ON documents(document_type);
CREATE INDEX idx_documents_entity ON documents(entity_type, entity_id);
CREATE INDEX idx_documents_expiry ON documents(expiry_date);

-- GIN index for tags (faster array searches)
CREATE INDEX idx_receipts_tags ON receipts USING GIN(tags);
CREATE INDEX idx_documents_tags ON documents USING GIN(tags);

-- ============================================
-- TRIGGERS
-- ============================================

CREATE TRIGGER update_receipts_updated_at BEFORE UPDATE ON receipts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_expense_reports_updated_at BEFORE UPDATE ON expense_reports
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_mileage_logs_updated_at BEFORE UPDATE ON mileage_logs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_documents_updated_at BEFORE UPDATE ON documents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-update expense report total when items change
CREATE OR REPLACE FUNCTION update_expense_report_total()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE expense_reports
    SET total_amount = (
        SELECT COALESCE(SUM(amount), 0)
        FROM expense_report_items
        WHERE expense_report_id = COALESCE(NEW.expense_report_id, OLD.expense_report_id)
    )
    WHERE id = COALESCE(NEW.expense_report_id, OLD.expense_report_id);
    
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_expense_report_total_on_item_change
AFTER INSERT OR UPDATE OR DELETE ON expense_report_items
FOR EACH ROW EXECUTE FUNCTION update_expense_report_total();

COMMIT;
