// routes/admin.js
// Admin routes for staff management and permissions

const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { query, transaction } = require('../db/config');

// Middleware to check if user is admin
const requireAdmin = async (req, res, next) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const user = await query(
      'SELECT is_admin FROM users WHERE id = $1',
      [req.userId]
    );

    if (user.rows.length === 0 || !user.rows[0].is_admin) {
      return res.status(403).json({ 
        success: false, 
        error: 'Admin access required' 
      });
    }

    next();
  } catch (error) {
    res.status(500).json({ success: false, error: 'Authorization failed' });
  }
};

// Apply admin middleware to all routes
router.use(requireAdmin);

// ==========================================
// GET ALL STAFF
// ==========================================
router.get('/staff', async (req, res) => {
  try {
    const result = await query(
      `SELECT 
        u.id, u.email, u.merchant_name, u.is_active, u.last_login,
        s.title, s.department, s.created_at,
        r.id as role_id, r.name as role_name,
        array_agg(DISTINCT p.id) as custom_permissions
      FROM users u
      LEFT JOIN staff s ON u.id = s.user_id
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.id
      LEFT JOIN user_permissions up ON u.id = up.user_id AND up.granted = true
      LEFT JOIN permissions p ON up.permission_id = p.id
      WHERE u.is_admin = false
      GROUP BY u.id, u.email, u.merchant_name, u.is_active, u.last_login,
               s.title, s.department, s.created_at, r.id, r.name
      ORDER BY u.created_at DESC`
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch staff' 
    });
  }
});

// ==========================================
// CREATE STAFF MEMBER
// ==========================================
router.post('/staff', async (req, res) => {
  try {
    const { email, merchantName, title, department, roleId } = req.body;

    // Validation
    if (!email || !merchantName || !roleId) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email, merchant name, and role are required' 
      });
    }

    // Check if user already exists
    const existing = await query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email already registered' 
      });
    }

    // Generate temporary password
    const tempPassword = crypto.randomBytes(8).toString('hex');
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    // Create user and staff record in transaction
    const result = await transaction(async (client) => {
      // Create user
      const userResult = await client.query(
        `INSERT INTO users (email, password_hash, merchant_name, oauth_provider, email_verified)
         VALUES ($1, $2, $3, 'local', true)
         RETURNING id, email, merchant_name`,
        [email.toLowerCase(), passwordHash, merchantName]
      );

      const user = userResult.rows[0];

      // Create staff record
      await client.query(
        `INSERT INTO staff (user_id, created_by, title, department)
         VALUES ($1, $2, $3, $4)`,
        [user.id, req.userId, title, department]
      );

      // Assign role
      await client.query(
        `INSERT INTO user_roles (user_id, role_id, assigned_by)
         VALUES ($1, $2, $3)`,
        [user.id, roleId, req.userId]
      );

      return user;
    });

    // TODO: Send welcome email with temporary password
    console.log(`New staff created: ${email}, temp password: ${tempPassword}`);

    res.status(201).json({
      success: true,
      data: result,
      message: 'Staff member created successfully'
    });

  } catch (error) {
    console.error('Error creating staff:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to create staff member' 
    });
  }
});

// ==========================================
// UPDATE STAFF MEMBER
// ==========================================
router.put('/staff/:id', async (req, res) => {
  try {
    const staffId = parseInt(req.params.id);
    const { merchantName, title, department, roleId, customPermissions } = req.body;

    await transaction(async (client) => {
      // Update user info
      if (merchantName) {
        await client.query(
          'UPDATE users SET merchant_name = $1 WHERE id = $2',
          [merchantName, staffId]
        );
      }

      // Update staff record
      if (title !== undefined || department !== undefined) {
        await client.query(
          `UPDATE staff 
           SET title = COALESCE($1, title),
               department = COALESCE($2, department)
           WHERE user_id = $3`,
          [title, department, staffId]
        );
      }

      // Update role
      if (roleId) {
        await client.query(
          'DELETE FROM user_roles WHERE user_id = $1',
          [staffId]
        );
        await client.query(
          `INSERT INTO user_roles (user_id, role_id, assigned_by)
           VALUES ($1, $2, $3)`,
          [staffId, roleId, req.userId]
        );
      }

      // Update custom permissions
      if (customPermissions !== undefined) {
        // Remove existing custom permissions
        await client.query(
          'DELETE FROM user_permissions WHERE user_id = $1',
          [staffId]
        );

        // Add new custom permissions
        if (customPermissions.length > 0) {
          const values = customPermissions.map((permId, idx) => 
            `($1, $${idx + 2}, true, $${customPermissions.length + 2})`
          ).join(',');

          await client.query(
            `INSERT INTO user_permissions (user_id, permission_id, granted, assigned_by)
             VALUES ${values}`,
            [staffId, ...customPermissions, req.userId]
          );
        }
      }
    });

    res.json({
      success: true,
      message: 'Staff member updated successfully'
    });

  } catch (error) {
    console.error('Error updating staff:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to update staff member' 
    });
  }
});

// ==========================================
// DELETE STAFF MEMBER
// ==========================================
router.delete('/staff/:id', async (req, res) => {
  try {
    const staffId = parseInt(req.params.id);

    // Soft delete - just deactivate
    await query(
      'UPDATE users SET is_active = false WHERE id = $1 AND is_admin = false',
      [staffId]
    );

    res.json({
      success: true,
      message: 'Staff member deactivated successfully'
    });

  } catch (error) {
    console.error('Error deleting staff:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to delete staff member' 
    });
  }
});

// ==========================================
// GET ALL ROLES
// ==========================================
router.get('/roles', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, description
       FROM roles
       ORDER BY 
         CASE name
           WHEN 'Admin' THEN 1
           WHEN 'Manager' THEN 2
           WHEN 'Accountant' THEN 3
           WHEN 'Sales' THEN 4
           WHEN 'Viewer' THEN 5
           ELSE 6
         END`
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch roles' 
    });
  }
});

// ==========================================
// GET ALL PERMISSIONS
// ==========================================
router.get('/permissions', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, code, description, category
       FROM permissions
       ORDER BY category, name`
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching permissions:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch permissions' 
    });
  }
});

// ==========================================
// GET PERMISSIONS FOR A STAFF MEMBER
// ==========================================
router.get('/staff/:id/permissions', async (req, res) => {
  try {
    const staffId = parseInt(req.params.id);

    const result = await query(
      `SELECT DISTINCT p.id, p.code, p.name, p.category
       FROM user_all_permissions uap
       JOIN permissions p ON uap.permission_id = p.id
       WHERE uap.user_id = $1
       ORDER BY p.category, p.name`,
      [staffId]
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching staff permissions:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch permissions' 
    });
  }
});

// ==========================================
// GET AUDIT LOG
// ==========================================
router.get('/audit-log', async (req, res) => {
  try {
    const { limit = 100, offset = 0 } = req.query;

    const result = await query(
      `SELECT 
        al.id, al.action, al.entity_type, al.entity_id,
        al.changes, al.ip_address, al.created_at,
        u.merchant_name, u.email
       FROM audit_log al
       LEFT JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch audit log' 
    });
  }
});

module.exports = router;
