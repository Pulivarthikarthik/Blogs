const express = require('express');
const cors = require('cors');
const axios = require('axios');
const logger = require('./loggers/logger');
const app = express();

// --- MIDDLEWARE ---
app.use(cors({
    origin: 'http://localhost:5179',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    credentials: true
}));

app.use(express.json());
require('dotenv').config();

// --- GLOBAL CONFIG & OPERATIONS ---
// Populating global.env as expected by SendMailGraph.js (key: { value: '...' })
global.env = {};
Object.keys(process.env).forEach(key => {
    global.env[key] = { value: process.env[key] };
});

// global.APP_CONFIG used for APPLICATION_URL
global.APP_CONFIG = {
    APPLICATION_URL: { value: 'http://localhost:5179' }
};

// --- ROUTES ---
const authRoutes = require('./routes/auth');
const linkedinRoutes = require('./routes/linkedin');
const sendMailGraph = require('./SendMailGraph');
const pool = require('./db');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

// Register modular routes
app.use('/api', authRoutes);
app.use('/api/linkedin', linkedinRoutes);

// --- DAILY LINKEDIN TOKEN EXPIRY CHECK ---
// Runs every 24 hours — sends email warning if token expires within 7 days
async function checkLinkedInTokenExpiry() {
    try {
        const [rows] = await pool.query('SELECT organization_name, expires_at FROM company_linkedin_token WHERE id = 1');
        if (rows.length === 0) return;

        const expiresAt = new Date(rows[0].expires_at);
        const now = new Date();
        const daysLeft = Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24));

        if (daysLeft <= 7 && daysLeft > 0) {
            logger.warn(`LinkedIn token expiring in ${daysLeft} day(s). Sending alert email.`);
            const adminEmail = process.env.SENDER_EMAIL;
            await sendMailGraph(
                adminEmail,
                `⚠️ LinkedIn Token Expiring in ${daysLeft} Day(s)`,
                `<div style="font-family:Arial,sans-serif;padding:24px;">
                    <h2 style="color:#E31F25;">LinkedIn Token Expiry Warning</h2>
                    <p>The LinkedIn access token for <strong>${rows[0].organization_name}</strong> will expire in <strong>${daysLeft} day(s)</strong>.</p>
                    <p>Please reconnect by visiting:</p>
                    <p><a href="${process.env.APP_URL ? process.env.APP_URL.replace('5179', '5000') : 'http://localhost:5000'}/api/linkedin/admin-auth" style="color:#0077b5;">
                        Click here to reconnect LinkedIn
                    </a></p>
                    <p style="color:#888;font-size:0.9em;">If not renewed, employees will be unable to publish articles to LinkedIn.</p>
                </div>`
            );
            logger.info(`LinkedIn expiry alert sent to ${adminEmail}`);
        } else if (daysLeft <= 0) {
            logger.warn('LinkedIn token has expired. Admin must reconnect at /api/linkedin/admin-auth');
        }
    } catch (err) {
        logger.error(`LinkedIn token expiry check failed: ${err.message}`);
    }
}

// Run once on startup, then every 24 hours
checkLinkedInTokenExpiry();
setInterval(checkLinkedInTokenExpiry, 24 * 60 * 60 * 1000);

// --- GET /api/articles?userId=X ---
// Returns all articles posted by a specific employee
app.get('/api/articles', async (req, res) => {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    try {
        const [rows] = await pool.query(
            'SELECT id, title, content, status, created_at FROM articles WHERE author_id = ? ORDER BY created_at DESC',
            [userId]
        );
        logger.info(`Articles fetched for user ${userId}: ${rows.length} article(s)`);
        res.json({ articles: rows });
    } catch (err) {
        logger.error(`Fetch articles error: ${err.message}`);
        res.status(500).json({ error: 'Failed to fetch articles' });
    }
});

