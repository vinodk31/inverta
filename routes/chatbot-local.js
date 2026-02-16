// routes/chatbot-local.js
// Rule-based local chatbot - NO API REQUIRED
// Answers common accounting questions using database data

const express = require('express');
const router = express.Router();
const { query } = require('../db/config');

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// Format currency
const formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(amount || 0);
};

// Format date
const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

// Get financial summary
const getFinancialSummary = async (userId, days = 90) => {
  const result = await query(`
    SELECT 
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expenses,
      COUNT(*) as transaction_count
    FROM transactions
    WHERE user_id = $1 
      AND transaction_date >= CURRENT_DATE - INTERVAL '${days} days'
  `, [userId]);
  
  return result.rows[0];
};

// Get all-time summary
const getAllTimeSummary = async (userId) => {
  const result = await query(`
    SELECT 
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expenses,
      COUNT(*) as transaction_count,
      MIN(transaction_date) as first_transaction,
      MAX(transaction_date) as last_transaction
    FROM transactions
    WHERE user_id = $1
  `, [userId]);
  
  return result.rows[0];
};

// Get invoice summary
const getInvoiceSummary = async (userId) => {
  const result = await query(`
    SELECT 
      COUNT(*) as total_invoices,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
      SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END) as overdue_count,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid_count,
      SUM(balance_due) as total_outstanding,
      SUM(total_amount) as total_invoiced
    FROM invoices
    WHERE user_id = $1
  `, [userId]);
  
  return result.rows[0];
};

// Get top categories
const getTopCategories = async (userId, type = 'expense', limit = 5) => {
  const result = await query(`
    SELECT 
      c.name as category,
      SUM(t.amount) as total,
      COUNT(*) as count
    FROM transactions t
    JOIN categories c ON t.category_id = c.id
    WHERE t.user_id = $1 AND t.type = $2
    GROUP BY c.name
    ORDER BY total DESC
    LIMIT $3
  `, [userId, type, limit]);
  
  return result.rows;
};

// Get recent transactions
const getRecentTransactions = async (userId, limit = 5) => {
  const result = await query(`
    SELECT 
      t.transaction_date,
      t.type,
      t.amount,
      t.description,
      c.name as category
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE t.user_id = $1
    ORDER BY t.transaction_date DESC
    LIMIT $2
  `, [userId, limit]);
  
  return result.rows;
};

// Get monthly breakdown
const getMonthlyBreakdown = async (userId, months = 6) => {
  const result = await query(`
    SELECT 
      TO_CHAR(transaction_date, 'YYYY-MM') as month,
      SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income,
      SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expenses
    FROM transactions
    WHERE user_id = $1 
      AND transaction_date >= CURRENT_DATE - INTERVAL '${months} months'
    GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
    ORDER BY month DESC
  `, [userId]);
  
  return result.rows;
};

// Get client summary
const getClientSummary = async (userId) => {
  const result = await query(`
    SELECT COUNT(*) as total_clients
    FROM clients
    WHERE user_id = $1 AND is_active = true
  `, [userId]);
  
  return result.rows[0];
};

// ==========================================
// INTENT MATCHING
// ==========================================

