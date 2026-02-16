-- Migration: 007_inventory_management.sql
-- Description: Add full-featured inventory management system
-- Date: 2024-02-06

BEGIN;

-- ============================================
-- INVENTORY CORE TABLES
-- ============================================

-- Product/Item master
CREATE TABLE products (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    
    -- Basic info
    sku VARCHAR(100) UNIQUE NOT NULL,
    barcode VARCHAR(100),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    
    -- Category and classification
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    subcategory VARCHAR(100),
    brand VARCHAR(100),
    manufacturer VARCHAR(100),
    
    -- Product type
    product_type VARCHAR(50) DEFAULT 'physical' CHECK (product_type IN ('physical', 'digital', 'service', 'bundle')),
    
    -- Pricing
    cost_price DECIMAL(15, 2), -- What you pay
    selling_price DECIMAL(15, 2) NOT NULL, -- What customer pays
    msrp DECIMAL(15, 2), -- Manufacturer suggested retail price
    
    -- Inventory tracking
    track_inventory BOOLEAN DEFAULT true,
    current_stock INTEGER DEFAULT 0,
    minimum_stock INTEGER DEFAULT 0, -- Reorder point
    maximum_stock INTEGER,
    reorder_quantity INTEGER,
    
    -- Physical attributes
    weight DECIMAL(10, 2),
    weight_unit VARCHAR(20) DEFAULT 'lb',
    length DECIMAL(10, 2),
    width DECIMAL(10, 2),
    height DECIMAL(10, 2),
    dimension_unit VARCHAR(20) DEFAULT 'in',
    
    -- Location
    warehouse_location VARCHAR(100),
    bin_location VARCHAR(100),
    
    -- Tax
    is_taxable BOOLEAN DEFAULT true,
    tax_category VARCHAR(50),
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_sellable BOOLEAN DEFAULT true,
    
    -- Images
    image_url TEXT,
    additional_images TEXT[], -- Array of image URLs
    
    -- Notes
    notes TEXT,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- INVENTORY TRACKING
-- ============================================

-- Inventory transactions (all stock movements)
CREATE TABLE inventory_transactions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    -- Transaction details
    transaction_type VARCHAR(50) NOT NULL CHECK (transaction_type IN (
        'purchase', 'sale', 'return', 'adjustment', 'transfer', 
        'damage', 'loss', 'found', 'assembly', 'disassembly'
    )),
    reference_type VARCHAR(50), -- 'invoice', 'bill', 'purchase_order'
    reference_id INTEGER,
    
    -- Quantity
    quantity INTEGER NOT NULL,
    unit_cost DECIMAL(15, 2),
    total_cost DECIMAL(15, 2),
    
    -- Location
    from_location VARCHAR(100),
    to_location VARCHAR(100),
    
    -- Tracking
    batch_number VARCHAR(100),
    lot_number VARCHAR(100),
    serial_number VARCHAR(100),
    expiry_date DATE,
    
    -- User who performed action
    performed_by INTEGER REFERENCES users(id),
    
    notes TEXT,
    transaction_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Current inventory levels (aggregated view)
CREATE TABLE inventory_levels (
    id SERIAL PRIMARY KEY,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE UNIQUE,
    
    quantity_on_hand INTEGER DEFAULT 0,
    quantity_allocated INTEGER DEFAULT 0, -- Reserved for orders
    quantity_available INTEGER DEFAULT 0, -- On hand - allocated
    quantity_on_order INTEGER DEFAULT 0, -- In purchase orders
    
    last_counted_at TIMESTAMP,
    last_counted_by INTEGER REFERENCES users(id),
    
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- PURCHASE ORDERS
-- ============================================

CREATE TABLE purchase_orders (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
    
    po_number VARCHAR(100) UNIQUE NOT NULL,
    reference_number VARCHAR(100),
    
    -- Dates
    order_date DATE NOT NULL,
    expected_delivery_date DATE,
    actual_delivery_date DATE,
    
    -- Status
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN (
        'draft', 'sent', 'confirmed', 'partially_received', 
        'received', 'cancelled', 'closed'
    )),
    
    -- Amounts
    subtotal DECIMAL(15, 2) DEFAULT 0,
    tax_amount DECIMAL(15, 2) DEFAULT 0,
    shipping_amount DECIMAL(15, 2) DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL,
    
    -- Shipping
    shipping_address TEXT,
    shipping_method VARCHAR(100),
    tracking_number VARCHAR(100),
    
    -- Payment
    payment_terms VARCHAR(100),
    payment_status VARCHAR(50) DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
    
    notes TEXT,
    internal_notes TEXT,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Purchase order line items
CREATE TABLE purchase_order_items (
    id SERIAL PRIMARY KEY,
    purchase_order_id INTEGER REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    
    description TEXT NOT NULL,
    quantity_ordered INTEGER NOT NULL,
    quantity_received INTEGER DEFAULT 0,
    
    unit_cost DECIMAL(15, 2) NOT NULL,
    total_cost DECIMAL(15, 2) NOT NULL,
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- STOCK TAKES / PHYSICAL COUNTS
-- ============================================

CREATE TABLE stock_takes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    
    count_number VARCHAR(100) UNIQUE NOT NULL,
    count_date DATE NOT NULL,
    
    status VARCHAR(50) DEFAULT 'in_progress' CHECK (status IN (
        'planned', 'in_progress', 'completed', 'cancelled'
    )),
    
    count_type VARCHAR(50) CHECK (count_type IN ('full', 'partial', 'cycle')),
    
    -- Location
    warehouse VARCHAR(100),
    
    -- Counters
    counted_by INTEGER REFERENCES users(id),
    verified_by INTEGER REFERENCES users(id),
    
    -- Results
    total_items_counted INTEGER,
    discrepancies_found INTEGER,
    
    notes TEXT,
    
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Stock take line items
CREATE TABLE stock_take_items (
    id SERIAL PRIMARY KEY,
    stock_take_id INTEGER REFERENCES stock_takes(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    expected_quantity INTEGER,
    counted_quantity INTEGER,
    variance INTEGER, -- counted - expected
    
    counted_by INTEGER REFERENCES users(id),
    counted_at TIMESTAMP,
    
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- PRODUCT BUNDLES
-- ============================================

-- Bundle definitions (kits/packages)
CREATE TABLE product_bundles (
    id SERIAL PRIMARY KEY,
    bundle_product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    bundle_name VARCHAR(255) NOT NULL,
    bundle_type VARCHAR(50) DEFAULT 'fixed' CHECK (bundle_type IN ('fixed', 'flexible')),
    
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Components in a bundle
CREATE TABLE bundle_components (
    id SERIAL PRIMARY KEY,
    bundle_id INTEGER REFERENCES product_bundles(id) ON DELETE CASCADE,
    component_product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    quantity INTEGER NOT NULL DEFAULT 1,
    is_optional BOOLEAN DEFAULT false,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- PRODUCT VARIANTS (Size, Color, etc.)
-- ============================================

-- Variant attributes (size, color, material, etc.)
CREATE TABLE variant_attributes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL, -- 'Size', 'Color', 'Material'
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Variant attribute values
CREATE TABLE variant_attribute_values (
    id SERIAL PRIMARY KEY,
    attribute_id INTEGER REFERENCES variant_attributes(id) ON DELETE CASCADE,
    value VARCHAR(100) NOT NULL, -- 'Small', 'Red', 'Cotton'
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Product variants (specific combinations)
CREATE TABLE product_variants (
    id SERIAL PRIMARY KEY,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    variant_sku VARCHAR(100) UNIQUE NOT NULL,
    variant_barcode VARCHAR(100),
    
    -- Pricing (if different from parent)
    variant_cost_price DECIMAL(15, 2),
    variant_selling_price DECIMAL(15, 2),
    
    -- Inventory
    stock_quantity INTEGER DEFAULT 0,
    
    -- Attributes (stored as JSONB for flexibility)
    attributes JSONB, -- e.g., {"size": "Large", "color": "Blue"}
    
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- SUPPLIERS / VENDORS (Extended)
-- ============================================

-- Supplier products (what each supplier offers)
CREATE TABLE supplier_products (
    id SERIAL PRIMARY KEY,
    vendor_id INTEGER REFERENCES vendors(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    supplier_sku VARCHAR(100),
    supplier_name VARCHAR(255), -- What supplier calls it
    
    cost_price DECIMAL(15, 2),
    minimum_order_quantity INTEGER,
    lead_time_days INTEGER,
    
    is_preferred BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(vendor_id, product_id)
);

-- ============================================
-- LOW STOCK ALERTS
-- ============================================

CREATE TABLE low_stock_alerts (
    id SERIAL PRIMARY KEY,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    
    alert_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    current_stock INTEGER,
    minimum_stock INTEGER,
    
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'ignored')),
    
    notified_users INTEGER[],
    resolved_at TIMESTAMP,
    resolved_by INTEGER REFERENCES users(id),
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- INDEXES
-- ============================================

CREATE INDEX idx_products_user_id ON products(user_id);
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_products_barcode ON products(barcode);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_active ON products(is_active);

CREATE INDEX idx_inventory_transactions_product_id ON inventory_transactions(product_id);
CREATE INDEX idx_inventory_transactions_type ON inventory_transactions(transaction_type);
CREATE INDEX idx_inventory_transactions_date ON inventory_transactions(transaction_date);

CREATE INDEX idx_inventory_levels_product_id ON inventory_levels(product_id);

CREATE INDEX idx_purchase_orders_user_id ON purchase_orders(user_id);
CREATE INDEX idx_purchase_orders_vendor_id ON purchase_orders(vendor_id);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX idx_purchase_orders_po_number ON purchase_orders(po_number);

CREATE INDEX idx_purchase_order_items_po_id ON purchase_order_items(purchase_order_id);
CREATE INDEX idx_purchase_order_items_product_id ON purchase_order_items(product_id);

CREATE INDEX idx_stock_takes_user_id ON stock_takes(user_id);
CREATE INDEX idx_stock_takes_status ON stock_takes(status);

CREATE INDEX idx_stock_take_items_stock_take_id ON stock_take_items(stock_take_id);
CREATE INDEX idx_stock_take_items_product_id ON stock_take_items(product_id);

CREATE INDEX idx_product_variants_product_id ON product_variants(product_id);
CREATE INDEX idx_product_variants_sku ON product_variants(variant_sku);

CREATE INDEX idx_supplier_products_vendor_id ON supplier_products(vendor_id);
CREATE INDEX idx_supplier_products_product_id ON supplier_products(product_id);

CREATE INDEX idx_low_stock_alerts_product_id ON low_stock_alerts(product_id);
CREATE INDEX idx_low_stock_alerts_status ON low_stock_alerts(status);

-- ============================================
-- TRIGGERS
-- ============================================

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_inventory_levels_updated_at BEFORE UPDATE ON inventory_levels
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_purchase_orders_updated_at BEFORE UPDATE ON purchase_orders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_stock_takes_updated_at BEFORE UPDATE ON stock_takes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_product_variants_updated_at BEFORE UPDATE ON product_variants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_supplier_products_updated_at BEFORE UPDATE ON supplier_products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Update inventory levels when transaction occurs
CREATE OR REPLACE FUNCTION update_inventory_on_transaction()
RETURNS TRIGGER AS $$
BEGIN
    -- Upsert inventory level
    INSERT INTO inventory_levels (product_id, quantity_on_hand, quantity_available, updated_at)
    VALUES (NEW.product_id, NEW.quantity, NEW.quantity, CURRENT_TIMESTAMP)
    ON CONFLICT (product_id) DO UPDATE
    SET quantity_on_hand = inventory_levels.quantity_on_hand + 
        CASE 
            WHEN NEW.transaction_type IN ('purchase', 'return', 'found', 'adjustment') THEN NEW.quantity
            WHEN NEW.transaction_type IN ('sale', 'damage', 'loss') THEN -NEW.quantity
            ELSE 0
        END,
        quantity_available = inventory_levels.quantity_available + 
        CASE 
            WHEN NEW.transaction_type IN ('purchase', 'return', 'found', 'adjustment') THEN NEW.quantity
            WHEN NEW.transaction_type IN ('sale', 'damage', 'loss') THEN -NEW.quantity
            ELSE 0
        END,
        updated_at = CURRENT_TIMESTAMP;
    
    -- Update product current stock
    UPDATE products
    SET current_stock = (
        SELECT quantity_on_hand 
        FROM inventory_levels 
        WHERE product_id = NEW.product_id
    )
    WHERE id = NEW.product_id;
    
    -- Check for low stock and create alert
    INSERT INTO low_stock_alerts (product_id, current_stock, minimum_stock)
    SELECT 
        p.id,
        il.quantity_on_hand,
        p.minimum_stock
    FROM products p
    JOIN inventory_levels il ON p.id = il.product_id
    WHERE p.id = NEW.product_id
        AND il.quantity_on_hand <= p.minimum_stock
        AND p.track_inventory = true
        AND NOT EXISTS (
            SELECT 1 FROM low_stock_alerts 
            WHERE product_id = p.id AND status = 'active'
        );
    
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER inventory_transaction_trigger
AFTER INSERT ON inventory_transactions
FOR EACH ROW EXECUTE FUNCTION update_inventory_on_transaction();

COMMIT;