// --- POST /api/articles/submit --- Employee submits article for review
app.post('/api/articles/submit', upload.single('image'), async (req, res) => {
    const { userId, title, content } = req.body;
    if (!userId || !title || !content)
        return res.status(400).json({ error: 'userId, title, and content are required' });
    if (!req.file)
        return res.status(400).json({ error: 'Image is required' });
    try {
        const [result] = await pool.query(
            'INSERT INTO articles (author_id, title, content, image, image_mimetype, status) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, title, content, req.file.buffer, req.file.mimetype, 'pending']
        );
        const reviewerEmail = process.env.REVIEWER_EMAIL || 'karthik.pulivarthi@collabridge.com';
        const appUrl = process.env.APP_URL || 'http://localhost:5179';
        const plainPreview = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
        await sendMailGraph(
            reviewerEmail,
            `New Article Pending Review: "${title}"`,
            `<div style="font-family:Arial,sans-serif;padding:24px;max-width:600px;">
                    <h2 style="color:#1a1a2e;">New Article Submitted for Review</h2>
                    <p><strong>Title:</strong> ${title}</p>
                    <p><strong>Preview:</strong> ${plainPreview}${plainPreview.length >= 300 ? '...' : ''}</p>
                    <p style="margin-top:24px;">Log in as a reviewer to approve and publish this article.</p>
                    <a href="${appUrl}/login" style="display:inline-block;background:#E31F25;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:12px;">
                        Go to Reviewer Dashboard
                    </a>
                </div>`
        );
        logger.info(`Article submitted for review by user ${userId}, articleId: ${result.insertId}`);
        res.status(201).json({ message: 'Article submitted for review!', articleId: result.insertId });
    } catch (err) {
        logger.error(`Article submit error: ${err.message}`);
        res.status(500).json({ error: 'Failed to submit article' });
    }
});

// --- GET /api/articles/:id/image --- Serve article image
app.get('/api/articles/:id/image', async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query('SELECT image, image_mimetype FROM articles WHERE id = ?', [id]);
        if (rows.length === 0 || !rows[0].image)
            return res.status(404).json({ error: 'Image not found' });
        res.set('Content-Type', rows[0].image_mimetype || 'image/jpeg');
        res.send(rows[0].image);
    } catch (err) {
        logger.error(`Fetch article image error: ${err.message}`);
        res.status(500).json({ error: 'Failed to fetch image' });
    }
});

// --- GET /api/articles/review --- Reviewer gets all pending + approved articles
app.get('/api/articles/review', async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT a.id, a.title, a.content, a.status, a.created_at, a.linkedin_post_id, u.email AS author_email
             FROM articles a JOIN users u ON a.author_id = u.id
             WHERE a.status IN ('pending', 'published')
             ORDER BY a.created_at DESC`
        );
        logger.info(`Review articles fetched: ${rows.length} article(s)`);
        res.json({ articles: rows });
    } catch (err) {
        logger.error(`Fetch review articles error: ${err.message}`);
        res.status(500).json({ error: 'Failed to fetch articles' });
    }
});

// --- PATCH /api/articles/:id/status --- Reviewer approves article
app.patch('/api/articles/:id/status', async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    if (!['pending', 'approved', 'published'].includes(status))
        return res.status(400).json({ error: 'Invalid status' });
    try {
        await pool.query('UPDATE articles SET status = ? WHERE id = ?', [status, id]);
        logger.info(`Article ${id} status → ${status}`);
        res.json({ message: 'Status updated' });
    } catch (err) {
        logger.error(`Update article status error: ${err.message}`);
        res.status(500).json({ error: 'Failed to update status' });
    }
});

// --- PUT /api/articles/:id --- Reviewer edits article content
app.put('/api/articles/:id', upload.single('image'), async (req, res) => {
    const { id } = req.params;
    const { title, content } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'title and content are required' });
    try {
        if (req.file) {
            // update title, content, AND image
            await pool.query(
                'UPDATE articles SET title=?, content=?, image=?, image_mimetype=? WHERE id=?',
                [title, content, req.file.buffer, req.file.mimetype, id]
            );
        } else {
            // no new image — only update title and content
            await pool.query('UPDATE articles SET title=?, content=? WHERE id=?', [title, content, id]);
        }
        logger.info(`Article ${id} saved${req.file ? ' (image updated)' : ''}`);
        res.json({ message: 'Article updated' });
    } catch (err) {
        logger.error(`Update article error: ${err.message}`);
        res.status(500).json({ error: 'Failed to update article' });
    }
});

// --- DELETE /api/articles/:id --- Delete an article
app.delete('/api/articles/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query('SELECT linkedin_post_id FROM articles WHERE id = ?', [id]);
        if (rows.length === 0) return res.status(404).json({ error: 'Article not found' });

        const linkedinPostId = rows[0].linkedin_post_id;

        if (linkedinPostId) {
            const [tokenRows] = await pool.query(
                'SELECT access_token, expires_at FROM company_linkedin_token WHERE id = 1'
            );
            if (tokenRows.length > 0 && new Date(tokenRows[0].expires_at) > new Date()) {
                try {
                    await axios.delete(
                        `https://api.linkedin.com/v2/ugcPosts/${encodeURIComponent(linkedinPostId)}`,
                        { headers: { Authorization: `Bearer ${tokenRows[0].access_token}`, 'X-Restli-Protocol-Version': '2.0.0' } }
                    );
                } catch (liErr) {
                    logger.warn(`LinkedIn delete failed (continuing): ${liErr.message}`);
                }
            }
        }

        await pool.query('DELETE FROM articles WHERE id = ?', [id]);
        logger.info(`Article ${id} deleted${linkedinPostId ? ` (LinkedIn post ${linkedinPostId} removed)` : ''}`);
        res.json({ message: 'Article deleted' });
    } catch (err) {
        logger.error(`Delete article error: ${err.message}`);
        res.status(500).json({ error: 'Failed to delete article' });
    }
});