const matchIntent = (message) => {
  const msg = message.toLowerCase().trim();
  
  // Revenue/Income queries
  if (msg.match(/\b(revenue|income|sales|earnings|money (made|earned)|how much (did i|have i) (make|earn))\b/)) {
    if (msg.match(/\b(today|this day)\b/)) return { intent: 'revenue', period: 'today' };
    if (msg.match(/\b(this week|weekly)\b/)) return { intent: 'revenue', period: 'week' };
    if (msg.match(/\b(this month|monthly)\b/)) return { intent: 'revenue', period: 'month' };
    if (msg.match(/\b(this year|yearly|annual)\b/)) return { intent: 'revenue', period: 'year' };
    if (msg.match(/\b(all time|total|overall|ever)\b/)) return { intent: 'revenue', period: 'all' };
    return { intent: 'revenue', period: '90days' };
  }
  
  // Expense queries
  if (msg.match(/\b(expense|spending|spent|costs?|expenditure)\b/)) {
    if (msg.match(/\b(today|this day)\b/)) return { intent: 'expenses', period: 'today' };
    if (msg.match(/\b(this week|weekly)\b/)) return { intent: 'expenses', period: 'week' };
    if (msg.match(/\b(this month|monthly)\b/)) return { intent: 'expenses', period: 'month' };
    if (msg.match(/\b(this year|yearly|annual)\b/)) return { intent: 'expenses', period: 'year' };
    if (msg.match(/\b(all time|total|overall|ever)\b/)) return { intent: 'expenses', period: 'all' };
    if (msg.match(/\b(top|biggest|largest|highest)\b/)) return { intent: 'top_expenses' };
    return { intent: 'expenses', period: '90days' };
  }
  
  // Profit queries
  if (msg.match(/\b(profit|net|margin|bottom line|earnings after)\b/)) {
    if (msg.match(/\b(all time|total|overall|ever)\b/)) return { intent: 'profit', period: 'all' };
    return { intent: 'profit', period: '90days' };
  }
  
  // Invoice queries
  if (msg.match(/\b(invoice|invoices|outstanding|owed|receivable|due|unpaid)\b/)) {
    if (msg.match(/\b(overdue|late|past due)\b/)) return { intent: 'invoices_overdue' };
    if (msg.match(/\b(pending|waiting|unpaid)\b/)) return { intent: 'invoices_pending' };
    return { intent: 'invoices_summary' };
  }
  
  // Transaction queries
  if (msg.match(/\b(transaction|recent|latest|last)\b/)) {
    return { intent: 'recent_transactions' };
  }
  
  // Monthly/trend queries
  if (msg.match(/\b(monthly|trend|breakdown|over time|by month)\b/)) {
    return { intent: 'monthly_breakdown' };
  }
  
  // Summary/overview queries
  if (msg.match(/\b(summary|overview|dashboard|how am i doing|status|report)\b/)) {
    return { intent: 'summary' };
  }
  
  // Client queries
  if (msg.match(/\b(client|customer|how many clients)\b/)) {
    return { intent: 'clients' };
  }
  
  // Help
  if (msg.match(/\b(help|what can you|commands|options)\b/)) {
    return { intent: 'help' };
  }
  
  // Greeting
  if (msg.match(/^(hi|hello|hey|good morning|good afternoon|good evening)/)) {
    return { intent: 'greeting' };
  }
  
  return { intent: 'unknown' };
};

// ==========================================
// RESPONSE GENERATORS
// ==========================================

