-- Migration: 003_authentication_and_rbac.sql
-- Description: Add authentication, role-based access control, and OAuth support
-- Date: 2024-02-06

BEGIN;

-- ============================================
-- DROP OLD USERS TABLE AND RECREATE WITH AUTH
-- ============================================

-- First, drop the old users table and recreate with proper auth fields
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255), -- NULL for OAuth-only users
    merchant_name VARCHAR(255) NOT NULL,
    business_name VARCHAR(255),
    phone VARCHAR(50),
    address TEXT,
    tax_id VARCHAR(100),
    currency VARCHAR(3) DEFAULT 'USD',
    
    -- Authentication fields
    email_verified BOOLEAN DEFAULT false,
    email_verification_token VARCHAR(255),
    email_verification_expires TIMESTAMP,
    reset_password_token VARCHAR(255),
    reset_password_expires TIMESTAMP,
    
    -- OAuth fields
    google_id VARCHAR(255) UNIQUE,
    microsoft_id VARCHAR(255) UNIQUE,
    oauth_provider VARCHAR(50), -- 'google', 'microsoft', 'local'
    
    -- Account status
    is_active BOOLEAN DEFAULT true,
    is_admin BOOLEAN DEFAULT false,
    last_login TIMESTAMP,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- ROLES AND PERMISSIONS TABLES
-- ============================================

-- Define system roles
CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    is_system BOOLEAN DEFAULT false, -- System roles cannot be deleted
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Define available permissions/features
CREATE TABLE permissions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL, -- e.g., 'transactions.view', 'invoices.create'
    description TEXT,
    category VARCHAR(50), -- 'transactions', 'invoices', 'clients', 'reports', etc.
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Map roles to permissions (many-to-many)
CREATE TABLE role_permissions (
    id SERIAL PRIMARY KEY,
    role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(role_id, permission_id)
);

-- Assign roles to users
CREATE TABLE user_roles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
    assigned_by INTEGER REFERENCES users(id), -- Admin who assigned this role
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, role_id)
);

-- Custom user permissions (override role permissions)
CREATE TABLE user_permissions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    permission_id INTEGER REFERENCES permissions(id) ON DELETE CASCADE,
    granted BOOLEAN DEFAULT true, -- true = grant, false = revoke
    assigned_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, permission_id)
);

-- ============================================
-- STAFF MANAGEMENT
-- ============================================

