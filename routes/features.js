// routes/features.js
// All new feature routes: Payments, Recurring, Tax, Bank, Team, Budget, Inventory, Time, Reports

const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { query } = require('../db/config');

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = '/tmp/uploads/images';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only image files allowed'));
  }
});

// =============================================
// 1. PAYMENT PROCESSING
// =============================================

// Get payment providers
router.get('/payments/providers', async (req, res) => {
  try {
    const result = await query(
      'SELECT id, provider_name, is_active, is_test_mode, merchant_id, created_at FROM payment_providers WHERE user_id = $1',
      [req.userId]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Setup payment provider (Stripe)
router.post('/payments/providers', async (req, res) => {
  try {
    const { provider_name, api_key, is_test_mode } = req.body;
    
    const result = await query(`
      INSERT INTO payment_providers (user_id, provider_name, api_key_encrypted, is_test_mode)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, provider_name) DO UPDATE SET api_key_encrypted = $3, is_test_mode = $4
      RETURNING id
    `, [req.userId, provider_name, api_key, is_test_mode]);
    
    res.json({ success: true, data: { id: result.rows[0].id } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get payment transactions
router.get('/payments/transactions', async (req, res) => {
  try {
    const result = await query(`
      SELECT pt.*, i.invoice_number
      FROM payment_transactions pt
      LEFT JOIN invoices i ON pt.invoice_id = i.id
      WHERE pt.user_id = $1
      ORDER BY pt.created_at DESC
      LIMIT 100
    `, [req.userId]);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create payment link for invoice
router.post('/payments/create-link', async (req, res) => {
  try {
    const { invoice_id, amount } = req.body;
    
    // In production, this would create a Stripe payment link
    // For now, return a mock payment link
    const paymentLink = `https://pay.inverta.app/${invoice_id}?amount=${amount}`;
    
    res.json({ 
      success: true, 
      data: { 
        payment_link: paymentLink,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
      } 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Record payment
router.post('/payments/record', async (req, res) => {
  try {
    const { invoice_id, amount, payment_method, provider, transaction_id } = req.body;
    
    const result = await query(`
      INSERT INTO payment_transactions 
      (user_id, invoice_id, provider, provider_transaction_id, amount, status, payment_method, processed_at)
      VALUES ($1, $2, $3, $4, $5, 'completed', $6, CURRENT_TIMESTAMP)
      RETURNING id
    `, [req.userId, invoice_id, provider || 'manual', transaction_id, amount, payment_method]);
    
    // Update invoice status
    if (invoice_id) {
      await query(`
        UPDATE invoices 
        SET balance_due = balance_due - $1,
            status = CASE WHEN balance_due - $1 <= 0 THEN 'paid' ELSE status END
        WHERE id = $2
      `, [amount, invoice_id]);
    }
    
    res.json({ success: true, data: { id: result.rows[0].id } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 2. RECURRING INVOICES / SUBSCRIPTIONS
// =============================================

// Get recurring invoices
router.get('/recurring-invoices', async (req, res) => {
  try {
    const result = await query(`
      SELECT ri.*, c.name as client_name, c.email as client_email
      FROM recurring_invoices ri
      JOIN clients c ON ri.client_id = c.id
      WHERE ri.user_id = $1
      ORDER BY ri.next_invoice_date ASC
    `, [req.userId]);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create recurring invoice
router.post('/recurring-invoices', async (req, res) => {
  try {
    const { client_id, name, description, frequency, amount, tax_rate, start_date, end_date, auto_send, payment_terms, template_items } = req.body;
    
    const result = await query(`
      INSERT INTO recurring_invoices 
      (user_id, client_id, name, description, frequency, amount, tax_rate, start_date, end_date, next_invoice_date, auto_send, payment_terms, template_items)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $8, $10, $11, $12)
      RETURNING *
    `, [req.userId, client_id, name, description, frequency, amount, tax_rate || 0, start_date, end_date, auto_send, payment_terms || 30, JSON.stringify(template_items || [])]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Generate invoice from recurring
router.post('/recurring-invoices/:id/generate', async (req, res) => {
  try {
    const { id } = req.params;
    
    const recurring = await query(
      'SELECT * FROM recurring_invoices WHERE id = $1 AND user_id = $2',
      [id, req.userId]
    );
    
    if (recurring.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Recurring invoice not found' });
    }
    
    const ri = recurring.rows[0];
    const dueDate = new Date(ri.next_invoice_date);
    dueDate.setDate(dueDate.getDate() + ri.payment_terms);
    
    // Create invoice
    const invoice = await query(`
      INSERT INTO invoices 
      (user_id, client_id, invoice_number, invoice_date, due_date, status, subtotal, tax_amount, total_amount, balance_due, notes)
      VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $8, $9)
      RETURNING *
    `, [
      req.userId,
      ri.client_id,
      `REC-${Date.now()}`,
      ri.next_invoice_date,
      dueDate,
      ri.amount,
      ri.amount * (ri.tax_rate / 100),
      ri.amount * (1 + ri.tax_rate / 100),
      ri.description
    ]);
    
    // Calculate next invoice date
    let nextDate = new Date(ri.next_invoice_date);
    switch (ri.frequency) {
      case 'weekly': nextDate.setDate(nextDate.getDate() + 7); break;
      case 'biweekly': nextDate.setDate(nextDate.getDate() + 14); break;
      case 'monthly': nextDate.setMonth(nextDate.getMonth() + 1); break;
      case 'quarterly': nextDate.setMonth(nextDate.getMonth() + 3); break;
      case 'yearly': nextDate.setFullYear(nextDate.getFullYear() + 1); break;
    }
    
    // Update recurring invoice
    await query(`
      UPDATE recurring_invoices 
      SET next_invoice_date = $1, last_invoice_date = $2, invoices_generated = invoices_generated + 1, total_billed = total_billed + $3
      WHERE id = $4
    `, [nextDate, ri.next_invoice_date, ri.amount, id]);
    
    res.json({ success: true, data: invoice.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get subscriptions
router.get('/subscriptions', async (req, res) => {
  try {
    const result = await query(`
      SELECT s.*, c.name as client_name
      FROM subscriptions s
      JOIN clients c ON s.client_id = c.id
      WHERE s.user_id = $1
      ORDER BY s.created_at DESC
    `, [req.userId]);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 3. TAX CALCULATIONS AND REPORTING
// =============================================

// Get tax rates
router.get('/tax/rates', async (req, res) => {
  try {
    const result = await query(
      'SELECT * FROM tax_rates WHERE user_id = $1 AND is_active = true ORDER BY name',
      [req.userId]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create tax rate
router.post('/tax/rates', async (req, res) => {
  try {
    const { name, rate, type, region, is_default } = req.body;
    
    if (is_default) {
      await query('UPDATE tax_rates SET is_default = false WHERE user_id = $1', [req.userId]);
    }
    
    const result = await query(`
      INSERT INTO tax_rates (user_id, name, rate, type, region, is_default)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [req.userId, name, rate, type, region, is_default]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Calculate tax
router.post('/tax/calculate', async (req, res) => {
  try {
    const { amount, tax_rate_id } = req.body;
    
    let rate = 0;
    if (tax_rate_id) {
      const taxRate = await query('SELECT rate FROM tax_rates WHERE id = $1', [tax_rate_id]);
      if (taxRate.rows.length > 0) rate = parseFloat(taxRate.rows[0].rate);
    }
    
    const taxAmount = amount * rate;
    const total = amount + taxAmount;
    
    res.json({ 
      success: true, 
      data: { 
        subtotal: amount, 
        tax_rate: rate, 
        tax_amount: taxAmount, 
        total 
      } 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Generate tax report
router.get('/tax/report', async (req, res) => {
  try {
    const { start_date, end_date, type } = req.query;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];
    
    // Get income
    const income = await query(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM transactions
      WHERE user_id = $1 AND type = 'income' AND transaction_date BETWEEN $2 AND $3
    `, [req.userId, startDate, endDate]);
    
    // Get expenses (deductible)
    const expenses = await query(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM transactions
      WHERE user_id = $1 AND type = 'expense' AND transaction_date BETWEEN $2 AND $3
    `, [req.userId, startDate, endDate]);
    
    // Get expenses by category
    const expensesByCategory = await query(`
      SELECT c.name as category, SUM(t.amount) as total
      FROM transactions t
      JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = $1 AND t.type = 'expense' AND t.transaction_date BETWEEN $2 AND $3
      GROUP BY c.name
      ORDER BY total DESC
    `, [req.userId, startDate, endDate]);
    
    // Get sales tax collected
    const taxCollected = await query(`
      SELECT COALESCE(SUM(tax_amount), 0) as total
      FROM invoices
      WHERE user_id = $1 AND invoice_date BETWEEN $2 AND $3
    `, [req.userId, startDate, endDate]);
    
    const totalIncome = parseFloat(income.rows[0].total);
    const totalExpenses = parseFloat(expenses.rows[0].total);
    const taxableIncome = totalIncome - totalExpenses;
    
    // Estimate quarterly tax (simple 25% federal + state estimate)
    const estimatedTax = taxableIncome * 0.30;
    
    res.json({
      success: true,
      data: {
        period: { start: startDate, end: endDate },
        total_income: totalIncome,
        total_expenses: totalExpenses,
        taxable_income: taxableIncome,
        tax_collected: parseFloat(taxCollected.rows[0].total),
        estimated_tax_liability: estimatedTax,
        expenses_by_category: expensesByCategory.rows,
        quarterly_estimate: estimatedTax / 4
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 4. BANK ACCOUNT INTEGRATION
// =============================================

// Get linked bank accounts
router.get('/bank/accounts', async (req, res) => {
  try {
    const result = await query(`
      SELECT lba.*, bc.institution_name
      FROM linked_bank_accounts lba
      JOIN bank_connections bc ON lba.connection_id = bc.id
      WHERE lba.user_id = $1 AND lba.is_active = true
    `, [req.userId]);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add manual bank account
router.post('/bank/accounts', async (req, res) => {
  try {
    const { account_name, account_type, mask, current_balance } = req.body;
    
    // Create a manual connection
    const connection = await query(`
      INSERT INTO bank_connections (user_id, institution_name, status)
      VALUES ($1, 'Manual Account', 'active')
      RETURNING id
    `, [req.userId]);
    
    const result = await query(`
      INSERT INTO linked_bank_accounts 
      (user_id, connection_id, account_name, account_type, mask, current_balance)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [req.userId, connection.rows[0].id, account_name, account_type, mask, current_balance]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get bank transactions
router.get('/bank/transactions', async (req, res) => {
  try {
    const { account_id, start_date, end_date, unmatched } = req.query;
    
    let sql = `
      SELECT bt.*, lba.account_name
      FROM bank_transactions bt
      JOIN linked_bank_accounts lba ON bt.bank_account_id = lba.id
      WHERE bt.user_id = $1
    `;
    const params = [req.userId];
    
    if (account_id) {
      params.push(account_id);
      sql += ` AND bt.bank_account_id = $${params.length}`;
    }
    
    if (unmatched === 'true') {
      sql += ' AND bt.is_matched = false AND bt.is_ignored = false';
    }
    
    sql += ' ORDER BY bt.date DESC LIMIT 200';
    
    const result = await query(sql, params);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Match bank transaction to internal transaction
router.post('/bank/transactions/:id/match', async (req, res) => {
  try {
    const { id } = req.params;
    const { transaction_id } = req.body;
    
    await query(`
      UPDATE bank_transactions 
      SET transaction_id = $1, is_matched = true
      WHERE id = $2 AND user_id = $3
    `, [transaction_id, id, req.userId]);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 5. TEAM COLLABORATION
// =============================================

// Get all teams for user
router.get('/teams', async (req, res) => {
  try {
    const result = await query(`
      SELECT t.*, 
             (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as member_count,
             u.merchant_name as owner_name
      FROM teams t
      JOIN users u ON t.user_id = u.id
      WHERE t.user_id = $1 OR t.id IN (SELECT team_id FROM team_members WHERE user_id = $1)
      ORDER BY t.name
    `, [req.userId]);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create team
router.post('/teams', async (req, res) => {
  try {
    const { name, description } = req.body;
    
    const result = await query(`
      INSERT INTO teams (user_id, name, description)
      VALUES ($1, $2, $3)
      RETURNING *
    `, [req.userId, name, description]);
    
    // Add creator as owner
    await query(`
      INSERT INTO team_members (team_id, user_id, role)
      VALUES ($1, $2, 'owner')
    `, [result.rows[0].id, req.userId]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get team members
router.get('/teams/:id/members', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await query(`
      SELECT tm.*, u.merchant_name as name, u.email
      FROM team_members tm
      JOIN users u ON tm.user_id = u.id
      WHERE tm.team_id = $1
      ORDER BY tm.role, u.merchant_name
    `, [id]);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add team member (by email)
router.post('/teams/:id/members', async (req, res) => {
  try {
    const { id } = req.params;
    const { email, role } = req.body;
    
    // Find user by email
    const userResult = await query('SELECT id, merchant_name, email FROM users WHERE email = $1', [email]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'User not found with that email' });
    }
    
    const userId = userResult.rows[0].id;
    
    // Check if already a member
    const existingResult = await query('SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2', [id, userId]);
    if (existingResult.rows.length > 0) {
      return res.status(400).json({ success: false, error: 'User is already a team member' });
    }
    
    const result = await query(`
      INSERT INTO team_members (team_id, user_id, role)
      VALUES ($1, $2, $3)
      RETURNING *
    `, [id, userId, role || 'member']);
    
    res.json({ success: true, data: { ...result.rows[0], ...userResult.rows[0] } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Remove team member
router.delete('/teams/:teamId/members/:memberId', async (req, res) => {
  try {
    const { teamId, memberId } = req.params;
    
    await query('DELETE FROM team_members WHERE team_id = $1 AND id = $2', [teamId, memberId]);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get comments for an entity
router.get('/comments/:entity_type/:entity_id', async (req, res) => {
  try {
    const { entity_type, entity_id } = req.params;
    
    const result = await query(`
      SELECT c.*, u.merchant_name as author_name, u.email as author_email
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.entity_type = $1 AND c.entity_id = $2
      ORDER BY c.created_at ASC
    `, [entity_type, entity_id]);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add comment
router.post('/comments', async (req, res) => {
  try {
    const { entity_type, entity_id, content, is_internal } = req.body;
    
    const result = await query(`
      INSERT INTO comments (user_id, entity_type, entity_id, content, is_internal)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [req.userId, entity_type, entity_id, content, is_internal !== false]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get tasks
router.get('/tasks', async (req, res) => {
  try {
    const { status, assigned_to } = req.query;
    
    let sql = `
      SELECT ta.*, u.merchant_name as assignee_name
      FROM task_assignments ta
      LEFT JOIN users u ON ta.assigned_to = u.id
      WHERE ta.user_id = $1 OR ta.assigned_to = $1
    `;
    const params = [req.userId];
    
    if (status) {
      params.push(status);
      sql += ` AND ta.status = $${params.length}`;
    }
    
    sql += ' ORDER BY ta.due_date ASC NULLS LAST, ta.priority DESC';
    
    const result = await query(sql, params);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create task
router.post('/tasks', async (req, res) => {
  try {
    const { entity_type, entity_id, title, description, assigned_to, due_date, priority } = req.body;
    
    const result = await query(`
      INSERT INTO task_assignments 
      (user_id, entity_type, entity_id, title, description, assigned_to, due_date, priority)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [req.userId, entity_type, entity_id, title, description, assigned_to, due_date, priority || 'medium']);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update task status
router.patch('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    
    const completedAt = status === 'completed' ? 'CURRENT_TIMESTAMP' : 'NULL';
    
    await query(`
      UPDATE task_assignments 
      SET status = $1, completed_at = ${status === 'completed' ? 'CURRENT_TIMESTAMP' : 'NULL'}
      WHERE id = $2 AND (user_id = $3 OR assigned_to = $3)
    `, [status, id, req.userId]);
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get activity feed
router.get('/activity', async (req, res) => {
  try {
    const result = await query(`
      SELECT af.*, u.merchant_name as user_name
      FROM activity_feed af
      JOIN users u ON af.user_id = u.id
      WHERE af.user_id = $1
      ORDER BY af.created_at DESC
      LIMIT 50
    `, [req.userId]);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 6. BUDGET TRACKING AND FORECASTING
// =============================================

// Get budgets
router.get('/budgets', async (req, res) => {
  try {
    const result = await query(`
      SELECT b.*, c.name as category_name,
             (SELECT COALESCE(SUM(t.amount), 0) 
              FROM transactions t 
              WHERE t.user_id = b.user_id 
                AND t.type = 'expense'
                AND (b.category_id IS NULL OR t.category_id = b.category_id)
                AND t.transaction_date BETWEEN b.start_date AND b.end_date) as spent
      FROM budgets b
      LEFT JOIN categories c ON b.category_id = c.id
      WHERE b.user_id = $1 AND b.is_active = true
      ORDER BY b.end_date ASC
    `, [req.userId]);
    
    const budgets = result.rows.map(b => ({
      ...b,
      spent: parseFloat(b.spent),
      remaining: parseFloat(b.amount) - parseFloat(b.spent),
      percentage_used: ((parseFloat(b.spent) / parseFloat(b.amount)) * 100).toFixed(1)
    }));
    
    res.json({ success: true, data: budgets });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create budget
router.post('/budgets', async (req, res) => {
  try {
    const { name, budget_type, category_id, amount, start_date, end_date, alert_threshold } = req.body;
    
    const result = await query(`
      INSERT INTO budgets (user_id, name, budget_type, category_id, amount, start_date, end_date, alert_threshold)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [req.userId, name, budget_type, category_id, amount, start_date, end_date, alert_threshold || 80]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get forecasts
router.get('/forecasts', async (req, res) => {
  try {
    const { type } = req.query;
    
    // Get historical data for forecasting
    const historical = await query(`
      SELECT 
        DATE_TRUNC('month', transaction_date) as month,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses
      FROM transactions
      WHERE user_id = $1 AND transaction_date >= CURRENT_DATE - INTERVAL '12 months'
      GROUP BY DATE_TRUNC('month', transaction_date)
      ORDER BY month
    `, [req.userId]);
    
    // Simple linear forecast for next 3 months
    const data = historical.rows;
    const forecasts = [];
    
    if (data.length >= 3) {
      const avgIncome = data.reduce((sum, d) => sum + parseFloat(d.income), 0) / data.length;
      const avgExpenses = data.reduce((sum, d) => sum + parseFloat(d.expenses), 0) / data.length;
      
      for (let i = 1; i <= 3; i++) {
        const futureMonth = new Date();
        futureMonth.setMonth(futureMonth.getMonth() + i);
        
        forecasts.push({
          month: futureMonth.toISOString().substr(0, 7),
          predicted_income: avgIncome * (1 + (Math.random() * 0.1 - 0.05)), // +/- 5% variance
          predicted_expenses: avgExpenses * (1 + (Math.random() * 0.1 - 0.05)),
          confidence: 75 - (i * 10) // Decreasing confidence
        });
      }
    }
    
    res.json({ 
      success: true, 
      data: { 
        historical: data,
        forecasts 
      } 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 7. INVENTORY MANAGEMENT WITH IMAGE AI
// =============================================

// Get inventory with images
router.get('/inventory', async (req, res) => {
  try {
    const result = await query(`
      SELECT p.*, c.name as category_name,
             (SELECT json_agg(pi.*) FROM product_images pi WHERE pi.product_id = p.id) as images
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.user_id = $1 AND p.is_active = true
      ORDER BY p.name
    `, [req.userId]);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Upload product image with AI analysis
router.post('/inventory/:id/image', upload.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    const file = req.file;
    
    if (!file) {
      return res.status(400).json({ success: false, error: 'No image uploaded' });
    }
    
    // Simulated AI image analysis (in production, use Google Vision, AWS Rekognition, or OpenAI)
    const aiAnalysis = simulateImageAnalysis(file);
    
    const imageUrl = `/uploads/images/${file.filename}`;
    
    const result = await query(`
      INSERT INTO product_images 
      (product_id, image_url, is_primary, ai_analysis, detected_labels, upload_source, file_size)
      VALUES ($1, $2, true, $3, $4, 'manual', $5)
      RETURNING *
    `, [id, imageUrl, JSON.stringify(aiAnalysis), aiAnalysis.labels, file.size]);
    
    // Update product with detected items
    await query(`
      UPDATE products SET image_url = $1, detected_items = $2 WHERE id = $3
    `, [imageUrl, JSON.stringify(aiAnalysis), id]);
    
    res.json({ 
      success: true, 
      data: {
        image: result.rows[0],
        ai_analysis: aiAnalysis
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Simulated AI image analysis
function simulateImageAnalysis(file) {
  // In production, this would call an actual AI service
  const possibleLabels = [
    ['product', 'packaging', 'retail'],
    ['food', 'beverage', 'consumable'],
    ['electronic', 'device', 'gadget'],
    ['office', 'supply', 'equipment'],
    ['clothing', 'apparel', 'textile']
  ];
  
  const randomLabels = possibleLabels[Math.floor(Math.random() * possibleLabels.length)];
  
  return {
    labels: randomLabels,
    confidence: 0.85 + Math.random() * 0.1,
    detected_text: [],
    colors: ['#3B82F6', '#10B981', '#F59E0B'],
    suggested_category: randomLabels[0],
    analysis_timestamp: new Date().toISOString()
  };
}

// Run inventory count
router.post('/inventory/count', async (req, res) => {
  try {
    const { name } = req.body;
    
    // Get all products
    const products = await query(
      'SELECT id, name, current_stock FROM products WHERE user_id = $1 AND is_active = true',
      [req.userId]
    );
    
    // Create count
    const count = await query(`
      INSERT INTO inventory_counts (user_id, name, count_date, total_products)
      VALUES ($1, $2, CURRENT_DATE, $3)
      RETURNING *
    `, [req.userId, name || `Count ${new Date().toLocaleDateString()}`, products.rows.length]);
    
    // Create count items
    for (const product of products.rows) {
      await query(`
        INSERT INTO inventory_count_items (count_id, product_id, expected_quantity)
        VALUES ($1, $2, $3)
      `, [count.rows[0].id, product.id, product.current_stock]);
    }
    
    res.json({ success: true, data: count.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get suppliers
router.get('/inventory/suppliers', async (req, res) => {
  try {
    const result = await query(
      'SELECT * FROM suppliers WHERE user_id = $1 AND is_active = true ORDER BY name',
      [req.userId]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 8. TIME TRACKING
// =============================================

// Get projects
router.get('/projects', async (req, res) => {
  try {
    const result = await query(`
      SELECT p.*, c.name as client_name,
             (SELECT COALESCE(SUM(duration_minutes), 0) FROM time_entries WHERE project_id = p.id) as total_minutes,
             (SELECT COUNT(*) FROM time_entries WHERE project_id = p.id) as entry_count
      FROM projects p
      LEFT JOIN clients c ON p.client_id = c.id
      WHERE p.user_id = $1
      ORDER BY p.status, p.name
    `, [req.userId]);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create project
router.post('/projects', async (req, res) => {
  try {
    const { name, client_id, description, budget_hours, budget_amount, hourly_rate, start_date, end_date, color } = req.body;
    
    const result = await query(`
      INSERT INTO projects 
      (user_id, client_id, name, description, budget_hours, budget_amount, hourly_rate, start_date, end_date, color)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [req.userId, client_id, name, description, budget_hours, budget_amount, hourly_rate, start_date, end_date, color || '#3B82F6']);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get time entries
router.get('/time-entries', async (req, res) => {
  try {
    const { project_id, start_date, end_date, unbilled } = req.query;
    
    let sql = `
      SELECT te.*, p.name as project_name, p.color as project_color, c.name as client_name
      FROM time_entries te
      LEFT JOIN projects p ON te.project_id = p.id
      LEFT JOIN clients c ON te.client_id = c.id
      WHERE te.user_id = $1
    `;
    const params = [req.userId];
    
    if (project_id) {
      params.push(project_id);
      sql += ` AND te.project_id = $${params.length}`;
    }
    
    if (start_date) {
      params.push(start_date);
      sql += ` AND te.start_time >= $${params.length}`;
    }
    
    if (end_date) {
      params.push(end_date);
      sql += ` AND te.start_time <= $${params.length}`;
    }
    
    if (unbilled === 'true') {
      sql += ' AND te.is_billable = true AND te.is_billed = false';
    }
    
    sql += ' ORDER BY te.start_time DESC LIMIT 200';
    
    const result = await query(sql, params);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start timer
router.post('/time-entries/start', async (req, res) => {
  try {
    const { project_id, client_id, description } = req.body;
    
    // Stop any running timers
    await query(`
      UPDATE time_entries 
      SET is_running = false, 
          end_time = CURRENT_TIMESTAMP,
          duration_minutes = EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - start_time)) / 60
      WHERE user_id = $1 AND is_running = true
    `, [req.userId]);
    
    // Get hourly rate from project
    let hourlyRate = null;
    if (project_id) {
      const project = await query('SELECT hourly_rate FROM projects WHERE id = $1', [project_id]);
      if (project.rows.length > 0) hourlyRate = project.rows[0].hourly_rate;
    }
    
    const result = await query(`
      INSERT INTO time_entries (user_id, project_id, client_id, description, start_time, hourly_rate, is_running)
      VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, true)
      RETURNING *
    `, [req.userId, project_id, client_id, description, hourlyRate]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Stop timer
router.post('/time-entries/stop', async (req, res) => {
  try {
    const result = await query(`
      UPDATE time_entries 
      SET is_running = false, 
          end_time = CURRENT_TIMESTAMP,
          duration_minutes = EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - start_time)) / 60
      WHERE user_id = $1 AND is_running = true
      RETURNING *
    `, [req.userId]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'No running timer' });
    }
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add manual time entry
router.post('/time-entries', async (req, res) => {
  try {
    const { project_id, client_id, description, start_time, end_time, duration_minutes, hourly_rate, is_billable } = req.body;
    
    const result = await query(`
      INSERT INTO time_entries 
      (user_id, project_id, client_id, description, start_time, end_time, duration_minutes, hourly_rate, is_billable)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [req.userId, project_id, client_id, description, start_time, end_time, duration_minutes, hourly_rate, is_billable !== false]);
    
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get running timer
router.get('/time-entries/running', async (req, res) => {
  try {
    const result = await query(`
      SELECT te.*, p.name as project_name, p.color as project_color
      FROM time_entries te
      LEFT JOIN projects p ON te.project_id = p.id
      WHERE te.user_id = $1 AND te.is_running = true
      LIMIT 1
    `, [req.userId]);
    
    res.json({ success: true, data: result.rows[0] || null });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =============================================
// 9. GRAPHICAL REPORTS
// =============================================

// P&L Report
router.get('/reports/pnl', async (req, res) => {
  try {
    const { start_date, end_date, grouping } = req.query;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];
    const group = grouping || 'monthly';
    
    let dateFormat;
    switch (group) {
      case 'daily': dateFormat = 'YYYY-MM-DD'; break;
      case 'weekly': dateFormat = 'IYYY-IW'; break;
      case 'yearly': dateFormat = 'YYYY'; break;
      default: dateFormat = 'YYYY-MM';
    }
    
    const result = await query(`
      SELECT 
        TO_CHAR(transaction_date, '${dateFormat}') as period,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses,
        SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) as profit
      FROM transactions
      WHERE user_id = $1 AND transaction_date BETWEEN $2 AND $3
      GROUP BY TO_CHAR(transaction_date, '${dateFormat}')
      ORDER BY period
    `, [req.userId, startDate, endDate]);
    
    // Calculate totals
    const totals = result.rows.reduce((acc, row) => ({
      income: acc.income + parseFloat(row.income),
      expenses: acc.expenses + parseFloat(row.expenses),
      profit: acc.profit + parseFloat(row.profit)
    }), { income: 0, expenses: 0, profit: 0 });
    
    res.json({
      success: true,
      data: {
        period: { start: startDate, end: endDate },
        grouping: group,
        chart_data: result.rows,
        totals
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Expense breakdown report
router.get('/reports/expenses', async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];
    
    const byCategory = await query(`
      SELECT c.name as category, SUM(t.amount) as total, COUNT(*) as count
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = $1 AND t.type = 'expense' AND t.transaction_date BETWEEN $2 AND $3
      GROUP BY c.name
      ORDER BY total DESC
    `, [req.userId, startDate, endDate]);
    
    const byMonth = await query(`
      SELECT TO_CHAR(transaction_date, 'YYYY-MM') as month, SUM(amount) as total
      FROM transactions
      WHERE user_id = $1 AND type = 'expense' AND transaction_date BETWEEN $2 AND $3
      GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
      ORDER BY month
    `, [req.userId, startDate, endDate]);
    
    const byPaymentMethod = await query(`
      SELECT COALESCE(payment_method, 'Other') as method, SUM(amount) as total
      FROM transactions
      WHERE user_id = $1 AND type = 'expense' AND transaction_date BETWEEN $2 AND $3
      GROUP BY payment_method
      ORDER BY total DESC
    `, [req.userId, startDate, endDate]);
    
    res.json({
      success: true,
      data: {
        by_category: byCategory.rows,
        by_month: byMonth.rows,
        by_payment_method: byPaymentMethod.rows,
        total: byCategory.rows.reduce((sum, c) => sum + parseFloat(c.total), 0)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Income report with tips breakdown
router.get('/reports/income', async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    const startDate = start_date || new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0];
    const endDate = end_date || new Date().toISOString().split('T')[0];
    
    const byMonth = await query(`
      SELECT 
        TO_CHAR(transaction_date, 'YYYY-MM') as month,
        SUM(amount) as total_income,
        SUM(COALESCE(tip_amount, 0)) as tips,
        SUM(amount - COALESCE(tip_amount, 0)) as income_without_tips
      FROM transactions
      WHERE user_id = $1 AND type = 'income' AND transaction_date BETWEEN $2 AND $3
      GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
      ORDER BY month
    `, [req.userId, startDate, endDate]);
    
    const byCategory = await query(`
      SELECT c.name as category, SUM(t.amount) as total, SUM(COALESCE(t.tip_amount, 0)) as tips
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = $1 AND t.type = 'income' AND t.transaction_date BETWEEN $2 AND $3
      GROUP BY c.name
      ORDER BY total DESC
    `, [req.userId, startDate, endDate]);
    
    const byPaymentMethod = await query(`
      SELECT COALESCE(payment_method, 'Other') as method, SUM(amount) as total, SUM(COALESCE(tip_amount, 0)) as tips
      FROM transactions
      WHERE user_id = $1 AND type = 'income' AND transaction_date BETWEEN $2 AND $3
      GROUP BY payment_method
      ORDER BY total DESC
    `, [req.userId, startDate, endDate]);
    
    // Calculate totals
    const totals = byMonth.rows.reduce((acc, row) => ({
      total_income: acc.total_income + parseFloat(row.total_income),
      tips: acc.tips + parseFloat(row.tips),
      income_without_tips: acc.income_without_tips + parseFloat(row.income_without_tips)
    }), { total_income: 0, tips: 0, income_without_tips: 0 });
    
    res.json({
      success: true,
      data: {
        by_month: byMonth.rows,
        by_category: byCategory.rows,
        by_payment_method: byPaymentMethod.rows,
        totals
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Dashboard summary for charts
router.get('/reports/summary', async (req, res) => {
  try {
    // Last 12 months P&L
    const monthlyPnL = await query(`
      SELECT 
        TO_CHAR(transaction_date, 'YYYY-MM') as month,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses
      FROM transactions
      WHERE user_id = $1 AND transaction_date >= CURRENT_DATE - INTERVAL '12 months'
      GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
      ORDER BY month
    `, [req.userId]);
    
    // Top expense categories
    const topExpenses = await query(`
      SELECT c.name as category, SUM(t.amount) as total
      FROM transactions t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = $1 AND t.type = 'expense' AND t.transaction_date >= CURRENT_DATE - INTERVAL '90 days'
      GROUP BY c.name
      ORDER BY total DESC
      LIMIT 5
    `, [req.userId]);
    
    // Income with tips
    const incomeBreakdown = await query(`
      SELECT 
        SUM(amount) as total_income,
        SUM(COALESCE(tip_amount, 0)) as total_tips,
        SUM(amount - COALESCE(tip_amount, 0)) as income_without_tips
      FROM transactions
      WHERE user_id = $1 AND type = 'income' AND transaction_date >= CURRENT_DATE - INTERVAL '90 days'
    `, [req.userId]);
    
    // Invoice status breakdown
    const invoiceStatus = await query(`
      SELECT status, COUNT(*) as count, SUM(balance_due) as amount
      FROM invoices
      WHERE user_id = $1
      GROUP BY status
    `, [req.userId]);
    
    res.json({
      success: true,
      data: {
        monthly_pnl: monthlyPnL.rows,
        top_expenses: topExpenses.rows,
        income_breakdown: incomeBreakdown.rows[0],
        invoice_status: invoiceStatus.rows
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