const generateResponse = async (userId, intent, details = {}) => {
  try {
    switch (intent) {
      case 'greeting': {
        const summary = await getAllTimeSummary(userId);
        return {
          message: `👋 Hello! I'm your accounting assistant. Here's a quick overview:\n\n` +
            `📈 **Total Income:** ${formatCurrency(summary.total_income)}\n` +
            `📉 **Total Expenses:** ${formatCurrency(summary.total_expenses)}\n` +
            `💰 **Net Profit:** ${formatCurrency(summary.total_income - summary.total_expenses)}\n\n` +
            `Ask me about your revenue, expenses, invoices, or say "help" for more options!`
        };
      }
      
      case 'help': {
        return {
          message: `📚 **Here's what I can help with:**\n\n` +
            `💵 **Revenue:** "What's my revenue this month?"\n` +
            `💸 **Expenses:** "Show my top expenses" or "What did I spend this week?"\n` +
            `💰 **Profit:** "What's my profit?" or "How's my bottom line?"\n` +
            `📄 **Invoices:** "Show overdue invoices" or "What's my outstanding balance?"\n` +
            `📊 **Trends:** "Show monthly breakdown" or "How's my trend?"\n` +
            `📋 **Summary:** "Give me an overview" or "How am I doing?"\n` +
            `🧾 **Transactions:** "Show recent transactions"\n\n` +
            `Just ask naturally - I'll understand! 🤖`
        };
      }
      
      case 'revenue': {
        let summary;
        let periodText;
        
        switch (details.period) {
          case 'today':
            summary = await getFinancialSummary(userId, 1);
            periodText = 'today';
            break;
          case 'week':
            summary = await getFinancialSummary(userId, 7);
            periodText = 'this week';
            break;
          case 'month':
            summary = await getFinancialSummary(userId, 30);
            periodText = 'this month';
            break;
          case 'year':
            summary = await getFinancialSummary(userId, 365);
            periodText = 'this year';
            break;
          case 'all':
            summary = await getAllTimeSummary(userId);
            periodText = 'all time';
            break;
          default:
            summary = await getFinancialSummary(userId, 90);
            periodText = 'the last 90 days';
        }
        
        return {
          message: `📈 **Revenue ${periodText}:** ${formatCurrency(summary.total_income)}\n\n` +
            `📊 Based on ${summary.transaction_count} transactions.`
        };
      }
      
      case 'expenses': {
        let summary;
        let periodText;
        
        switch (details.period) {
          case 'today':
            summary = await getFinancialSummary(userId, 1);
            periodText = 'today';
            break;
          case 'week':
            summary = await getFinancialSummary(userId, 7);
            periodText = 'this week';
            break;
          case 'month':
            summary = await getFinancialSummary(userId, 30);
            periodText = 'this month';
            break;
          case 'year':
            summary = await getFinancialSummary(userId, 365);
            periodText = 'this year';
            break;
          case 'all':
            summary = await getAllTimeSummary(userId);
            periodText = 'all time';
            break;
          default:
            summary = await getFinancialSummary(userId, 90);
            periodText = 'the last 90 days';
        }
        
        return {
          message: `💸 **Expenses ${periodText}:** ${formatCurrency(summary.total_expenses)}`
        };
      }
      
      case 'top_expenses': {
        const categories = await getTopCategories(userId, 'expense', 5);
        
        if (categories.length === 0) {
          return { message: `📊 No expense categories found yet.` };
        }
        
        let response = `📊 **Top Expense Categories:**\n\n`;
        categories.forEach((cat, i) => {
          response += `${i + 1}. **${cat.category}:** ${formatCurrency(cat.total)} (${cat.count} transactions)\n`;
        });
        
        return { message: response };
      }
      
      case 'profit': {
        let summary;
        let periodText;
        
        if (details.period === 'all') {
          summary = await getAllTimeSummary(userId);
          periodText = 'All Time';
        } else {
          summary = await getFinancialSummary(userId, 90);
          periodText = 'Last 90 Days';
        }
        
        const profit = (summary.total_income || 0) - (summary.total_expenses || 0);
        const margin = summary.total_income > 0 
          ? ((profit / summary.total_income) * 100).toFixed(1)
          : 0;
        
        return {
          message: `💰 **Profit Report (${periodText}):**\n\n` +
            `📈 Income: ${formatCurrency(summary.total_income)}\n` +
            `📉 Expenses: ${formatCurrency(summary.total_expenses)}\n` +
            `━━━━━━━━━━━━━━━━\n` +
            `💵 **Net Profit:** ${formatCurrency(profit)}\n` +
            `📊 **Margin:** ${margin}%`
        };
      }
      
      case 'invoices_summary': {
        const summary = await getInvoiceSummary(userId);
        
        return {
          message: `📄 **Invoice Summary:**\n\n` +
            `📝 Total Invoices: ${summary.total_invoices || 0}\n` +
            `⏳ Pending: ${summary.pending_count || 0}\n` +
            `⚠️ Overdue: ${summary.overdue_count || 0}\n` +
            `✅ Paid: ${summary.paid_count || 0}\n\n` +
            `💵 **Outstanding:** ${formatCurrency(summary.total_outstanding)}`
        };
      }
      
      case 'invoices_overdue': {
        const summary = await getInvoiceSummary(userId);
        
        if ((summary.overdue_count || 0) === 0) {
          return { message: `✅ Great news! You have no overdue invoices.` };
        }
        
        return {
          message: `⚠️ **Overdue Invoices:**\n\n` +
            `You have **${summary.overdue_count}** overdue invoices.\n` +
            `Consider sending payment reminders to your clients.`
        };
      }
      
      case 'invoices_pending': {
        const summary = await getInvoiceSummary(userId);
        
        return {
          message: `⏳ **Pending Invoices:**\n\n` +
            `You have **${summary.pending_count || 0}** pending invoices.\n` +
            `💵 Outstanding Amount: ${formatCurrency(summary.total_outstanding)}`
        };
      }
      
      case 'recent_transactions': {
        const transactions = await getRecentTransactions(userId, 5);
        
        if (transactions.length === 0) {
          return { message: `📝 No transactions found yet.` };
        }
        
        let response = `🧾 **Recent Transactions:**\n\n`;
        transactions.forEach(t => {
          const icon = t.type === 'income' ? '📈' : '📉';
          const sign = t.type === 'income' ? '+' : '-';
          response += `${icon} ${formatDate(t.transaction_date)}: ${sign}${formatCurrency(t.amount)}\n`;
          response += `   ${t.description || t.category || 'No description'}\n\n`;
        });
        
        return { message: response };
      }
      
      case 'monthly_breakdown': {
        const months = await getMonthlyBreakdown(userId, 6);
        
        if (months.length === 0) {
          return { message: `📊 Not enough data for monthly breakdown yet.` };
        }
        
        let response = `📊 **Monthly Breakdown:**\n\n`;
        response += `| Month | Income | Expenses | Profit |\n`;
        response += `|-------|--------|----------|--------|\n`;
        
        months.forEach(m => {
          const profit = (m.income || 0) - (m.expenses || 0);
          response += `| ${m.month} | ${formatCurrency(m.income)} | ${formatCurrency(m.expenses)} | ${formatCurrency(profit)} |\n`;
        });
        
        return { message: response };
      }
      
      case 'summary': {
        const [financial, invoices, clients] = await Promise.all([
          getAllTimeSummary(userId),
          getInvoiceSummary(userId),
          getClientSummary(userId)
        ]);
        
        const profit = (financial.total_income || 0) - (financial.total_expenses || 0);
        
        return {
          message: `📋 **Business Overview:**\n\n` +
            `**Financials:**\n` +
            `📈 Total Income: ${formatCurrency(financial.total_income)}\n` +
            `📉 Total Expenses: ${formatCurrency(financial.total_expenses)}\n` +
            `💰 Net Profit: ${formatCurrency(profit)}\n` +
            `🧾 Transactions: ${financial.transaction_count || 0}\n\n` +
            `**Invoices:**\n` +
            `📄 Total: ${invoices.total_invoices || 0}\n` +
            `⏳ Pending: ${invoices.pending_count || 0}\n` +
            `⚠️ Overdue: ${invoices.overdue_count || 0}\n` +
            `💵 Outstanding: ${formatCurrency(invoices.total_outstanding)}\n\n` +
            `**Clients:** ${clients.total_clients || 0} active clients`
        };
      }
      
      case 'clients': {
        const clients = await getClientSummary(userId);
        return {
          message: `👥 You have **${clients.total_clients || 0}** active clients.`
        };
      }
      
      default: {
        return {
          message: `🤔 I'm not sure I understood that. Try asking about:\n\n` +
            `• Revenue/Income\n` +
            `• Expenses\n` +
            `• Profit\n` +
            `• Invoices\n` +
            `• Monthly trends\n\n` +
            `Or say "help" for more options!`
        };
      }
    }
  } catch (error) {
    console.error('Error generating response:', error);
    return {
      message: `❌ Sorry, I encountered an error retrieving your data. Please try again.`
    };
  }
};