// --- GET /api/export-inquiries --- Reviewer downloads website contact & demo data as Excel
app.get('/api/export-inquiries', async (req, res) => {
    try {
        const [contacts] = await pool.query('SELECT * FROM contact_form ORDER BY submitted_at DESC');
        const [demos]    = await pool.query('SELECT * FROM demo_form ORDER BY submitted_at DESC');

        const ExcelJS = require('exceljs');
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Collabridge';
        workbook.created = new Date();

        const formatDateTime = (dateVal) => {
            if (!dateVal) return '';
            const d = new Date(dateVal);
            if (isNaN(d.getTime())) return dateVal;
            // Format as YYYY-MM-DD HH:MM:SS
            return d.getFullYear() + '-' +
                String(d.getMonth() + 1).padStart(2, '0') + '-' +
                String(d.getDate()).padStart(2, '0') + ' ' +
                String(d.getHours()).padStart(2, '0') + ':' +
                String(d.getMinutes()).padStart(2, '0') + ':' +
                String(d.getSeconds()).padStart(2, '0');
        };

        const formatDateOnly = (dateVal) => {
            if (!dateVal) return '';
            const d = new Date(dateVal);
            if (isNaN(d.getTime())) return dateVal;
            return d.getFullYear() + '-' +
                String(d.getMonth() + 1).padStart(2, '0') + '-' +
                String(d.getDate()).padStart(2, '0');
        };

        const getHeaderName = (key) => {
            if (key === 'submitted_at') return 'Start Time';
            if (key === 'updated_at') return 'Updated Time';
            return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        };

        // ── Sheet 1: Contact Form ──
        const contactSheet = workbook.addWorksheet('Contact Submissions');
        if (contacts.length > 0) {
            contactSheet.columns = Object.keys(contacts[0]).map(key => ({
                header: getHeaderName(key),
                key,
                width: 25
            }));
            // Style header row
            contactSheet.getRow(1).eachCell(cell => {
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE31F25' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
            });

            // Format dates before inserting
            const formattedContacts = contacts.map(c => ({
                ...c,
                submitted_at: formatDateTime(c.submitted_at),
                updated_at: formatDateTime(c.updated_at)
            }));
            contactSheet.addRows(formattedContacts);
        } else {
            contactSheet.addRow(['No contact submissions found.']);
        }

        // ── Sheet 2: Demo Form ──
        const demoSheet = workbook.addWorksheet('Demo Requests');
        if (demos.length > 0) {
            demoSheet.columns = Object.keys(demos[0]).map(key => ({
                header: getHeaderName(key),
                key,
                width: 25
            }));
            // Style header row
            demoSheet.getRow(1).eachCell(cell => {
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE31F25' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
            });

            // Format dates before inserting
            const formattedDemos = demos.map(d => ({
                ...d,
                date: formatDateOnly(d.date),
                submitted_at: formatDateTime(d.submitted_at),
                updated_at: formatDateTime(d.updated_at)
            }));
            demoSheet.addRows(formattedDemos);
        } else {
            demoSheet.addRow(['No demo requests found.']);
        }

        // Stream the file directly to the browser
        const filename = `Website_Inquiries_${new Date().toISOString().slice(0, 10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        await workbook.xlsx.write(res);
        res.end();
        logger.info(`Inquiries exported to Excel by reviewer`);
    } catch (err) {
        logger.error(`Export inquiries error: ${err.message}`);
        res.status(500).json({ error: 'Failed to export inquiries' });
    }
});


// Base route test
app.get('/', (req, res) => {
    res.send('🚀 Collabridge API is running smoothly.');
});

// --- SERVER START ---
const PORT = 5000;

process.on('uncaughtException', (err) => {
    logger.error('UNCAUGHT EXCEPTION:', err.message);
    logger.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('UNHANDLED REJECTION at:', promise, 'reason:', reason);
});

const server = app.listen(PORT, () => {
    logger.info(`Server locked and running on http://localhost:${PORT}`);
    logger.info(`Waiting for requests from http://localhost:5179...`);
});

server.on('error', (err) => {
    logger.error('SERVER ERROR:', err.message);
    if (err.code === 'EADDRINUSE') {
        logger.error(`Port ${PORT} is already in use.`);
    }
});

server.on('close', () => {
    logger.warn('Server connection closed.');
});
