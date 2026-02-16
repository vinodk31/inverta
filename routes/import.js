// routes/import.js
// CSV import routes

const express = require('express');
const router = express.Router();
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const { query, transaction } = require('../db/config');

// Configure multer for file uploads
const upload = multer({ 
  dest: '/tmp/uploads/',
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

// ==========================================
// IMPORT CSV
// ==========================================
router.post('/csv', upload.single('file'), async (req, res) => {
  try {
    const { type } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ 
        success: false, 
        error: 'No file uploaded' 
      });
    }

    if (!['transactions', 'invoices', 'bills', 'clients', 'vendors'].includes(type)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid import type' 
      });
    }

    // Check for duplicate file import (same filename + same user + same type within last 24 hours)
    const duplicateCheck = await query(
      `SELECT id, created_at, successful_rows FROM csv_imports 
       WHERE user_id = $1 
       AND file_name = $2 
       AND import_type = $3 
       AND created_at > NOW() - INTERVAL '24 hours'
       AND status IN ('completed', 'partial')
       ORDER BY created_at DESC
       LIMIT 1`,
      [req.userId, file.originalname, type]
    );

    if (duplicateCheck.rows.length > 0) {
      fs.unlinkSync(file.path);
      const prevImport = duplicateCheck.rows[0];
      return res.status(400).json({ 
        success: false, 
        error: `This file was already imported on ${new Date(prevImport.created_at).toLocaleString()} (${prevImport.successful_rows} rows). Wait 24 hours or rename the file to re-import.`
      });
    }

    // Create import record
    const importRecord = await query(
      `INSERT INTO csv_imports (user_id, import_type, file_name, file_size, status)
       VALUES ($1, $2, $3, $4, 'processing')
       RETURNING id`,
      [req.userId, type, file.originalname, file.size]
    );

    const importId = importRecord.rows[0].id;

    // Parse CSV and import data
    const results = await parseAndImportCSV(file.path, type, req.userId, importId);

    // Update import record
    await query(
      `UPDATE csv_imports 
       SET total_rows = $1, successful_rows = $2, failed_rows = $3,
           status = $4, error_log = $5, completed_at = CURRENT_TIMESTAMP
       WHERE id = $6`,
      [
        results.total, 
        results.successful, 
        results.failed,
        results.failed > 0 ? 'partial' : 'completed',
        JSON.stringify(results.errors),
        importId
      ]
    );

    // Clean up uploaded file
    fs.unlinkSync(file.path);

    res.json({
      success: true,
      data: {
        totalRows: results.total,
        successfulRows: results.successful,
        failedRows: results.failed,
        errors: results.errors
      }
    });

  } catch (error) {
    console.error('CSV import error:', error);
    
    // Clean up file if it exists
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }

    res.status(500).json({ 
      success: false, 
      error: error.message || 'Import failed' 
    });
  }
});

// ==========================================
// PARSE AND IMPORT CSV
// ==========================================
async function parseAndImportCSV(filePath, type, userId, importId) {
  return new Promise((resolve, reject) => {
    const rows = [];
    const errors = [];
    let rowNumber = 0;

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (data) => {
        rowNumber++;
        rows.push({ ...data, rowNumber });
      })
      .on('end', async () => {
        let successful = 0;
        let failed = 0;

        for (const row of rows) {
          try {
            switch (type) {
              case 'transactions':
                await importTransaction(row, userId);
                break;
              case 'invoices':
                await importInvoice(row, userId);
                break;
              case 'bills':
                await importBill(row, userId);
                break;
              case 'clients':
                await importClient(row, userId);
                break;
              case 'vendors':
                await importVendor(row, userId);
                break;
            }
            successful++;
          } catch (error) {
            failed++;
            errors.push({
              row: row.rowNumber,
              message: error.message,
              data: row
            });
          }
        }

        resolve({
          total: rows.length,
          successful,
          failed,
          errors: errors.slice(0, 100) // Limit errors to first 100
        });
      })
      .on('error', reject);
  });
}