// ==========================================
// API ROUTES
// ==========================================

// Create conversation
router.post('/conversation', async (req, res) => {
  try {
    const userInfo = await query(
      'SELECT merchant_name, is_admin FROM users WHERE id = $1',
      [req.userId]
    );

    const user = userInfo.rows[0];

    // Create conversation record
    const conversation = await query(
      `INSERT INTO chatbot_conversations (user_id, context)
       VALUES ($1, $2)
       RETURNING id`,
      [req.userId, JSON.stringify({ type: 'local' })]
    );

    res.json({
      success: true,
      data: {
        conversationId: conversation.rows[0].id,
        userContext: {
          merchantName: user.merchant_name,
          isAdmin: user.is_admin
        }
      }
    });

  } catch (error) {
    console.error('Error creating conversation:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create conversation'
    });
  }
});

// Send message
router.post('/message', async (req, res) => {
  try {
    const { conversationId, message } = req.body;

    // Verify conversation belongs to user
    const conversation = await query(
      'SELECT id FROM chatbot_conversations WHERE id = $1 AND user_id = $2',
      [conversationId, req.userId]
    );

    if (conversation.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    // Save user message
    await query(
      `INSERT INTO chatbot_messages (conversation_id, role, content)
       VALUES ($1, 'user', $2)`,
      [conversationId, message]
    );

    // Match intent and generate response
    const { intent, ...details } = matchIntent(message);
    const response = await generateResponse(req.userId, intent, details);

    // Save assistant response
    await query(
      `INSERT INTO chatbot_messages (conversation_id, role, content)
       VALUES ($1, 'assistant', $2)`,
      [conversationId, response.message]
    );

    // Update conversation
    await query(
      'UPDATE chatbot_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [conversationId]
    );

    res.json({
      success: true,
      data: {
        response: response.message,
        intent: intent
      }
    });

  } catch (error) {
    console.error('Error processing message:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process message'
    });
  }
});

// Get conversation history
router.get('/conversation/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const messages = await query(
      `SELECT role, content, created_at
       FROM chatbot_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [id]
    );

    res.json({
      success: true,
      data: messages.rows
    });

  } catch (error) {
    console.error('Error fetching conversation:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch conversation'
    });
  }
});

// Get all conversations for user
router.get('/conversations', async (req, res) => {
  try {
    const conversations = await query(
      `SELECT id, created_at, updated_at
       FROM chatbot_conversations
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT 20`,
      [req.userId]
    );

    res.json({
      success: true,
      data: conversations.rows
    });

  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch conversations'
    });
  }
});

module.exports = router;
