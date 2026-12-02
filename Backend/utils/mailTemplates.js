// Backend/utils/mailTemplates.js

/**
 * OTP Email Template helper
 * @param {Object} data - Template data
 * @param {Object} data.user - User details
 * @param {string} data.otp - The One-Time Password
 * @param {number} data.validityMinutes - Expiry time in minutes
 * @param {string} data.appUrl - The application URL for links
 * @returns {Object} { subject, html }
 */
const otpEmailTemplate = ({ user, otp, validityMinutes = 5, appUrl = "#" }) => {
    return {
        subject: "Your One-Time Password (OTP) for Registration",
        html: `
        <div style="font-family: Arial, Helvetica, sans-serif; color: #222; background: #f9f9f9; padding: 32px;">
          <div style="max-width: 480px; margin: auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px #eee; padding: 32px;">
            <h2 style="color: #E31F25; margin-bottom: 16px;">Portal Registration Verification</h2>
            <p>Dear ${user.email || "User"},</p>
            <p>
              Welcome to Collabridge! Please use the following One-Time Password (OTP) to complete your registration:
            </p>
            <div style="margin: 24px 0; padding: 16px; background: #f0f6ff; border-radius: 6px; font-size: 1.5em; text-align: center; letter-spacing: 2px;">
              <strong style="color: #E31F25;">${otp}</strong>
            </div>
            <p>
              <b>Validity:</b> This OTP is valid for <b>${validityMinutes} minutes</b>.<br>
              If you did not request this, please ignore this email.
            </p>
            <p>
              For your security, do not share this OTP with anyone.<br>
            </p>
            <hr style="margin: 32px 0;">
            <p style="font-size: 0.95em; color: #555;">
              Collabridge Portal &mdash;<br>
              <a href="${appUrl}" style="color: #E31F25;">Go to Login Page</a>
            </p>
          </div>
        </div>
      `
    };
};

/**
 * Password Reset Email Template
 * @param {Object} data
 * @param {string} data.email - Recipient email
 * @param {string} data.otp - The One-Time Password
 * @param {number} data.validityMinutes - Expiry time in minutes
 * @returns {Object} { subject, html }
 */
const passwordResetEmailTemplate = ({ email, otp, validityMinutes = 10 }) => {
    return {
        subject: "Your Password Reset Code – Collabridge",
        html: `
        <div style="font-family: Arial, Helvetica, sans-serif; color: #222; background: #f9f9f9; padding: 32px;">
          <div style="max-width: 480px; margin: auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px #eee; padding: 32px;">
            <h2 style="color: #E31F25; margin-bottom: 16px;">Password Reset Request</h2>
            <p>Hi ${email},</p>
            <p>
              We received a request to reset your Collabridge account password. Use the code below to continue:
            </p>
            <div style="margin: 24px 0; padding: 16px; background: #fff1f2; border-radius: 6px; font-size: 2em; text-align: center; letter-spacing: 6px;">
              <strong style="color: #E31F25;">${otp}</strong>
            </div>
            <p>
              <b>This code expires in ${validityMinutes} minutes.</b><br>
              If you did not request a password reset, please ignore this email — your password will remain unchanged.
            </p>
            <p>For your security, never share this code with anyone.</p>
            <hr style="margin: 32px 0;">
            <p style="font-size: 0.9em; color: #777;">
              Collabridge Portal &mdash; Password Security Team
            </p>
          </div>
        </div>
      `
    };
};

module.exports = {
    otpEmailTemplate,
    passwordResetEmailTemplate
};
