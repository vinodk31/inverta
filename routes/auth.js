// routes/auth.js
// Authentication routes with email verification and OAuth support

const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../db/config');

// SendGrid email service
const sgMail = require('@sendgrid/mail');
if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

// Email validation helper
const validateEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { 
      userId: user.id, 
      email: user.email,
      isAdmin: user.is_admin 
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// Send email using SendGrid
const sendEmail = async (to, subject, html) => {
  // Check if SendGrid is configured
  if (!process.env.SENDGRID_API_KEY) {
    console.log('⚠️  SendGrid not configured. Email would be sent to:', to);
    console.log('Subject:', subject);
    console.log('To enable emails, set SENDGRID_API_KEY in your .env file');
    return true; // Return true so registration still works
  }

  try {
    const msg = {
      to: to,
      from: process.env.SENDGRID_FROM_EMAIL || 'noreply@inverta.app', // Must be verified in SendGrid
      subject: subject,
      html: html,
    };
    
    await sgMail.send(msg);
    console.log('✓ Email sent to:', to);
    return true;
  } catch (error) {
    console.error('SendGrid Error:', error.response?.body || error.message);
    // Don't fail registration if email fails
    return false;
  }
};

// ==========================================
// REGISTER
// ==========================================
router.post('/register', async (req, res) => {
  try {
    const { email, password, merchantName, businessName } = req.body;

    // Validation
    if (!email || !merchantName) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email and merchant name are required' 
      });
    }

    if (!validateEmail(email)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid email format' 
      });
    }

    if (!password || password.length < 8) {
      return res.status(400).json({ 
        success: false, 
        error: 'Password must be at least 8 characters' 
      });
    }

    // Check if user already exists
    const existingUser = await query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email already registered' 
      });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Generate email verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Create user
    const result = await query(
      `INSERT INTO users (
        email, password_hash, merchant_name, business_name,
        oauth_provider, email_verification_token, email_verification_expires
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, email, merchant_name, business_name`,
      [
        email.toLowerCase(),
        passwordHash,
        merchantName,
        businessName || null,
        'local',
        verificationToken,
        verificationExpires
      ]
    );

    const user = result.rows[0];

    // Assign default role (Viewer) to new users
    await query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE name = 'Viewer' LIMIT 1`,
      [user.id]
    );

    // Send verification email
    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;
    await sendEmail(
      email,
      'Verify your AccountingPro account',
      `
        <h2>Welcome to AccountingPro!</h2>
        <p>Hi ${merchantName},</p>
        <p>Please verify your email address by clicking the link below:</p>
        <p><a href="${verificationUrl}">${verificationUrl}</a></p>
        <p>This link will expire in 24 hours.</p>
      `
    );

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please check your email to verify your account.',
      data: { email: user.email }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Registration failed' 
    });
  }
});

// ==========================================
// LOGIN
// ==========================================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email and password are required' 
      });
    }

    // Find user
    const result = await query(
      `SELECT id, email, password_hash, merchant_name, business_name,
              is_admin, is_active, email_verified
       FROM users 
       WHERE email = $1`,
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid email or password' 
      });
    }

    const user = result.rows[0];

    // Check if account is active
    if (!user.is_active) {
      return res.status(403).json({ 
        success: false, 
        error: 'Account has been deactivated' 
      });
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid email or password' 
      });
    }

    // Check email verification
    if (!user.email_verified) {
      return res.status(403).json({ 
        success: false, 
        error: 'Please verify your email before logging in',
        needsVerification: true
      });
    }

    // Update last login
    await query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
      [user.id]
    );

    // Generate token
    const token = generateToken(user);

    // Create session
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await query(
      `INSERT INTO user_sessions (user_id, session_token, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, sessionToken, req.ip, req.get('user-agent'), expiresAt]
    );

    // Get user permissions
    const permissions = await query(
      `SELECT DISTINCT p.code 
       FROM user_all_permissions uap
       JOIN permissions p ON uap.permission_id = p.id
       WHERE uap.user_id = $1`,
      [user.id]
    );

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        merchantName: user.merchant_name,
        businessName: user.business_name,
        isAdmin: user.is_admin,
        permissions: permissions.rows.map(p => p.code)
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Login failed' 
    });
  }
});

