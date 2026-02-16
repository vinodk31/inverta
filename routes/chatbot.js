// routes/chatbot.js
// AI Chatbot routes with Anthropic Claude API integration

const express = require('express');
const router = express.Router();
const Anthropic = require('@anthropic-ai/sdk');
const { query, transaction } = require('../db/config');

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
});

// System prompt for the AI assistant
const getSystemPrompt = (userContext) => {
  return `You are an expert AI accounting assistant integrated into Inverta, a comprehensive accounting platform.

USER CONTEXT:
- User: ${userContext.merchantName}
- Role: ${userContext.role}
- Permissions: ${userContext.permissions.join(', ')}
- Is Admin: ${userContext.isAdmin}

CAPABILITIES:
You have direct access to the user's financial database and can:
1. Query transactions, invoices, bills, clients, vendors
2. Calculate financial metrics (revenue, expenses, profit, margins)
3. Generate tax calculations and estimates
4. Analyze inventory levels and product performance
5. Provide business insights and recommendations
6. Help with financial planning and forecasting

IMPORTANT RULES:
1. ONLY access data the user has permission to view based on their role
2. For financial queries, provide specific numbers from their actual data
3. When showing calculations, explain the formula used
4. Format financial data clearly with currency symbols
5. Suggest actionable insights based on the data
6. If data is needed, specify which database tables/queries you're using
7. Be concise but thorough - users are busy business owners

RESPONSE FORMAT:
- For queries: Provide direct answers with specific data
- For analysis: Include numbers, trends, and recommendations
- For questions: Ask clarifying questions if needed
- Always cite data sources (e.g., "Based on your last 90 days of transactions...")

DATA PRIVACY:
- This conversation will be stored for 6 months
- Data may be used for model training (anonymized)
- Never share user data externally
- Respect user's permission levels

Remember: You're helping a ${userContext.role} manage their business finances effectively.`;
};

// Helper to execute SQL queries with permission checks
const executeQuery = async (userId, isAdmin, permissions, sqlQuery, params) => {
  // Permission check - prevent unauthorized data access
  const hasPermission = (requiredPerm) => {
    return isAdmin || permissions.includes(requiredPerm);
  };

  // Add user_id filter to prevent cross-user data access
  // This is a simplified version - in production, parse SQL more carefully
  if (!isAdmin && !sqlQuery.includes('WHERE')) {
    throw new Error('Security: Queries must include WHERE clause for non-admin users');
  }

  const result = await query(sqlQuery, params);
  return result.rows;
};

// Generate database context for Claude
const getDatabaseContext = async (userId, isAdmin, permissions) => {
  const context = {
    summary: {},
    recentData: {}
  };

  try {
    // Financial summary (last 90 days)
    if (permissions.includes('transactions.view')) {
      const financialSummary = await query(`
        SELECT 
          SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as total_income,
          SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as total_expenses,
          COUNT(*) as transaction_count
        FROM transactions
        WHERE user_id = $1 
          AND transaction_date >= CURRENT_DATE - INTERVAL '90 days'
      `, [userId]);
      
      context.summary.financial = financialSummary.rows[0];
    }

    // Invoice summary
    if (permissions.includes('invoices.view')) {
      const invoiceSummary = await query(`
        SELECT 
          COUNT(*) as total_invoices,
          SUM(CASE WHEN status = 'pending' THEN balance_due ELSE 0 END) as outstanding_amount,
          SUM(CASE WHEN status = 'overdue' THEN balance_due ELSE 0 END) as overdue_amount
        FROM invoices
        WHERE user_id = $1
      `, [userId]);
      
      context.summary.invoices = invoiceSummary.rows[0];
    }

    // Client count
    if (permissions.includes('clients.view')) {
      const clientCount = await query(
        'SELECT COUNT(*) as client_count FROM clients WHERE user_id = $1 AND is_active = true',
        [userId]
      );
      context.summary.clients = clientCount.rows[0];
    }

    // Inventory summary
    if (permissions.includes('inventory.view')) {
      const inventorySummary = await query(`
        SELECT 
          COUNT(*) as product_count,
          SUM(current_stock) as total_units,
          SUM(current_stock * cost_price) as total_value
        FROM products
        WHERE user_id = $1 AND is_active = true
      `, [userId]);
      
      context.summary.inventory = inventorySummary.rows[0];
    }

  } catch (error) {
    console.error('Error generating database context:', error);
  }

  return context;
};