// ==========================================
// IMPORT TRANSACTION
// ==========================================
async function importTransaction(row, userId) {
  // Normalize column names (handle variations)
  const normalizedRow = normalizeColumnNames(row);
  
  // ========================================
  // REVEL POS FORMAT MAPPING
  // ========================================
  // Columns: Order No, Type, Card Type, Last 4 CC Digits, Date, Raw Date, 
  //          Station, Employee, Transaction Id, Transaction Status, 
  //          Amount, Tip, Customer Paid, Customer Change, Total
  
  // Get amount - prioritize Total, then Customer Paid, then Amount
  let amount = parseFloat(
    normalizedRow.total || 
    normalizedRow.customer_paid ||
    normalizedRow.amount || 
    normalizedRow.value || 
    normalizedRow.price ||
    normalizedRow.sale_amount ||
    normalizedRow.sales ||
    normalizedRow.revenue ||
    0
  );

  if (amount === 0) {
    throw new Error('Amount is 0 or missing');
  }

  // Get date - try Raw Date first (ISO format), then Date
  const transactionDate = parseDate(
    normalizedRow.raw_date || 
    normalizedRow.date || 
    normalizedRow.transaction_date || 
    normalizedRow.sale_date ||
    normalizedRow.invoice_date ||
    normalizedRow.created_at
  );

  // Determine transaction type (income vs expense)
  // Negative amounts are refunds (expense), positive are sales (income)
  let transactionType;
  if (amount < 0) {
    transactionType = 'expense'; // Refund
  } else {
    transactionType = 'income';  // Sale
  }

  // Build description from available fields
  const orderNo = normalizedRow.order_no || normalizedRow.order || '';
  const paymentType = normalizedRow.type || '';
  const cardType = normalizedRow.card_type || '';
  const employee = normalizedRow.employee || '';
  const station = normalizedRow.station || '';
  const transactionId = normalizedRow.transaction_id || '';
  
  let description = '';
  if (orderNo) description += `Order #${orderNo}`;
  if (paymentType) description += ` - ${paymentType}`;
  if (cardType && cardType !== 'N/A') description += ` (${cardType})`;
  if (employee) description += ` - ${employee}`;
  if (!description) description = normalizedRow.description || normalizedRow.memo || normalizedRow.notes || 'Transaction';
  description = description.trim();

  // Payment method mapping
  let paymentMethod = null;
  const type = (normalizedRow.type || '').toLowerCase();
  if (type === 'credit') paymentMethod = 'credit_card';
  else if (type === 'cash') paymentMethod = 'cash';
  else if (type === 'debit') paymentMethod = 'debit_card';
  else paymentMethod = normalizedRow.payment_method || normalizedRow.method || null;

  // Check for duplicates based on transaction_id (best), or date + amount + order
  let duplicate;
  if (transactionId) {
    duplicate = await query(
      `SELECT id FROM transactions 
       WHERE user_id = $1 AND reference_number = $2
       LIMIT 1`,
      [userId, transactionId]
    );
  }
  
  if (!duplicate || duplicate.rows.length === 0) {
    duplicate = await query(
      `SELECT id FROM transactions 
       WHERE user_id = $1 
       AND transaction_date = $2 
       AND amount = $3 
       AND description = $4
       LIMIT 1`,
      [userId, transactionDate, Math.abs(amount), description]
    );
  }

  if (duplicate && duplicate.rows.length > 0) {
    throw new Error(`Duplicate transaction: ${transactionId || orderNo || transactionDate}`);
  }

  // Get tip amount if available
  const tipAmount = parseFloat(normalizedRow.tip || 0);

  // Find or create category based on transaction type
  let categoryId = null;
  const categoryName = amount < 0 ? 'Refunds' : 'Sales';
  
  const category = await query(
    `SELECT id FROM categories 
     WHERE user_id = $1 AND LOWER(name) = LOWER($2)
     LIMIT 1`,
    [userId, categoryName]
  );

  if (category.rows.length > 0) {
    categoryId = category.rows[0].id;
  } else {
    // Create the category
    const newCat = await query(
      `INSERT INTO categories (user_id, name, type) VALUES ($1, $2, $3) RETURNING id`,
      [userId, categoryName, transactionType]
    );
    categoryId = newCat.rows[0].id;
  }

  await query(
    `INSERT INTO transactions 
     (user_id, transaction_date, type, category_id, amount, description, payment_method, reference_number, notes, tip_amount, base_amount)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      userId,
      transactionDate,
      transactionType,
      categoryId,
      Math.abs(amount), // Store absolute value (total including tip)
      description,
      paymentMethod,
      transactionId || orderNo || null, // Store transaction ID for duplicate detection
      tipAmount > 0 ? `Tip: $${tipAmount.toFixed(2)}` : null,
      tipAmount, // Store tip amount separately
      Math.abs(amount) - tipAmount // Base amount without tips
    ]
  );
}

// Helper: Normalize column names to lowercase and trim
function normalizeColumnNames(row) {
  const normalized = {};
  for (const key in row) {
    const normalizedKey = key.toLowerCase().trim().replace(/\s+/g, '_');
    normalized[normalizedKey] = row[key]?.toString().trim() || '';
  }
  return normalized;
}

// Helper: Parse various date formats
function parseDate(dateStr) {
  if (!dateStr) return new Date();
  
  // Clean the date string
  dateStr = dateStr.trim();
  
  // Try ISO format first (from Raw Date column like "2025-01-08T17:46:00")
  let date = new Date(dateStr);
  if (!isNaN(date.getTime())) return date;
  
  // Handle MM/DD/YYYY HH:MM format (from Date column)
  // Example: "01/08/2025 17:46"
  const dateTimeMatch = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (dateTimeMatch) {
    const [_, month, day, year, hour, minute, second = 0] = dateTimeMatch;
    date = new Date(year, month - 1, day, hour, minute, second);
    if (!isNaN(date.getTime())) return date;
  }
  
  // Try MM/DD/YYYY format
  const parts = dateStr.split(/[\/\-]/);
  if (parts.length === 3) {
    // Try MM/DD/YYYY
    date = new Date(parts[2], parts[0] - 1, parts[1]);
    if (!isNaN(date.getTime())) return date;
    
    // Try DD/MM/YYYY
    date = new Date(parts[2], parts[1] - 1, parts[0]);
    if (!isNaN(date.getTime())) return date;
  }
  
  return new Date();
}

// ==========================================
// IMPORT INVOICE
// ==========================================
async function importInvoice(row, userId) {
  // Find or create client
  let clientId = null;
  if (row.client_name) {
    let client = await query(
      'SELECT id FROM clients WHERE user_id = $1 AND name = $2 LIMIT 1',
      [userId, row.client_name]
    );

    if (client.rows.length === 0) {
      // Create client
      client = await query(
        'INSERT INTO clients (user_id, name) VALUES ($1, $2) RETURNING id',
        [userId, row.client_name]
      );
    }

    clientId = client.rows[0].id;
  }

  const amount = parseFloat(row.amount) || 0;
  const status = row.status || 'pending';

  await query(
    `INSERT INTO invoices 
     (user_id, client_id, invoice_number, invoice_date, due_date, status, 
      subtotal, total_amount, balance_due)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      userId,
      clientId,
      row.invoice_number || `IMP-${Date.now()}`,
      row.date || new Date(),
      row.due_date || new Date(),
      status,
      amount,
      amount,
      status === 'paid' ? 0 : amount
    ]
  );
}

