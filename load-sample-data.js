// load-sample-data.js
// Script to load sample expenses and invoices into the database

const fs = require('fs');
const csv = require('csv-parser');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'inverta',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD
});

// Get or create category
async function getOrCreateCategory(userId, categoryName, type) {
  const existing = await pool.query(
    'SELECT id FROM categories WHERE user_id = $1 AND LOWER(name) = LOWER($2)',
    [userId, categoryName]
  );
  
  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }
  
  const result = await pool.query(
    'INSERT INTO categories (user_id, name, type) VALUES ($1, $2, $3) RETURNING id',
    [userId, categoryName, type]
  );
  return result.rows[0].id;
}

// Get or create vendor
async function getOrCreateVendor(userId, vendorName) {
  if (!vendorName) return null;
  
  const existing = await pool.query(
    'SELECT id FROM vendors WHERE user_id = $1 AND LOWER(name) = LOWER($2)',
    [userId, vendorName]
  );
  
  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }
  
  const result = await pool.query(
    'INSERT INTO vendors (user_id, name) VALUES ($1, $2) RETURNING id',
    [userId, vendorName]
  );
  return result.rows[0].id;
}

// Get or create client
async function getOrCreateClient(userId, clientName, clientEmail) {
  if (!clientName) return null;
  
  const existing = await pool.query(
    'SELECT id FROM clients WHERE user_id = $1 AND LOWER(name) = LOWER($2)',
    [userId, clientName]
  );
  
  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }
  
  const result = await pool.query(
    'INSERT INTO clients (user_id, name, email) VALUES ($1, $2, $3) RETURNING id',
    [userId, clientName, clientEmail]
  );
  return result.rows[0].id;
}

// Load expenses
async function loadExpenses(userId) {
  console.log('\n📊 Loading expenses...');
  
  const expenses = [];
  
  await new Promise((resolve, reject) => {
    fs.createReadStream('./sample-data/expenses.csv')
      .pipe(csv())
      .on('data', (row) => expenses.push(row))
      .on('end', resolve)
      .on('error', reject);
  });
  
  let loaded = 0;
  
  for (const expense of expenses) {
    try {
      const categoryId = await getOrCreateCategory(userId, expense.Category, 'expense');
      const vendorId = await getOrCreateVendor(userId, expense.Vendor);
      
      await pool.query(`
        INSERT INTO transactions 
        (user_id, transaction_date, type, category_id, vendor_id, amount, description, payment_method)
        VALUES ($1, $2, 'expense', $3, $4, $5, $6, $7)
      `, [
        userId,
        expense.Date,
        categoryId,
        vendorId,
        parseFloat(expense.Amount),
        expense.Description,
        expense['Payment Method']
      ]);
      
      loaded++;
      console.log(`  ✓ ${expense.Description}: $${expense.Amount}`);
    } catch (error) {
      console.error(`  ✗ Failed: ${expense.Description} - ${error.message}`);
    }
  }
  
  console.log(`\n✅ Loaded ${loaded} expenses`);
  return loaded;
}

// Load invoices
async function loadInvoices(userId) {
  console.log('\n📄 Loading invoices...');
  
  const invoices = [];
  
  await new Promise((resolve, reject) => {
    fs.createReadStream('./sample-data/invoices.csv')
      .pipe(csv())
      .on('data', (row) => invoices.push(row))
      .on('end', resolve)
      .on('error', reject);
  });
  
  let loaded = 0;
  
  for (const invoice of invoices) {
    try {
      const clientId = await getOrCreateClient(
        userId, 
        invoice['Client Name'], 
        invoice['Client Email']
      );
      
      const amount = parseFloat(invoice.Amount);
      const balanceDue = invoice.Status === 'paid' ? 0 : amount;
      
      await pool.query(`
        INSERT INTO invoices 
        (user_id, client_id, invoice_number, invoice_date, due_date, status, subtotal, total_amount, balance_due, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [
        userId,
        clientId,
        invoice['Invoice Number'],
        invoice['Invoice Date'],
        invoice['Due Date'],
        invoice.Status,
        amount,
        amount,
        balanceDue,
        invoice.Description
      ]);
      
      loaded++;
      console.log(`  ✓ ${invoice['Invoice Number']}: $${invoice.Amount} (${invoice.Status})`);
    } catch (error) {
      console.error(`  ✗ Failed: ${invoice['Invoice Number']} - ${error.message}`);
    }
  }
  
  console.log(`\n✅ Loaded ${loaded} invoices`);
  return loaded;
}

// Main function
async function main() {
  console.log('╔════════════════════════════════════════╗');
  console.log('║   Loading Sample Data into Inverta    ║');
  console.log('╚════════════════════════════════════════╝');
  
  try {
    // Get the demo user
    const userResult = await pool.query(
      "SELECT id FROM users WHERE email = 'demo@inverta.com'"
    );
    
    if (userResult.rows.length === 0) {
      console.error('❌ Demo user not found. Please create demo@inverta.com first.');
      process.exit(1);
    }
    
    const userId = userResult.rows[0].id;
    console.log(`\n👤 Using demo user (ID: ${userId})`);
    
    // Load data
    const expenseCount = await loadExpenses(userId);
    const invoiceCount = await loadInvoices(userId);
    
    // Calculate totals
    const totals = await pool.query(`
      SELECT 
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses
      FROM transactions
      WHERE user_id = $1
    `, [userId]);
    
    const outstanding = await pool.query(`
      SELECT SUM(balance_due) as total
      FROM invoices
      WHERE user_id = $1 AND status IN ('pending', 'overdue')
    `, [userId]);
    
    console.log('\n════════════════════════════════════════');
    console.log('📊 SUMMARY:');
    console.log(`   💵 Total Income:     $${parseFloat(totals.rows[0].income || 0).toLocaleString()}`);
    console.log(`   💸 Total Expenses:   $${parseFloat(totals.rows[0].expenses || 0).toLocaleString()}`);
    console.log(`   📄 Outstanding:      $${parseFloat(outstanding.rows[0].total || 0).toLocaleString()}`);
    console.log('════════════════════════════════════════\n');
    
    console.log('✅ Sample data loaded successfully!');
    console.log('   Refresh your dashboard to see the updated numbers.\n');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await pool.end();
  }
}

main();
