// middleware/auth.js
// Authentication middleware

const jwt = require('jsonwebtoken');
const { query } = require('../db/config');

// Verify JWT token
const authMiddleware = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ 
        success: false, 
        error: 'No authentication token provided' 
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user still exists and is active
    const user = await query(
      'SELECT id, is_active, is_admin FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (user.rows.length === 0) {
      return res.status(401).json({ 
        success: false, 
        error: 'User not found' 
      });
    }

    if (!user.rows[0].is_active) {
      return res.status(403).json({ 
        success: false, 
        error: 'Account has been deactivated' 
      });
    }

    // Attach user info to request
    req.userId = decoded.userId;
    req.isAdmin = user.rows[0].is_admin;

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid token' 
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        success: false, 
        error: 'Token expired' 
      });
    }

    console.error('Auth middleware error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Authentication failed' 
    });
  }
};

// Check if user has specific permission
const checkPermission = (permissionCode) => {
  return async (req, res, next) => {
    try {
      // Admins have all permissions
      if (req.isAdmin) {
        return next();
      }

      const result = await query(
        `SELECT 1 
         FROM user_all_permissions uap
         JOIN permissions p ON uap.permission_id = p.id
         WHERE uap.user_id = $1 AND p.code = $2
         LIMIT 1`,
        [req.userId, permissionCode]
      );

      if (result.rows.length === 0) {
        return res.status(403).json({ 
          success: false, 
          error: `Permission denied: ${permissionCode} required` 
        });
      }

      next();
    } catch (error) {
      console.error('Permission check error:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Permission check failed' 
      });
    }
  };
};

// Log audit event
const logAudit = async (userId, action, entityType = null, entityId = null, changes = null, req = null) => {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, entity_type, entity_id, changes, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        userId,
        action,
        entityType,
        entityId,
        changes ? JSON.stringify(changes) : null,
        req?.ip || null,
        req?.get('user-agent') || null
      ]
    );
  } catch (error) {
    console.error('Audit log error:', error);
    // Don't throw - audit logging shouldn't break the main flow
  }
};

module.exports = {
  authMiddleware,
  checkPermission,
  logAudit
};
