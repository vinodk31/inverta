// db/models.js
// Database models and queries for AccountingPro

const db = require('./config');

// ==========================================
// TRANSACTIONS
// ==========================================

const Transactions = {
  // Get all transactions for a user
  findByUser: async (userId, filters = {}) => {
    let query = `
      SELECT t.*, 
             c.name as client_name,
             v.name as vendor_name,
             cat.name as category_name
      FROM transactions t
      LEFT JOIN clients c ON t.client_id = c.id
      LEFT JOIN vendors v ON t.vendor_id = v.id
      LEFT JOIN categories cat ON t.category_id = cat.id
      WHERE t.user_id = $1
    `;
    
    const params = [userId];
    let paramCount = 1;
    
    if (filters.type) {
      paramCount++;
      query += ` AND t.type = $${paramCount}`;
      params.push(filters.type);
    }
    
    if (filters.startDate) {
      paramCount++;
      query += ` AND t.transaction_date >= $${paramCount}`;
      params.push(filters.startDate);
    }
    
    if (filters.endDate) {
      paramCount++;
      query += ` AND t.transaction_date <= $${paramCount}`;
      params.push(filters.endDate);
    }
    
    query += ' ORDER BY t.transaction_date DESC';
    
    if (filters.limit) {
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(filters.limit);
    }
    
    const result = await db.query(query, params);
    return result.rows;
  },

  // Create a new transaction
  create: async (data) => {
    const query = `
      INSERT INTO transactions (
        user_id, transaction_date, type, category_id, client_id, 
        vendor_id, amount, description, payment_method, reference_number, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `;
    
    const values = [
      data.user_id,
      data.transaction_date,
      data.type,
      data.category_id,
      data.client_id,
      data.vendor_id,
      data.amount,
      data.description,
      data.payment_method,
      data.reference_number,
      data.notes
    ];
    
    const result = await db.query(query, values);
    return result.rows[0];
  },

  // Get financial summary
  getSummary: async (userId, startDate, endDate) => {
    const query = `
      SELECT 
        type,
        SUM(amount) as total,
        COUNT(*) as count
      FROM transactions
      WHERE user_id = $1
        AND transaction_date BETWEEN $2 AND $3
      GROUP BY type
    `;
    
    const result = await db.query(query, [userId, startDate, endDate]);
    
    const summary = {
      income: 0,
      expenses: 0,
      profit: 0,
      transactionCount: 0
    };
    
    result.rows.forEach(row => {
      if (row.type === 'income') {
        summary.income = parseFloat(row.total);
      } else if (row.type === 'expense') {
        summary.expenses = parseFloat(row.total);
      }
      summary.transactionCount += parseInt(row.count);
    });
    
    summary.profit = summary.income - summary.expenses;
    
    return summary;
  }
};

// ==========================================
// INVOICES
// ==========================================

const Invoices = {
  // Get all invoices for a user
  findByUser: async (userId, filters = {}) => {
    let query = `
      SELECT i.*, c.name as client_name, c.email as client_email
      FROM invoices i
      LEFT JOIN clients c ON i.client_id = c.id
      WHERE i.user_id = $1
    `;
    
    const params = [userId];
    let paramCount = 1;
    
    if (filters.status) {
      paramCount++;
      query += ` AND i.status = $${paramCount}`;
      params.push(filters.status);
    }
    
    query += ' ORDER BY i.invoice_date DESC';
    
    const result = await db.query(query, params);
    return result.rows;
  },

  // Get invoice with items
  findById: async (invoiceId, userId) => {
    const invoiceQuery = `
      SELECT i.*, c.name as client_name, c.email as client_email,
             c.phone as client_phone, c.address as client_address
      FROM invoices i
      LEFT JOIN clients c ON i.client_id = c.id
      WHERE i.id = $1 AND i.user_id = $2
    `;
    
    const itemsQuery = `
      SELECT * FROM invoice_items
      WHERE invoice_id = $1
      ORDER BY order_index
    `;
    
    const invoice = await db.query(invoiceQuery, [invoiceId, userId]);
    if (invoice.rows.length === 0) return null;
    
    const items = await db.query(itemsQuery, [invoiceId]);
    
    return {
      ...invoice.rows[0],
      items: items.rows
    };
  },

  // Create invoice with items
  create: async (data) => {
    return await db.transaction(async (client) => {
      // Insert invoice
      const invoiceQuery = `
        INSERT INTO invoices (
          user_id, client_id, invoice_number, invoice_date, due_date,
          status, subtotal, tax_rate, tax_amount, discount_rate, 
          discount_amount, total_amount, balance_due, notes, terms
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *
      `;
      
      const invoiceValues = [
        data.user_id, data.client_id, data.invoice_number, data.invoice_date,
        data.due_date, data.status, data.subtotal, data.tax_rate, data.tax_amount,
        data.discount_rate, data.discount_amount, data.total_amount, 
        data.total_amount, data.notes, data.terms
      ];
      
      const invoiceResult = await client.query(invoiceQuery, invoiceValues);
      const invoice = invoiceResult.rows[0];
      
      // Insert invoice items
      if (data.items && data.items.length > 0) {
        const itemsQuery = `
          INSERT INTO invoice_items (
            invoice_id, description, quantity, unit_price, amount, category_id, order_index
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `;
        
        for (let i = 0; i < data.items.length; i++) {
          const item = data.items[i];
          await client.query(itemsQuery, [
            invoice.id, item.description, item.quantity, item.unit_price,
            item.amount, item.category_id, i
          ]);
        }
      }
      
      return invoice;
    });
  },

  // Get outstanding amount
  getOutstanding: async (userId) => {
    const query = `
      SELECT SUM(balance_due) as total
      FROM invoices
      WHERE user_id = $1 AND status IN ('pending', 'overdue', 'sent')
    `;
    
    const result = await db.query(query, [userId]);
    return parseFloat(result.rows[0].total) || 0;
  }
};