// ==========================================
// IMPORT BILL
// ==========================================
async function importBill(row, userId) {
  // Find or create vendor
  let vendorId = null;
  if (row.vendor_name) {
    let vendor = await query(
      'SELECT id FROM vendors WHERE user_id = $1 AND name = $2 LIMIT 1',
      [userId, row.vendor_name]
    );

    if (vendor.rows.length === 0) {
      vendor = await query(
        'INSERT INTO vendors (user_id, name) VALUES ($1, $2) RETURNING id',
        [userId, row.vendor_name]
      );
    }

    vendorId = vendor.rows[0].id;
  }

  const amount = parseFloat(row.amount) || 0;
  const status = row.status || 'pending';

  await query(
    `INSERT INTO bills 
     (user_id, vendor_id, bill_number, bill_date, due_date, status,
      subtotal, total_amount, balance_due)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      userId,
      vendorId,
      row.bill_number || `BIMP-${Date.now()}`,
      row.date || new Date(),
      row.due_date || new Date(),
      status,
      amount,
      amount,
      status === 'paid' ? 0 : amount
    ]
  );
}

// ==========================================
// IMPORT CLIENT
// ==========================================
async function importClient(row, userId) {
  // Check if client exists
  const existing = await query(
    'SELECT id FROM clients WHERE user_id = $1 AND email = $2',
    [userId, row.email]
  );

  if (existing.rows.length > 0) {
    // Update existing
    await query(
      `UPDATE clients 
       SET name = $1, phone = $2, company = $3, address = $4,
           city = $5, state = $6, zip_code = $7
       WHERE id = $8`,
      [
        row.name, row.phone, row.company, row.address,
        row.city, row.state, row.zip_code,
        existing.rows[0].id
      ]
    );
  } else {
    // Insert new
    await query(
      `INSERT INTO clients 
       (user_id, name, email, phone, company, address, city, state, zip_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        userId, row.name, row.email, row.phone, row.company,
        row.address, row.city, row.state, row.zip_code
      ]
    );
  }
}

// ==========================================
// IMPORT VENDOR
// ==========================================
async function importVendor(row, userId) {
  const existing = await query(
    'SELECT id FROM vendors WHERE user_id = $1 AND email = $2',
    [userId, row.email]
  );

  if (existing.rows.length > 0) {
    await query(
      `UPDATE vendors 
       SET name = $1, phone = $2, company = $3, address = $4, payment_terms = $5
       WHERE id = $6`,
      [
        row.name, row.phone, row.company, row.address, row.payment_terms,
        existing.rows[0].id
      ]
    );
  } else {
    await query(
      `INSERT INTO vendors 
       (user_id, name, email, phone, company, address, payment_terms)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        userId, row.name, row.email, row.phone, row.company,
        row.address, row.payment_terms
      ]
    );
  }
}

// ==========================================
// GET IMPORT HISTORY
// ==========================================
router.get('/history', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, import_type, file_name, file_size, total_rows,
              successful_rows, failed_rows, status, created_at, completed_at
       FROM csv_imports
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.userId]
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching import history:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch import history' 
    });
  }
});

// ==========================================
// GET IMPORT DETAILS
// ==========================================
router.get('/history/:id', async (req, res) => {
  try {
    const result = await query(
      `SELECT *
       FROM csv_imports
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        error: 'Import not found' 
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching import details:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch import details' 
    });
  }
});

module.exports = router;