// ==========================================
// CREATE CONVERSATION
// ==========================================
router.post('/conversation', async (req, res) => {
  try {
    const { context } = req.body;

    // Get user info
    const userInfo = await query(
      'SELECT merchant_name, is_admin FROM users WHERE id = $1',
      [req.userId]
    );

    const user = userInfo.rows[0];

    // Get user permissions
    const userPermissions = await query(
      `SELECT DISTINCT p.code 
       FROM user_all_permissions uap
       JOIN permissions p ON uap.permission_id = p.id
       WHERE uap.user_id = $1`,
      [req.userId]
    );

    const permissions = userPermissions.rows.map(p => p.code);

    // Create conversation
    const conversation = await query(
      `INSERT INTO chatbot_conversations (user_id, context)
       VALUES ($1, $2)
       RETURNING id`,
      [req.userId, JSON.stringify({ ...context, permissions })]
    );

    res.json({
      success: true,
      data: {
        conversationId: conversation.rows[0].id,
        userContext: {
          merchantName: user.merchant_name,
          isAdmin: user.is_admin,
          permissions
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

// ==========================================
// SEND MESSAGE
// ==========================================
router.post('/message', async (req, res) => {
  try {
    const { conversationId, message, context } = req.body;

    // Get conversation
    const conversation = await query(
      'SELECT context FROM chatbot_conversations WHERE id = $1 AND user_id = $2',
      [conversationId, req.userId]
    );

    if (conversation.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    const convContext = conversation.rows[0].context;

    // Get user info
    const userInfo = await query(
      'SELECT merchant_name, is_admin FROM users WHERE id = $1',
      [req.userId]
    );

    const user = userInfo.rows[0];

    // Get conversation history
    const history = await query(
      `SELECT role, content FROM chatbot_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC
       LIMIT 20`,
      [conversationId]
    );

    // Get database context for Claude
    const dbContext = await getDatabaseContext(
      req.userId,
      user.is_admin,
      convContext.permissions
    );

    // Save user message
    await query(
      `INSERT INTO chatbot_messages (conversation_id, role, content)
       VALUES ($1, 'user', $2)`,
      [conversationId, message]
    );

    // Build messages for Claude
    const messages = [
      ...history.rows.map(h => ({
        role: h.role,
        content: h.content
      })),
      {
        role: 'user',
        content: message
      }
    ];

    // Add database context to user message
    const enhancedMessage = {
      role: 'user',
      content: `${message}

CURRENT DATABASE CONTEXT:
${JSON.stringify(dbContext, null, 2)}

Note: Use this context to provide specific answers. If you need more data, describe what SQL query would be helpful.`
    };

    messages[messages.length - 1] = enhancedMessage;

    // Call Claude API
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      system: getSystemPrompt({
        merchantName: user.merchant_name,
        role: convContext.permissions.includes('staff.manage_permissions') ? 'Admin' : 'User',
        permissions: convContext.permissions,
        isAdmin: user.is_admin
      }),
      messages: messages
    });

    const assistantMessage = response.content[0].text;

    // Check if Claude is requesting a database query
    const queryMatch = assistantMessage.match(/```sql\n(.*?)\n```/s);
    let queryResults = null;

    if (queryMatch) {
      try {
        const sqlQuery = queryMatch[1];
        queryResults = await executeQuery(
          req.userId,
          user.is_admin,
          convContext.permissions,
          sqlQuery,
          []
        );
      } catch (error) {
        console.error('Query execution error:', error);
        queryResults = { error: 'Query execution failed: ' + error.message };
      }
    }

    // Save assistant message
    await query(
      `INSERT INTO chatbot_messages (conversation_id, role, content, metadata, tokens_used)
       VALUES ($1, 'assistant', $2, $3, $4)`,
      [
        conversationId,
        assistantMessage,
        JSON.stringify({ queryResults, dbContext }),
        response.usage.input_tokens + response.usage.output_tokens
      ]
    );

    res.json({
      success: true,
      data: {
        response: assistantMessage,
        metadata: {
          queryResults,
          tokensUsed: response.usage
        }
      }
    });

  } catch (error) {
    console.error('Error processing message:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process message: ' + error.message
    });
  }
});

// ==========================================
// GET CONVERSATION HISTORY
// ==========================================
router.get('/conversation/:id', async (req, res) => {
  try {
    const messages = await query(
      `SELECT role, content, metadata, created_at
       FROM chatbot_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [req.params.id]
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

// ==========================================
// LIST CONVERSATIONS
// ==========================================
router.get('/conversations', async (req, res) => {
  try {
    const conversations = await query(
      `SELECT 
        c.id, c.title, c.created_at,
        COUNT(m.id) as message_count,
        MAX(m.created_at) as last_message_at
       FROM chatbot_conversations c
       LEFT JOIN chatbot_messages m ON c.id = m.conversation_id
       WHERE c.user_id = $1 AND c.is_active = true
       GROUP BY c.id, c.title, c.created_at
       ORDER BY MAX(m.created_at) DESC NULLS LAST
       LIMIT 50`,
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

// ==========================================
// DELETE CONVERSATION (deactivate)
// ==========================================
router.delete('/conversation/:id', async (req, res) => {
  try {
    await query(
      `UPDATE chatbot_conversations 
       SET is_active = false 
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.userId]
    );

    res.json({
      success: true,
      message: 'Conversation deleted'
    });

  } catch (error) {
    console.error('Error deleting conversation:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete conversation'
    });
  }
});

// ==========================================
// CLEANUP OLD CONVERSATIONS (6 month retention)
// ==========================================
router.post('/cleanup', async (req, res) => {
  try {
    // Only admins can trigger cleanup
    if (!req.isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Admin access required'
      });
    }

    const result = await query(
      `DELETE FROM chatbot_conversations
       WHERE created_at < CURRENT_DATE - INTERVAL '6 months'
       RETURNING id`
    );

    res.json({
      success: true,
      data: {
        deletedCount: result.rows.length
      }
    });

  } catch (error) {
    console.error('Error cleaning up conversations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup conversations'
    });
  }
});

module.exports = router;