// ==========================================
// VERIFY EMAIL
// ==========================================
router.post('/verify-email', async (req, res) => {
  try {
    const { token } = req.body;

    const result = await query(
      `UPDATE users 
       SET email_verified = true,
           email_verification_token = NULL,
           email_verification_expires = NULL
       WHERE email_verification_token = $1
         AND email_verification_expires > CURRENT_TIMESTAMP
       RETURNING id, email`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid or expired verification token' 
      });
    }

    res.json({
      success: true,
      message: 'Email verified successfully. You can now log in.'
    });

  } catch (error) {
    console.error('Email verification error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Verification failed' 
    });
  }
});

// ==========================================
// FORGOT PASSWORD
// ==========================================
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    const user = await query(
      'SELECT id, email, merchant_name FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    // Always return success to prevent email enumeration
    if (user.rows.length === 0) {
      return res.json({
        success: true,
        message: 'If that email exists, a reset link has been sent'
      });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await query(
      `UPDATE users 
       SET reset_password_token = $1, reset_password_expires = $2
       WHERE id = $3`,
      [resetToken, resetExpires, user.rows[0].id]
    );

    // Send reset email
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
    await sendEmail(
      user.rows[0].email,
      'Reset your AccountingPro password',
      `
        <h2>Password Reset Request</h2>
        <p>Hi ${user.rows[0].merchant_name},</p>
        <p>Click the link below to reset your password:</p>
        <p><a href="${resetUrl}">${resetUrl}</a></p>
        <p>This link will expire in 1 hour.</p>
        <p>If you didn't request this, please ignore this email.</p>
      `
    );

    res.json({
      success: true,
      message: 'If that email exists, a reset link has been sent'
    });

  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to process request' 
    });
  }
});

// ==========================================
// RESET PASSWORD
// ==========================================
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!password || password.length < 8) {
      return res.status(400).json({ 
        success: false, 
        error: 'Password must be at least 8 characters' 
      });
    }

    // Find user with valid token
    const user = await query(
      `SELECT id FROM users 
       WHERE reset_password_token = $1 
         AND reset_password_expires > CURRENT_TIMESTAMP`,
      [token]
    );

    if (user.rows.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid or expired reset token' 
      });
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(password, 10);

    // Update password and clear reset token
    await query(
      `UPDATE users 
       SET password_hash = $1,
           reset_password_token = NULL,
           reset_password_expires = NULL
       WHERE id = $2`,
      [passwordHash, user.rows[0].id]
    );

    res.json({
      success: true,
      message: 'Password reset successfully. You can now log in.'
    });

  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Password reset failed' 
    });
  }
});

// ==========================================
// LOGOUT
// ==========================================
router.post('/logout', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      // Delete all sessions for this user
      await query(
        'DELETE FROM user_sessions WHERE user_id = $1',
        [decoded.userId]
      );
    }

    res.json({
      success: true,
      message: 'Logged out successfully'
    });

  } catch (error) {
    res.json({
      success: true,
      message: 'Logged out successfully'
    });
  }
});

// ==========================================
// GOOGLE OAUTH (Placeholder)
// ==========================================
router.get('/google', (req, res) => {
  // TODO: Implement Google OAuth flow
  // 1. Redirect to Google OAuth consent screen
  // 2. Handle callback
  // 3. Create or update user
  // 4. Generate JWT token
  
  res.status(501).json({
    success: false,
    error: 'Google OAuth not yet implemented'
  });
});

// ==========================================
// MICROSOFT OAUTH (Placeholder)
// ==========================================
router.get('/microsoft', (req, res) => {
  // TODO: Implement Microsoft OAuth flow
  // 1. Redirect to Microsoft OAuth consent screen
  // 2. Handle callback
  // 3. Create or update user
  // 4. Generate JWT token
  
  res.status(501).json({
    success: false,
    error: 'Microsoft OAuth not yet implemented'
  });
});

module.exports = router;
