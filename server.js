// server.js
// Main Express server for Inverta

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const path = require('path');
require('dotenv').config();

const db = require('./db/config');
const models = require('./db/models');
const { authMiddleware, checkPermission } = require('./middleware/auth');

// Import routes
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const importRoutes = require('./routes/import');
// Use local chatbot (no API required) - switch to './routes/chatbot' for Anthropic API
const chatbotRoutes = require('./routes/chatbot-local');
const featuresRoutes = require('./routes/features');

const app = express();
const PORT = process.env.PORT || 3000;

// ==========================================
// MIDDLEWARE
// ==========================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdn.tailwindcss.com", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "http://localhost:3000"],
    },
  },
}));
app.use(cors());
app.use(compression());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/public', express.static(path.join(__dirname, 'public')));

// ==========================================
// HTML PAGES (MUST BE FIRST!)
// ==========================================

// Serve all frontend routes with the same app.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

app.get('/staff', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

app.get('/import', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

// ==========================================
// PUBLIC API ROUTES
// ==========================================
app.use('/api/auth', authRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// ==========================================
// PROTECTED API ROUTES
// ==========================================
app.use('/api/admin', authMiddleware, adminRoutes);
app.use('/api/import', authMiddleware, importRoutes);
app.use('/api/chatbot', authMiddleware, chatbotRoutes);
app.use('/api/features', authMiddleware, featuresRoutes);

// Serve uploaded images
app.use('/uploads', express.static('/tmp/uploads'));

// Transactions
app.get('/api/transactions', authMiddleware, async (req, res) => {
  try {
    const filters = {
      type: req.query.type,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      limit: req.query.limit ? parseInt(req.query.limit) : null
    };
    
    const transactions = await models.Transactions.findByUser(req.userId, filters);
    res.json({ success: true, data: transactions });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch transactions' });
  }
});

app.post('/api/transactions', authMiddleware, async (req, res) => {
  try {
    const transaction = await models.Transactions.create({
      user_id: req.userId,
      ...req.body
    });
    
    res.status(201).json({ success: true, data: transaction });
  } catch (error) {
    console.error('Error creating transaction:', error);
    res.status(500).json({ success: false, error: 'Failed to create transaction' });
  }
});

app.get('/api/transactions/summary', authMiddleware, async (req, res) => {
  try {
    const startDate = req.query.startDate || new Date(new Date().getFullYear(), 0, 1);
    const endDate = req.query.endDate || new Date();
    
    const summary = await models.Transactions.getSummary(req.userId, startDate, endDate);
    res.json({ success: true, data: summary });
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch summary' });
  }
});

// Invoices
app.get('/api/invoices', authMiddleware, async (req, res) => {
  try {
    const filters = {
      status: req.query.status
    };
    
    const invoices = await models.Invoices.findByUser(req.userId, filters);
    res.json({ success: true, data: invoices });
  } catch (error) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch invoices' });
  }
});

app.get('/api/invoices/:id', authMiddleware, async (req, res) => {
  try {
    const invoice = await models.Invoices.findById(req.params.id, req.userId);
    
    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }
    
    res.json({ success: true, data: invoice });
  } catch (error) {
    console.error('Error fetching invoice:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch invoice' });
  }
});

app.post('/api/invoices', authMiddleware, async (req, res) => {
  try {
    const invoice = await models.Invoices.create({
      user_id: req.userId,
      ...req.body
    });
    
    res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    console.error('Error creating invoice:', error);
    res.status(500).json({ success: false, error: 'Failed to create invoice' });
  }
});

app.get('/api/invoices/outstanding/total', authMiddleware, async (req, res) => {
  try {
    const total = await models.Invoices.getOutstanding(req.userId);
    res.json({ success: true, data: { total } });
  } catch (error) {
    console.error('Error fetching outstanding total:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch outstanding total' });
  }
});

// Clients
app.get('/api/clients', authMiddleware, async (req, res) => {
  try {
    const clients = await models.Clients.findByUser(req.userId);
    res.json({ success: true, data: clients });
  } catch (error) {
    console.error('Error fetching clients:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch clients' });
  }
});

