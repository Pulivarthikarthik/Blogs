const axios = require('axios');

const qs = require('qs');

const logger = require('./loggers/logger');

// Load config from global.APP_CONFIG (populated from DB system config)
function getMailConfig() {
  // Try to use process.env directly if global.env is not populated correctly
  const config = {
    TENANT_ID: process.env.AZURE_TENANT_ID || global.env?.AZURE_TENANT_ID?.value,
    CLIENT_ID: process.env.AZURE_CLIENT_ID || global.env?.AZURE_CLIENT_ID?.value,
    CLIENT_SECRET: process.env.AZURE_CLIENT_SECRET || global.env?.AZURE_CLIENT_SECRET?.value,
    SENDER_EMAIL: process.env.SENDER_EMAIL || global.env?.SENDER_EMAIL?.value,
    MAIL_ENABLED: (process.env.MAIL_ENABLED || global.env?.MAIL_ENABLED?.value) === 'false' ? false : true
  };

  if (!config.TENANT_ID || !config.CLIENT_ID || !config.CLIENT_SECRET) {
    logger.error('[EMAIL] Configuration missing: TENANT_ID, CLIENT_ID, or CLIENT_SECRET is not set.');
  }

  return config;
}


// Get access token for Microsoft Graph API
async function getAccessToken(mailConfig) {
  const url = `https://login.microsoftonline.com/${mailConfig.TENANT_ID}/oauth2/v2.0/token`;
  const data = {
    client_id: mailConfig.CLIENT_ID,
    scope: 'https://graph.microsoft.com/.default',
    client_secret: mailConfig.CLIENT_SECRET,
    grant_type: 'client_credentials'
  };
  const res = await axios.post(url, qs.stringify(data), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  });
  return res.data.access_token;
}

// Helper to convert attachment to Graph API format
function toGraphAttachment(att) {
  // Accept multiple attachment shapes produced across the codebase:
  // { filename, content, contentType } OR { name, contentBytes, contentType }
  const filename = att.filename || att.name || att.fileName || 'attachment';
  // Allow callers to pass the entire base64/string/Buffer as the `att` value
  let contentBytes = att.content ?? att.contentBytes ?? att.base64 ?? att.contentBase64 ?? att;

  // Validate and convert contentBytes to base64 string
  if (Buffer.isBuffer(contentBytes)) {
    contentBytes = contentBytes.toString('base64');
  } else if (typeof contentBytes === 'string') {
    // Heuristic: if the string looks like base64 (mostly A-Za-z0-9+/=), keep it
    const sample = contentBytes.replace(/\s+/g, '').slice(0, 24);
    if (!/^[A-Za-z0-9+/=]+$/.test(sample)) {
      contentBytes = Buffer.from(contentBytes, 'utf8').toString('base64');
    } else {
      // assume it's already base64
    }
  } else if (contentBytes == null) {
    throw new Error(`Attachment content is missing for file: ${filename}`);
  } else {
    // Try to coerce other types (e.g., ArrayBuffer, Uint8Array)
    try {
      contentBytes = Buffer.from(contentBytes).toString('base64');
    } catch (e) {
      throw new Error(`Unsupported attachment content type for file: ${filename}`);
    }
  }

  return {
    '@odata.type': '#microsoft.graph.fileAttachment',
    name: filename,
    contentType: att.contentType || att.content_type || 'application/octet-stream',
    contentBytes
  };
}

// Send mail using Microsoft Graph API
async function sendMailGraph(to, subject, html, attachments = []) {
  const mailConfig = getMailConfig();
  // Optionally skip sending if disabled
  if (!mailConfig.MAIL_ENABLED) {
    logger.info(`[Mail Disabled] Would send mail to: ${to}, Subject: ${subject}`);
    return;
  }

  // Defensive: If called with an object, accept multiple shapes and normalize
  if (typeof to === 'object' && to !== null) {
    subject = to.subject || subject;
    html = to.html || html;
    attachments = to.attachments || to.files || attachments;
    if (to.to) {
      to = to.to;
    } else if (to.toRecipients) {
      to = to.toRecipients;
    } else if (to.recipients) {
      to = to.recipients;
    } else if (to.email) {
      to = to.email;
    }
  }

  subject = (typeof subject === 'string') ? subject : String(subject || '');
  html = (typeof html === 'string') ? html : String(html || '');

  let recipientList = Array.isArray(to) ? to : [to];
  recipientList = recipientList.filter(email => typeof email === 'string' && email.trim());
  if (recipientList.length === 0) {
    const errMsg = '[EMAIL] No valid recipient email address provided.';
    logger.error(errMsg);
    throw new Error(errMsg);
  }
  const recipients = recipientList.map(email => ({ emailAddress: { address: email } }));

  try {
    const token = await getAccessToken(mailConfig);
    let mappedAttachments = [];
    if (Array.isArray(attachments) && attachments.length > 0) {
      for (const att of attachments) {
        try {
          const mapped = toGraphAttachment(att);
          if (mapped && mapped.contentBytes) mappedAttachments.push(mapped);
        } catch (e) {
          logger.error(`[EMAIL] Invalid attachment skipped: ${e.message}`, { attachment: att });
        }
      }
    }

    const mail = {
      message: {
        subject,
        body: { contentType: "HTML", content: html },
        toRecipients: recipients,
        from: { emailAddress: { address: mailConfig.SENDER_EMAIL } },
        ...(mappedAttachments.length > 0 ? { attachments: mappedAttachments } : {})
      }
    };

    const tokenResponse = await axios.post(
      `https://graph.microsoft.com/v1.0/users/${mailConfig.SENDER_EMAIL}/sendMail`,
      mail,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    logger.info(`[EMAIL] Sent to ${recipientList.join(', ')} | Subject: ${subject}`);
    return true;
  } catch (err) {
    let shortMsg = err.message;
    let details = '';

    if (err.response && err.response.data) {
      const errorData = err.response.data.error || err.response.data;
      shortMsg = errorData.message || err.message;
      details = JSON.stringify(errorData);
    }

    if (shortMsg && shortMsg.length > 500) {
      shortMsg = shortMsg.slice(0, 500) + '...';
    }

    logger.error(`[EMAIL] Failed to send to ${recipientList.join(', ')} | Subject: ${subject} | Error: ${shortMsg} | Details: ${details}`);
    throw new Error(`[EMAIL] Failed to send: ${shortMsg}`);
  }
}

module.exports = sendMailGraph;