-- Staff members (users who are not admins)
CREATE TABLE staff (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    created_by INTEGER REFERENCES users(id), -- Admin who created this staff
    title VARCHAR(100),
    department VARCHAR(100),
    notes TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- SESSION AND AUDIT TABLES
-- ============================================

-- User sessions for tracking active logins
CREATE TABLE user_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    session_token VARCHAR(255) UNIQUE NOT NULL,
    ip_address INET,
    user_agent TEXT,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Audit log for tracking user actions
CREATE TABLE audit_log (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL, -- 'login', 'create_invoice', 'delete_client', etc.
    entity_type VARCHAR(50), -- 'invoice', 'client', 'transaction', etc.
    entity_id INTEGER,
    changes JSONB, -- Store old and new values
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- CSV IMPORT TRACKING
-- ============================================

-- Track CSV imports
CREATE TABLE csv_imports (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    import_type VARCHAR(50) NOT NULL, -- 'transactions', 'invoices', 'bills', 'clients', 'vendors'
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER,
    total_rows INTEGER,
    successful_rows INTEGER DEFAULT 0,
    failed_rows INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'processing', -- 'processing', 'completed', 'failed', 'partial'
    error_log JSONB, -- Store errors for failed rows
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_google_id ON users(google_id);
CREATE INDEX idx_users_microsoft_id ON users(microsoft_id);
CREATE INDEX idx_users_is_admin ON users(is_admin);
CREATE INDEX idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX idx_user_roles_role_id ON user_roles(role_id);
CREATE INDEX idx_user_permissions_user_id ON user_permissions(user_id);
CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_token ON user_sessions(session_token);
CREATE INDEX idx_user_sessions_expires ON user_sessions(expires_at);
CREATE INDEX idx_audit_log_user_id ON audit_log(user_id);
CREATE INDEX idx_audit_log_entity ON audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_log_created_at ON audit_log(created_at);
CREATE INDEX idx_csv_imports_user_id ON csv_imports(user_id);
CREATE INDEX idx_csv_imports_status ON csv_imports(status);
CREATE INDEX idx_staff_user_id ON staff(user_id);
CREATE INDEX idx_staff_created_by ON staff(created_by);

-- ============================================
-- INSERT DEFAULT ROLES
-- ============================================

INSERT INTO roles (name, description, is_system) VALUES
('Admin', 'Full system access - can manage everything', true),
('Manager', 'Can view all data and manage most features', true),
('Accountant', 'Can manage transactions, invoices, bills, and reports', true),
('Sales', 'Can manage clients and invoices only', true),
('Viewer', 'Read-only access to most features', true);

-- ============================================
-- INSERT DEFAULT PERMISSIONS
-- ============================================

INSERT INTO permissions (name, code, category) VALUES
-- Dashboard
('View Dashboard', 'dashboard.view', 'dashboard'),

-- Transactions
('View Transactions', 'transactions.view', 'transactions'),
('Create Transactions', 'transactions.create', 'transactions'),
('Edit Transactions', 'transactions.edit', 'transactions'),
('Delete Transactions', 'transactions.delete', 'transactions'),

-- Invoices
('View Invoices', 'invoices.view', 'invoices'),
('Create Invoices', 'invoices.create', 'invoices'),
('Edit Invoices', 'invoices.edit', 'invoices'),
('Delete Invoices', 'invoices.delete', 'invoices'),
('Send Invoices', 'invoices.send', 'invoices'),

-- Bills
('View Bills', 'bills.view', 'bills'),
('Create Bills', 'bills.create', 'bills'),
('Edit Bills', 'bills.edit', 'bills'),
('Delete Bills', 'bills.delete', 'bills'),
('Pay Bills', 'bills.pay', 'bills'),

-- Clients
('View Clients', 'clients.view', 'clients'),
('Create Clients', 'clients.create', 'clients'),
('Edit Clients', 'clients.edit', 'clients'),
('Delete Clients', 'clients.delete', 'clients'),

-- Vendors
('View Vendors', 'vendors.view', 'vendors'),
('Create Vendors', 'vendors.create', 'vendors'),
('Edit Vendors', 'vendors.edit', 'vendors'),
('Delete Vendors', 'vendors.delete', 'vendors'),

-- Reports
('View Reports', 'reports.view', 'reports'),
('Export Reports', 'reports.export', 'reports'),

-- Categories
('View Categories', 'categories.view', 'categories'),
('Create Categories', 'categories.create', 'categories'),
('Edit Categories', 'categories.edit', 'categories'),
('Delete Categories', 'categories.delete', 'categories'),

-- Bank Accounts
('View Bank Accounts', 'bank_accounts.view', 'bank_accounts'),
('Create Bank Accounts', 'bank_accounts.create', 'bank_accounts'),
('Edit Bank Accounts', 'bank_accounts.edit', 'bank_accounts'),
('Delete Bank Accounts', 'bank_accounts.delete', 'bank_accounts'),

-- CSV Imports
('Import CSV', 'csv.import', 'csv'),
('View Import History', 'csv.view_history', 'csv'),

-- Staff Management (Admin only)
('View Staff', 'staff.view', 'staff'),
('Create Staff', 'staff.create', 'staff'),
('Edit Staff', 'staff.edit', 'staff'),
('Delete Staff', 'staff.delete', 'staff'),
('Manage Permissions', 'staff.manage_permissions', 'staff'),

-- Settings
('View Settings', 'settings.view', 'settings'),
('Edit Settings', 'settings.edit', 'settings');

-- ============================================
-- ASSIGN PERMISSIONS TO ROLES
-- ============================================

-- Admin gets ALL permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions;

-- Manager gets most permissions (except staff management)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions 
WHERE category NOT IN ('staff');

-- Accountant gets financial permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions 
WHERE category IN ('dashboard', 'transactions', 'invoices', 'bills', 'vendors', 'reports', 'categories', 'bank_accounts', 'csv');

-- Sales gets client and invoice permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions 
WHERE category IN ('dashboard', 'clients', 'invoices');

-- Viewer gets only view permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT 5, id FROM permissions 
WHERE code LIKE '%.view';

-- ============================================
-- VIEWS FOR EASY PERMISSION CHECKING
-- ============================================

-- View to get all permissions for a user (combining role and custom permissions)
CREATE VIEW user_all_permissions AS
SELECT DISTINCT
    u.id as user_id,
    p.id as permission_id,
    p.code as permission_code,
    p.name as permission_name,
    p.category
FROM users u
LEFT JOIN user_roles ur ON u.id = ur.user_id
LEFT JOIN role_permissions rp ON ur.role_id = rp.role_id
LEFT JOIN permissions p ON rp.permission_id = p.id
WHERE u.is_active = true
UNION
SELECT DISTINCT
    up.user_id,
    p.id as permission_id,
    p.code as permission_code,
    p.name as permission_name,
    p.category
FROM user_permissions up
JOIN permissions p ON up.permission_id = p.id
WHERE up.granted = true;

-- ============================================
-- TRIGGERS
-- ============================================

-- Auto-update timestamps
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Audit trigger function
CREATE OR REPLACE FUNCTION audit_user_action()
RETURNS TRIGGER AS $$
BEGIN
    -- This is a placeholder - you'll implement specific audit logic per table
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Clean up expired sessions periodically
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS void AS $$
BEGIN
    DELETE FROM user_sessions WHERE expires_at < CURRENT_TIMESTAMP;
END;
$$ language 'plpgsql';

COMMIT;