app.post('/api/clients', authMiddleware, async (req, res) => {
  try {
    const client = await models.Clients.create({
      user_id: req.userId,
      ...req.body
    });
    
    res.status(201).json({ success: true, data: client });
  } catch (error) {
    console.error('Error creating client:', error);
    res.status(500).json({ success: false, error: 'Failed to create client' });
  }
});

app.put('/api/clients/:id', authMiddleware, async (req, res) => {
  try {
    const client = await models.Clients.update(req.params.id, req.userId, req.body);
    
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found' });
    }
    
    res.json({ success: true, data: client });
  } catch (error) {
    console.error('Error updating client:', error);
    res.status(500).json({ success: false, error: 'Failed to update client' });
  }
});

// Categories
app.get('/api/categories', authMiddleware, async (req, res) => {
  try {
    const type = req.query.type;
    const categories = await models.Categories.findByUser(req.userId, type);
    res.json({ success: true, data: categories });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch categories' });
  }
});

app.post('/api/categories', authMiddleware, async (req, res) => {
  try {
    const category = await models.Categories.create({
      user_id: req.userId,
      ...req.body
    });
    
    res.status(201).json({ success: true, data: category });
  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({ success: false, error: 'Failed to create category' });
  }
});

// Reports
app.get('/api/reports/profit-loss', authMiddleware, async (req, res) => {
  try {
    const startDate = req.query.startDate || new Date(new Date().getFullYear(), 0, 1);
    const endDate = req.query.endDate || new Date();
    
    const report = await models.Reports.getProfitLoss(req.userId, startDate, endDate);
    res.json({ success: true, data: report });
  } catch (error) {
    console.error('Error generating P&L report:', error);
    res.status(500).json({ success: false, error: 'Failed to generate report' });
  }
});

app.get('/api/reports/monthly', authMiddleware, async (req, res) => {
  try {
    const months = req.query.months ? parseInt(req.query.months) : 12;
    const report = await models.Reports.getMonthlyComparison(req.userId, months);
    res.json({ success: true, data: report });
  } catch (error) {
    console.error('Error generating monthly report:', error);
    res.status(500).json({ success: false, error: 'Failed to generate report' });
  }
});

// Dashboard
app.get('/api/dashboard', authMiddleware, async (req, res) => {
  try {
    // Use a very wide date range to capture all transactions (all-time view)
    const startDate = new Date('2020-01-01');  // Far enough back to include all data
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + 1); // Include future dates just in case
    
    const [summary, recentTransactions, invoices, clients] = await Promise.all([
      models.Transactions.getSummary(req.userId, startDate, endDate),
      models.Transactions.findByUser(req.userId, { limit: 10 }),
      models.Invoices.findByUser(req.userId),
      models.Clients.findByUser(req.userId)
    ]);
    
    const outstanding = await models.Invoices.getOutstanding(req.userId);
    
    res.json({
      success: true,
      data: {
        metrics: {
          ...summary,
          outstanding
        },
        recentTransactions,
        invoices: invoices.slice(0, 5),
        clients: clients.slice(0, 5)
      }
    });
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch dashboard data' });
  }
});

// ==========================================
// ERROR HANDLING - MUST BE LAST
// ==========================================

// 404 for API routes only
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, error: 'API route not found' });
});

// Catch-all for any other routes - send to app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'app.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    success: false, 
    error: process.env.NODE_ENV === 'production' 
      ? 'Internal server error' 
      : err.message 
  });
});

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════╗
║      Inverta Server Started  🚀          ║
╚═══════════════════════════════════════════╝

🌐 Server running on: http://localhost:${PORT}
📊 Environment: ${process.env.NODE_ENV || 'development'}
🗄️  Database: ${process.env.DB_NAME || 'inverta'}

Available Pages:
  🏠 Landing:  http://localhost:${PORT}/
  🔐 Login:    http://localhost:${PORT}/login
  📝 Register: http://localhost:${PORT}/register
  📊 Dashboard:http://localhost:${PORT}/dashboard

API Endpoints:
  ✓ GET  /api/health
  ✓ GET  /api/dashboard
  ✓ GET  /api/transactions
  ✓ POST /api/transactions
  ✓ GET  /api/invoices
  ✓ POST /api/invoices
  ✓ GET  /api/clients
  ✓ POST /api/clients
  
Press Ctrl+C to stop
  `);
});

module.exports = app;