// ==========================================
// CLIENTS
// ==========================================

const Clients = {
  // Get all clients for a user
  findByUser: async (userId) => {
    const query = `
      SELECT c.*, 
             COALESCE(cb.outstanding_balance, 0) as balance,
             COALESCE(cb.invoice_count, 0) as invoice_count
      FROM clients c
      LEFT JOIN client_balances cb ON c.id = cb.id
      WHERE c.user_id = $1 AND c.is_active = true
      ORDER BY c.name
    `;
    
    const result = await db.query(query, [userId]);
    return result.rows;
  },

  // Create a new client
  create: async (data) => {
    const query = `
      INSERT INTO clients (
        user_id, name, email, phone, company, address, 
        city, state, zip_code, country, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `;
    
    const values = [
      data.user_id, data.name, data.email, data.phone, data.company,
      data.address, data.city, data.state, data.zip_code, data.country, data.notes
    ];
    
    const result = await db.query(query, values);
    return result.rows[0];
  },

  // Update client
  update: async (id, userId, data) => {
    const query = `
      UPDATE clients
      SET name = $1, email = $2, phone = $3, company = $4,
          address = $5, city = $6, state = $7, zip_code = $8,
          country = $9, notes = $10
      WHERE id = $11 AND user_id = $12
      RETURNING *
    `;
    
    const values = [
      data.name, data.email, data.phone, data.company, data.address,
      data.city, data.state, data.zip_code, data.country, data.notes, id, userId
    ];
    
    const result = await db.query(query, values);
    return result.rows[0];
  }
};

// ==========================================
// CATEGORIES
// ==========================================

const Categories = {
  // Get all categories for a user
  findByUser: async (userId, type = null) => {
    let query = `
      SELECT * FROM categories
      WHERE (user_id = $1 OR is_system = true)
    `;
    
    const params = [userId];
    
    if (type) {
      query += ' AND type = $2';
      params.push(type);
    }
    
    query += ' ORDER BY type, name';
    
    const result = await db.query(query, params);
    return result.rows;
  },

  // Create a new category
  create: async (data) => {
    const query = `
      INSERT INTO categories (user_id, name, type, description, parent_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    
    const values = [data.user_id, data.name, data.type, data.description, data.parent_id];
    const result = await db.query(query, values);
    return result.rows[0];
  }
};

// ==========================================
// REPORTS
// ==========================================

const Reports = {
  // Get Profit & Loss report
  getProfitLoss: async (userId, startDate, endDate) => {
    const query = `
      SELECT 
        cat.name as category,
        cat.type,
        SUM(t.amount) as total
      FROM transactions t
      JOIN categories cat ON t.category_id = cat.id
      WHERE t.user_id = $1
        AND t.transaction_date BETWEEN $2 AND $3
      GROUP BY cat.id, cat.name, cat.type
      ORDER BY cat.type, total DESC
    `;
    
    const result = await db.query(query, [userId, startDate, endDate]);
    
    const report = {
      income: [],
      expenses: [],
      totalIncome: 0,
      totalExpenses: 0,
      netProfit: 0
    };
    
    result.rows.forEach(row => {
      const item = {
        category: row.category,
        amount: parseFloat(row.total)
      };
      
      if (row.type === 'income') {
        report.income.push(item);
        report.totalIncome += item.amount;
      } else if (row.type === 'expense') {
        report.expenses.push(item);
        report.totalExpenses += item.amount;
      }
    });
    
    report.netProfit = report.totalIncome - report.totalExpenses;
    
    return report;
  },

  // Get monthly comparison
  getMonthlyComparison: async (userId, months = 12) => {
    const query = `
      SELECT 
        DATE_TRUNC('month', transaction_date) as month,
        type,
        SUM(amount) as total
      FROM transactions
      WHERE user_id = $1
        AND transaction_date >= CURRENT_DATE - INTERVAL '${months} months'
      GROUP BY DATE_TRUNC('month', transaction_date), type
      ORDER BY month
    `;
    
    const result = await db.query(query, [userId]);
    return result.rows;
  }
};

module.exports = {
  Transactions,
  Invoices,
  Clients,
  Categories,
  Reports
};
