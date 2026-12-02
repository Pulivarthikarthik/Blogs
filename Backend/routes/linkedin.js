// Backend/routes/linkedin.js
const express = require('express');
const router = express.Router();
const axios = require('axios');
const multer = require('multer');
const Groq = require('groq-sdk');
const operations = require('../utils/dbOperations');
const logger = require('../loggers/logger');

const upload = multer({ storage: multer.memoryStorage() });

const LINKEDIN_CLIENT_ID = process.env.LINKEDIN_CLIENT_ID;
const LINKEDIN_CLIENT_SECRET = process.env.LINKEDIN_CLIENT_SECRET;
const LINKEDIN_REDIRECT_URI = process.env.LINKEDIN_REDIRECT_URI || 'http://localhost:5000/api/linkedin/callback';
const APP_URL = process.env.APP_URL || 'http://localhost:5179';

// --- GET /api/linkedin/admin-auth ---
// One-time: Admin visits this URL to connect their LinkedIn profile as the company poster
router.get('/admin-auth', (req, res) => {
    const scope = 'w_member_social openid profile';
    const state = Buffer.from('admin-setup').toString('base64');
    const url = `https://www.linkedin.com/oauth/v2/authorization?response_type=code` +
        `&client_id=${LINKEDIN_CLIENT_ID}` +
        `&redirect_uri=${encodeURIComponent(LINKEDIN_REDIRECT_URI)}` +
        `&scope=${encodeURIComponent(scope)}` +
        `&state=${state}`;
    res.redirect(url);
});

// --- GET /api/linkedin/callback ---
// LinkedIn redirects here after admin authorizes the company page
router.get('/callback', async (req, res) => {
    const { code, state, error } = req.query;

    if (error) {
        logger.warn(`LinkedIn OAuth denied: ${error}`);
        return res.redirect(`${APP_URL}/dashboard?linkedin=error`);
    }

    try {
        // 1. Exchange code for access token
        const tokenRes = await axios.post(
            'https://www.linkedin.com/oauth/v2/accessToken',
            null,
            {
                params: {
                    grant_type: 'authorization_code',
                    code,
                    redirect_uri: LINKEDIN_REDIRECT_URI,
                    client_id: LINKEDIN_CLIENT_ID,
                    client_secret: LINKEDIN_CLIENT_SECRET
                }
            }
        );

        const { access_token, expires_in } = tokenRes.data;
        const expiresAt = new Date(Date.now() + expires_in * 1000);

        // 2. Get admin's LinkedIn member ID via OpenID Connect
        const profileRes = await axios.get('https://api.linkedin.com/v2/userinfo', {
            headers: { Authorization: `Bearer ${access_token}` }
        });
        const memberId = profileRes.data.sub;
        const memberName = profileRes.data.name || 'Admin';

        // 3. Store admin token (single row, upsert)
        await operations.query(
            `INSERT INTO company_linkedin_token (id, access_token, organization_id, organization_name, expires_at)
             VALUES (1, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               access_token = VALUES(access_token),
               organization_id = VALUES(organization_id),
               organization_name = VALUES(organization_name),
               expires_at = VALUES(expires_at)`,
            [access_token, memberId, memberName, expiresAt]
        );

        logger.info(`LinkedIn admin connected: ${memberName} (member: ${memberId})`);
        res.redirect(`${APP_URL}/dashboard?linkedin=connected`);

    } catch (err) {
        const detail = err.response?.data ? JSON.stringify(err.response.data) : err.message;
        logger.error(`LinkedIn callback error: ${detail}`);
        res.redirect(`${APP_URL}/dashboard?linkedin=error`);
    }
});

// --- GET /api/linkedin/company-status ---
// Frontend uses this to check if the company page is connected
router.get('/company-status', async (req, res) => {
    try {
        const [rows] = await operations.query(
            'SELECT organization_name, expires_at FROM company_linkedin_token WHERE id = 1'
        );
        if (rows.length === 0) return res.json({ connected: false });

        const expiresAt = new Date(rows[0].expires_at);
        const now = new Date();
        if (expiresAt < now) return res.json({ connected: false });

        const daysLeft = Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24));
        res.json({ connected: true, organizationName: `Posted via: ${rows[0].organization_name}`, daysLeft });
    } catch (err) {
        logger.error(`Company LinkedIn status check error: ${err.message}`);
        res.status(500).json({ error: 'Status check failed' });
    }
});

