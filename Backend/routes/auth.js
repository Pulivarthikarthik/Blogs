// Backend/routes/auth.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const operations = require('../utils/dbOperations');
const sendMailGraph = require('../SendMailGraph');
const { otpEmailTemplate, passwordResetEmailTemplate } = require('../utils/mailTemplates');
const logger = require('../loggers/logger');

// --- SIGNUP ROUTE ---
router.post('/signup', async (req, res) => {
    const { email, password, role, designation } = req.body;

    logger.info(`Signup Attempt: ${email} (${role})`);

    if (!email || !email.toLowerCase().endsWith('@collabridge.com')) {
        logger.warn(`REJECTED: Unauthorized domain attempt: ${email}`);
        return res.status(403).json({ error: "Only @collabridge.com emails are permitted." });
    }

    if (role === 'reviewer') {
        const allowedReviewerEmail = process.env.REVIEWER_EMAIL || 'karthik.pulivarthi@collabridge.com';
        if (email.toLowerCase() !== allowedReviewerEmail.toLowerCase()) {
            logger.warn(`REJECTED: Unauthorized reviewer signup attempt: ${email}`);
            return res.status(403).json({ error: "This email is not authorized to sign up as a reviewer." });
        }
    }

    try {
        // --- CHECK IF ALREADY VERIFIED ---
        const [existing] = await operations.query('SELECT is_verified FROM users WHERE email = ?', [email]);
        if (existing.length > 0 && existing[0].is_verified) {
            logger.warn(`REJECTED: ${email} is already verified and tried to signup again.`);
            return res.status(409).json({ error: "This email is already registered and verified. Please login instead." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        // 1. Create/Update User (Unverified)
        const [result] = await operations.query(
            'INSERT INTO users (email, password_hash, role, designation, is_verified) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role), designation = VALUES(designation), is_verified = 0',
            [email, hashedPassword, role || 'employee', designation || null, false]
        );

        let userId = result.insertId;
        if (!userId) {
            // If duplicate key update happened, get the id
            const [existing] = await operations.query('SELECT id FROM users WHERE email = ?', [email]);
            userId = existing[0].id;
        }

        // 2. Generate and Hash OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpExpiry = new Date(Date.now() + 5 * 60 * 1000); // 5 min
        const hashedOtp = await bcrypt.hash(otp, 10);

        // 3. Store OTP in otp_auth
        await operations.query("DELETE FROM otp_auth WHERE user_id = ?", [userId]);
        await operations.query(
            "INSERT INTO otp_auth (user_id, otp_hash, expires_at) VALUES (?, ?, ?)",
            [userId, hashedOtp, otpExpiry]
        );

        // 4. Send OTP email using Microsoft Graph
        const appUrl = global.APP_CONFIG?.APPLICATION_URL?.value || "http://localhost:5179";
        const mailContent = otpEmailTemplate({
            user: { email },
            otp,
            validityMinutes: 10,
            appUrl
        });

        logger.info(`SUCCESS: User ${email} prepared. OTP: ${otp}`);

        try {
            await sendMailGraph(email, mailContent.subject, mailContent.html);
            logger.info(`MICROSOFT GRAPH: Email sent to ${email}`);
        } catch (mailErr) {
            logger.error(`MICROSOFT GRAPH FAILED: ${mailErr.message}`);
        }

        res.status(201).json({
            message: "OTP sent to your registered email.",
            otpSent: true
        });

    } catch (err) {
        logger.error(`SIGNUP ERROR: ${err.message}`);
        res.status(500).json({ error: "Signup process failed" });
    }
});

// --- VERIFY OTP ROUTE ---
router.post('/verify-otp', async (req, res) => {
    const { email, otp } = req.body;

    logger.info(`OTP Verification Attempt: ${email}`);

    try {
        // 1. Get user and their latest OTP hash
        const [users] = await operations.query(
            'SELECT u.id, o.otp_hash, o.expires_at FROM users u JOIN otp_auth o ON u.id = o.user_id WHERE u.email = ? ORDER BY o.created_at DESC LIMIT 1',
            [email]
        );

        if (users.length === 0) {
            logger.warn(`FAIL: No OTP found for ${email}`);
            return res.status(401).json({ error: "Invalid OTP or session" });
        }

        const { id: userId, otp_hash, expires_at } = users[0];

        // 2. Check Expiry
        if (new Date() > new Date(expires_at)) {
            logger.warn(`FAIL: OTP expired for ${email}`);
            return res.status(401).json({ error: "OTP has expired" });
        }

        // 3. Verify Hash
        const match = await bcrypt.compare(otp, otp_hash);
        if (!match) {
            logger.warn(`FAIL: Incorrect OTP for ${email}`);
            return res.status(401).json({ error: "Incorrect OTP code" });
        }

        // 4. Update verification status and clear OTP
        await operations.query('UPDATE users SET is_verified = TRUE WHERE id = ?', [userId]);
        await operations.query('DELETE FROM otp_auth WHERE user_id = ?', [userId]);

        logger.info(`SUCCESS: ${email} verified!`);
        res.status(200).json({ message: "Email verified successfully!" });

    } catch (err) {
        logger.error(`VERIFICATION ERROR: ${err.message}`);
        res.status(500).json({ error: "Verification failed" });
    }
});

// --- LOGIN ROUTE ---
router.post('/login', async (req, res) => {
    const { email, password, role } = req.body;

    logger.info(`Login Attempt: ${email} (${role})`);

    try {
        const [users] = await operations.query('SELECT * FROM users WHERE email = ?', [email]);

        if (users.length === 0) {
            logger.warn(`FAIL: User not found: ${email}`);
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const user = users[0];

        // 1. Check Role
        if (user.role !== role) {
            logger.warn(`WARNING: Role mismatch for ${email}. Expected ${user.role}, got ${role}`);
            return res.status(403).json({ error: "Unauthorized access for this role" });
        }

        // 2. Check Verification Status
        if (!user.is_verified) {
            logger.warn(`WARNING: Unverified login attempt: ${email}`);
            return res.status(403).json({ error: "Please verify your email before logging in." });
        }

        // 3. Check Password
        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) {
            logger.warn(`FAIL: Wrong password for ${email}`);
            return res.status(401).json({ error: "Invalid credentials" });
        }

        logger.info(`SUCCESS: ${email} logged in!`);
        res.status(200).json({
            message: "Login successful!",
            user: { id: user.id, email: user.email, role: user.role,designation: user.designation }
        });

    } catch (err) {
        logger.error(`LOGIN ERROR: ${err.message}`);
        res.status(500).json({ error: "Login failed" });
    }
});

// --- FORGOT PASSWORD ---
router.post('/forgot-password', async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required.' });

    try {
        const [users] = await operations.query(
            'SELECT id FROM users WHERE email = ? AND is_verified = 1',
            [email]
        );
        if (users.length === 0) {
            return res.status(404).json({ error: 'No verified account found with this email.' });
        }

        const userId = users[0].id;
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 min
        const hashedOtp = await bcrypt.hash(otp, 10);

        await operations.query('DELETE FROM otp_auth WHERE user_id = ?', [userId]);
        await operations.query(
            'INSERT INTO otp_auth (user_id, otp_hash, expires_at) VALUES (?, ?, ?)',
            [userId, hashedOtp, otpExpiry]
        );

        const mailContent = passwordResetEmailTemplate({ email, otp, validityMinutes: 10 });
        await sendMailGraph(email, mailContent.subject, mailContent.html);

        logger.info(`Password reset OTP sent to ${email}`);
        res.status(200).json({ message: 'Reset code sent to your email.' });
    } catch (err) {
        logger.error(`FORGOT PASSWORD ERROR: ${err.message}`);
        res.status(500).json({ error: 'Failed to send reset code.' });
    }
});

// --- VERIFY RESET OTP (peek — does not consume the OTP) ---
router.post('/verify-reset-otp', async (req, res) => {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ error: 'Email and code are required.' });

    try {
        const [rows] = await operations.query(
            'SELECT u.id, o.otp_hash, o.expires_at FROM users u JOIN otp_auth o ON u.id = o.user_id WHERE u.email = ? ORDER BY o.created_at DESC LIMIT 1',
            [email]
        );
        if (rows.length === 0) return res.status(401).json({ error: 'Invalid or expired code.' });

        const { otp_hash, expires_at } = rows[0];
        if (new Date() > new Date(expires_at)) {
            return res.status(401).json({ error: 'Code has expired. Please request a new one.' });
        }

        const match = await bcrypt.compare(otp, otp_hash);
        if (!match) return res.status(401).json({ error: 'Incorrect code. Please try again.' });

        res.status(200).json({ message: 'Code verified.' });
    } catch (err) {
        logger.error(`VERIFY RESET OTP ERROR: ${err.message}`);
        res.status(500).json({ error: 'Verification failed.' });
    }
});

// --- RESET PASSWORD ---
router.post('/reset-password', async (req, res) => {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) return res.status(400).json({ error: 'All fields are required.' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

    try {
        const [rows] = await operations.query(
            'SELECT u.id, o.otp_hash, o.expires_at FROM users u JOIN otp_auth o ON u.id = o.user_id WHERE u.email = ? ORDER BY o.created_at DESC LIMIT 1',
            [email]
        );
        if (rows.length === 0) return res.status(401).json({ error: 'Invalid or expired code.' });

        const { id: userId, otp_hash, expires_at } = rows[0];
        if (new Date() > new Date(expires_at)) {
            return res.status(401).json({ error: 'Code has expired. Please request a new one.' });
        }

        const match = await bcrypt.compare(otp, otp_hash);
        if (!match) return res.status(401).json({ error: 'Invalid code.' });

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await operations.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashedPassword, userId]);
        await operations.query('DELETE FROM otp_auth WHERE user_id = ?', [userId]);

        logger.info(`Password reset for ${email}`);
        res.status(200).json({ message: 'Password reset successfully.' });
    } catch (err) {
        logger.error(`RESET PASSWORD ERROR: ${err.message}`);
        res.status(500).json({ error: 'Password reset failed.' });
    }
});

module.exports = router;