// --- POST /api/linkedin/post ---
// All employees use this — posts to the shared company page
router.post('/post', upload.single('image'), async (req, res) => {
    const { userId, title, content } = req.body;

    if (!userId || !title || !content) {
        return res.status(400).json({ error: 'userId, title, and content are required' });
    }

    try {
        // 1. Get shared company token
        const [rows] = await operations.query(
            'SELECT access_token, organization_id, expires_at FROM company_linkedin_token WHERE id = 1'
        );

        if (rows.length === 0) {
            return res.status(401).json({ error: 'Company LinkedIn page not connected. An admin must set it up first at /api/linkedin/admin-auth' });
        }
        if (new Date(rows[0].expires_at) < new Date()) {
            return res.status(401).json({ error: 'Company LinkedIn token expired. Admin must reconnect at /api/linkedin/admin-auth' });
        }

        const { access_token, organization_id } = rows[0];
        const authorUrn = `urn:li:person:${organization_id}`;

        // 2. Generate AI caption using Groq (falls back to manual excerpt if it fails)
        // let caption;
        // try {
        //     const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
        //     const aiRes = await groq.chat.completions.create({
        //         model: process.env.GROQ_MODEL || 'llama3-8b-8192',
        //         messages: [
        //             {
        //                 role: 'system',
        //                 content: 'You are a professional LinkedIn content writer. Write a compelling LinkedIn post caption (max 300 characters) based on the article title and content. End with 3-5 relevant hashtags.'
        //             },
        //             { 
        //                 role: 'user',
        //                 content: `Title: ${title}\n\nContent: ${content.slice(0, 2500)}`
        //             }
        //         ],
        //         max_tokens: 250
        //     });
        //     caption = aiRes.choices[0].message.content;
        //     logger.info(`Groq caption generated for user ${userId} using model: ${process.env.GROQ_MODEL || 'llama3-8b-8192'}`);
        // } catch (aiErr) {
        //     logger.warn(`Groq failed (${aiErr.message}), using fallback caption.`);
        //     const excerpt = content.replace(/\s+/g, ' ').trim().slice(0, 200);
        //     caption = `${title}\n\n${excerpt}${content.length > 200 ? '...' : ''}\n\n#Collabridge #Article`;
        // }

        // Convert HTML content to structured plain text for LinkedIn.
        // LinkedIn API only accepts plain text — no HTML rendering — so we map
        // each HTML element to a readable plain-text equivalent.
        const htmlToPlainText = (html) => {
            return html
                // Headings → UPPERCASE + double newline
                .replace(/<h1[^>]*>(.*?)<\/h1>/gi, (_, t) => `\n${t.replace(/<[^>]+>/g, '').toUpperCase()}\n\n`)
                .replace(/<h2[^>]*>(.*?)<\/h2>/gi, (_, t) => `\n${t.replace(/<[^>]+>/g, '').toUpperCase()}\n\n`)
                .replace(/<h3[^>]*>(.*?)<\/h3>/gi, (_, t) => `\n${t.replace(/<[^>]+>/g, '')}\n\n`)
                // List items → bullet points
                .replace(/<li[^>]*>(.*?)<\/li>/gi, (_, t) => `• ${t.replace(/<[^>]+>/g, '').trim()}\n`)
                // Block elements → newlines
                .replace(/<\/p>/gi, '\n\n')
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<blockquote[^>]*>/gi, '"')
                .replace(/<\/blockquote>/gi, '"\n\n')
                .replace(/<\/pre>/gi, '\n\n')
                // Decode common HTML entities
                .replace(/&amp;/gi, '&')
                .replace(/&lt;/gi, '<')
                .replace(/&gt;/gi, '>')
                .replace(/&quot;/gi, '"')
                .replace(/&#39;/gi, "'")
                .replace(/&nbsp;/gi, ' ')
                // Strip remaining tags
                .replace(/<[^>]+>/g, '')
                // Collapse excessive blank lines (max 2 consecutive)
                .replace(/\n{3,}/g, '\n\n')
                .trim();
        };

        const plainText = htmlToPlainText(content);
        const excerpt = plainText.length > 2880 ? plainText.slice(0, 2880) + '\u2026' : plainText;
        const caption = `${title}\n\n${excerpt}`;

        // 3. Upload image if provided
        let imageUrn = null;
        if (req.file) {
            const registerRes = await axios.post(
                'https://api.linkedin.com/v2/assets?action=registerUpload',
                {
                    registerUploadRequest: {
                        recipes: ['urn:li:digitalmediaRecipe:feedshare-image'],
                        owner: authorUrn,
                        serviceRelationships: [{
                            relationshipType: 'OWNER',
                            identifier: 'urn:li:userGeneratedContent'
                        }]
                    }
                },
                { headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' } }
            );

            const uploadUrl = registerRes.data.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl;
            const asset = registerRes.data.value.asset;

            await axios.put(uploadUrl, req.file.buffer, {
                headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': req.file.mimetype },
                maxBodyLength: Infinity
            });

            imageUrn = asset;
            logger.info(`Image uploaded to LinkedIn, URN: ${imageUrn}`);
        }

        // 4. Create the UGC post as the company page
        const postBody = {
            author: authorUrn,
            lifecycleState: 'PUBLISHED',
            specificContent: {
                'com.linkedin.ugc.ShareContent': {
                    shareCommentary: { text: caption },
                    shareMediaCategory: imageUrn ? 'IMAGE' : 'NONE',
                    ...(imageUrn ? {
                        media: [{
                            status: 'READY',
                            description: { text: title },
                            media: imageUrn,
                            title: { text: title }
                        }]
                    } : {})
                }
            },
            visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' }
        };

        const ugcRes = await axios.post(
            'https://api.linkedin.com/v2/ugcPosts',
            postBody,
            {
                headers: {
                    Authorization: `Bearer ${access_token}`,
                    'Content-Type': 'application/json',
                    'X-Restli-Protocol-Version': '2.0.0'
                }
            }
        );

        // 5. Save/update article record to DB
        if (req.body.articleId) {
           await operations.query(
    'UPDATE articles SET status = ?, linkedin_post_id = ? WHERE id = ?',
    ['published', ugcRes.data.id, req.body.articleId]
);
        } else {
            await operations.query(
                'INSERT INTO articles (author_id, title, content, status) VALUES (?, ?, ?, ?)',
                [userId, title, content, 'published']
            );
        }

        logger.info(`LinkedIn post published by user ${userId}, postId: ${ugcRes.data.id}`);
        res.status(200).json({
            message: 'Article published on the company LinkedIn page!',
            postId: ugcRes.data.id,
            caption
        });

    } catch (err) {
        const detail = err.response?.data ? JSON.stringify(err.response.data) : err.message;
        logger.error(`LinkedIn post error for user ${userId}: ${detail}`);
        res.status(500).json({ error: `Failed to publish: ${detail}` });
    }
});

module.exports = router;
