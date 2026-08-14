// backend/emailService.js — Reusable SMTP Email Service using Nodemailer
const nodemailer = require('nodemailer');
require('dotenv').config();

// SMTP configuration from environment variables
const EMAIL_HOST = process.env.EMAIL_HOST || 'smtp.gmail.com';
const EMAIL_PORT = parseInt(process.env.EMAIL_PORT) || 587;
const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;

if (!EMAIL_USER || !EMAIL_PASS) {
  console.warn('[SMTP] Warning: EMAIL_USER or EMAIL_PASS not configured in environment variables.');
}

// Create SMTP Transporter
const transporter = nodemailer.createTransport({
  host: EMAIL_HOST,
  port: EMAIL_PORT,
  secure: EMAIL_PORT === 465, // true for 465, false for 587/other ports
  auth: {
    user: EMAIL_USER,
    pass: EMAIL_PASS,
  },
  tls: {
    rejectUnauthorized: false // Ignore certificate validation errors (common in proxy/firewall setups)
  }
});

/**
 * Verify SMTP connection configuration at startup.
 */
const verifySMTP = async () => {
  return new Promise((resolve, reject) => {
    console.log(`[SMTP] Verifying connection to ${EMAIL_HOST}:${EMAIL_PORT}...`);
    transporter.verify((error, success) => {
      if (error) {
        console.error('[SMTP] Configuration verification failed:', error.message);
        reject(error);
      } else {
        console.log('[SMTP] Service verified successfully. Transporter is ready.');
        resolve(success);
      }
    });
  });
};

// Automatic validation on startup
verifySMTP().catch(err => {
  console.warn('[SMTP] Server started, but email service is offline. Please check your credentials in .env');
});

/**
 * Helper to delay execution (used for retry backoff)
 */
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Send an email with retry logic for temporary SMTP failures.
 * 
 * @param {object} options - Mail options
 * @param {string} options.to - Receiver address
 * @param {string} options.subject - Subject line
 * @param {string} [options.text] - Plain text body
 * @param {string} [options.html] - HTML body
 * @param {number} [retries=3] - Maximum retry attempts
 * @param {number} [delayMs=1000] - Initial delay before retry in milliseconds
 */
const sendEmail = async (options, retries = 3, delayMs = 1000) => {
  const mailOptions = {
    from: `"${process.env.EMAIL_FROM_NAME || 'CleanCode Club'}" <${EMAIL_USER}>`,
    to: options.to,
    bcc: EMAIL_USER, // Automatically send a copy to the sender's email so they can verify deliveries
    subject: options.subject,
    text: options.text || '',
    html: options.html || '',
  };

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`[SMTP] Sending email to ${options.to} (Attempt ${attempt}/${retries})...`);
      const info = await transporter.sendMail(mailOptions);
      console.log(`[SMTP] Email sent successfully: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error(`[SMTP] Error on attempt ${attempt}:`, error.message);

      const isNetworkError = error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET' || error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'EHOSTUNREACH';
      const isTemporary = (error.responseCode && error.responseCode >= 400 && error.responseCode < 500) || isNetworkError;

      if (attempt < retries && isTemporary) {
        const backoff = delayMs * Math.pow(2, attempt - 1);
        console.log(`[SMTP] Temporary failure or network issue detected. Retrying in ${backoff}ms...`);
        await delay(backoff);
      } else {
        return { success: false, error: error.message };
      }
    }
  }
};

/**
 * Predefined Email Templates
 */
const templates = {
  /**
   * Welcome / Registration Email
   */
  welcome: (username) => ({
    subject: 'Welcome to CleanCode Club!',
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(99, 102, 241, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #1e204a, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #818cf8; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">AI-Powered Competency Matching</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
            <h2 style="color: #f8fafc; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">Hi ${username},</h2>
            <p style="margin: 0 0 16px;">Welcome to CleanCode Club! Your account has been registered successfully. We are excited to have you onboard.</p>
            <p style="margin: 0 0 24px;">You can now log in to access your projects, submit peer reviews, track system performance metrics, and collaborate with your teammates.</p>
            
            <div style="text-align: center; margin: 36px 0;">
              <a href="http://localhost:5173/login" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(99, 102, 241, 0.3);">Log In to Dashboard</a>
            </div>
            
            <p style="margin: 0;">If you have any questions, feel free to reply directly to this email.</p>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
            <p style="margin: 0;">You received this automated mail as a registered member.</p>
          </div>
        </div>
      </div>
    `
  }),

  /**
   * OTP Verification Email
   */
  otp: (otpCode) => ({
    subject: 'Your One-Time Passcode (OTP)',
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(99, 102, 241, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #1e204a, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #818cf8; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Security Verification</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px; text-align: center;">
            <h2 style="color: #f8fafc; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">Two-Factor Authentication</h2>
            <p style="margin: 0 0 24px; color: #94a3b8;">Please use the following One-Time Passcode (OTP) to complete your verification. This code is valid for 10 minutes.</p>
            
            <div style="background-color: rgba(99, 102, 241, 0.08); border: 1px dashed #6366f1; color: #38bdf8; font-size: 36px; font-weight: 800; letter-spacing: 6px; padding: 20px; border-radius: 12px; margin: 30px auto; max-width: 220px; text-shadow: 0 0 10px rgba(56, 189, 248, 0.2);">
              ${otpCode}
            </div>
            
            <p style="font-size: 13px; color: #64748b; margin: 24px 0 0;">If you did not request this OTP, please ignore this email or contact support immediately.</p>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
            <p style="margin: 0;">This security code is confidential and should not be shared.</p>
          </div>
        </div>
      </div>
    `
  }),

  /**
   * Password Reset Email
   */
  passwordReset: (resetLink) => ({
    subject: 'Reset Your Password',
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(239, 68, 68, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #31131c, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #ef4444; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #f87171; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Account Security</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
            <h2 style="color: #f8fafc; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">Forgot Your Password?</h2>
            <p style="margin: 0 0 16px;">We received a request to reset the password for your CleanCode Club account. Click the button below to choose a new password. This link is valid for 1 hour.</p>
            
            <div style="text-align: center; margin: 36px 0;">
              <a href="${resetLink}" style="background: linear-gradient(135deg, #ef4444, #b91c1c); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(239, 68, 68, 0.3);">Reset My Password</a>
            </div>
            
            <p style="margin: 0 0 8px; font-size: 13px; color: #94a3b8;">Or copy and paste this link in your browser:</p>
            <p style="word-break: break-all; font-size: 13px; color: #38bdf8; margin: 0 0 24px;"><a href="${resetLink}" style="color: #38bdf8; text-decoration: none;">${resetLink}</a></p>
            <p style="margin: 0; font-size: 13px; color: #64748b;">If you did not request a password reset, you can safely ignore this email.</p>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
            <p style="margin: 0;">This is an automated safety alert.</p>
          </div>
        </div>
      </div>
    `
  }),

  /**
   * Project Notifications (e.g. Employee matched/assigned to team)
   */
  projectNotification: (projectName, roleName, details) => ({
    subject: `Project Assignment Update: ${projectName}`,
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(16, 185, 129, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #063124, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #10b981; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #34d399; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Team Allocation</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
            <h2 style="color: #f8fafc; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">📋 Project Assigned Update</h2>
            <p style="margin: 0 0 20px;">You have been recruited to a new project delivery team. Details are outlined below:</p>
            
            <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 24px; margin-bottom: 24px;">
              <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                  <td style="padding: 8px 0; color: #94a3b8; font-weight: 600; width: 40%;">Project Name:</td>
                  <td style="padding: 8px 0; color: #f8fafc; font-weight: 700;">${projectName}</td>
                </tr>
                <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                  <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Assigned Role:</td>
                  <td style="padding: 8px 0; color: #10b981; font-weight: 700;">${roleName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #94a3b8; font-weight: 600; vertical-align: top;">Credentials / Info:</td>
                  <td style="padding: 8px 0; color: #e2e8f0; font-size: 13px;">${details}</td>
                </tr>
              </table>
            </div>
            
            <p style="margin: 0 0 24px;">Please log in to your dashboard to review task boards, deadlines, and coordinate with your Team Leader.</p>
            
            <div style="text-align: center; margin: 12px 0 24px;">
              <a href="http://localhost:5173/login" style="background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(16, 185, 129, 0.3);">Open Dashboard</a>
            </div>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
            <p style="margin: 0;">This is an automated resource planning notification.</p>
          </div>
        </div>
      </div>
    `
  }),

  /**
   * Project Created / Details Email Template
   */
  projectCreated: (details) => {
    let skillsHtml = '';
    if (details.skills && Array.isArray(details.skills) && details.skills.length > 0) {
      skillsHtml = `
        <div style="margin-top: 24px;">
          <strong style="color: #f8fafc; display: block; margin-bottom: 12px; font-size: 14px;">🛠️ Required Skills & Roles:</strong>
          <table style="width: 100%; border-collapse: collapse; background-color: rgba(30, 41, 59, 0.2); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 8px; overflow: hidden; font-size: 13px;">
            <thead>
              <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05); text-align: left; background-color: rgba(99, 102, 241, 0.1);">
                <th style="padding: 10px; color: #818cf8; font-weight: 700;">Role</th>
                <th style="padding: 10px; color: #818cf8; font-weight: 700;">Technology</th>
                <th style="padding: 10px; color: #818cf8; font-weight: 700; text-align: center;">Count</th>
                <th style="padding: 10px; color: #818cf8; font-weight: 700; text-align: center;">Exp</th>
              </tr>
            </thead>
            <tbody>
              ${details.skills.map(s => `
                <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05); color: #cbd5e1;">
                  <td style="padding: 10px; font-weight: 600;">${s.roleName || s.role || 'Developer'}</td>
                  <td style="padding: 10px; color: #38bdf8;">${s.techName || s.tech || 'N/A'}</td>
                  <td style="padding: 10px; text-align: center; font-weight: 600;">${s.count || 1}</td>
                  <td style="padding: 10px; text-align: center;">${s.exp || 1} yrs</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    return {
      subject: `🚀 New Project Initialized: ${details.name}`,
      html: `
        <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
          <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(99, 102, 241, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
            <div style="background: linear-gradient(135deg, #1e204a, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
              <h1 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
              <p style="color: #818cf8; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Resource Matching Engine</p>
            </div>
            
            <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
              <h2 style="color: #10b981; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 8px; text-align: center;">🎉 Project Configured Successfully!</h2>
              <p style="text-align: center; color: #94a3b8; font-size: 14px; margin-bottom: 28px; margin-top: 0;">The project requirements have been parsed and matched by our matching model.</p>
              
              <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 24px; margin-bottom: 24px;">
                <h3 style="color: #38bdf8; font-size: 16px; font-weight: 700; margin-top: 0; margin-bottom: 16px; border-bottom: 1px solid rgba(255, 255, 255, 0.05); padding-bottom: 8px;">📋 Project Overview</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                  <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                    <td style="padding: 8px 0; color: #94a3b8; font-weight: 600; width: 40%;">Project ID:</td>
                    <td style="padding: 8px 0; color: #f8fafc; font-weight: 700;">#${details.projectid}</td>
                  </tr>
                  <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                    <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Project Name:</td>
                    <td style="padding: 8px 0; color: #38bdf8; font-weight: 700;">${details.name}</td>
                  </tr>
                  <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                    <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Client:</td>
                    <td style="padding: 8px 0; color: #cbd5e1; font-weight: 600;">${details.client}</td>
                  </tr>
                  <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                    <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Topic / Domain:</td>
                    <td style="padding: 8px 0; color: #f8fafc;">${details.topic || 'Software Development'}</td>
                  </tr>
                  <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                    <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Timeline:</td>
                    <td style="padding: 8px 0; color: #fbbf24; font-weight: 600;">${details.startdate || 'Immediate'} &rarr; ${details.enddate || 'TBD'}</td>
                  </tr>
                  ${details.teamHeadName ? `
                  <tr>
                    <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Assigned Team Lead:</td>
                    <td style="padding: 8px 0; color: #818cf8; font-weight: 700;">${details.teamHeadName}</td>
                  </tr>
                  ` : ''}
                  ${details.teamHeadUserid ? `
                  <tr style="border-top: 1px dashed rgba(99, 102, 241, 0.3);">
                    <td style="padding: 10px 0; color: #10b981; font-weight: 700;">🔑 Team Lead User ID:</td>
                    <td style="padding: 10px 0; color: #10b981; font-weight: 800; font-family: monospace; font-size: 15px;">${details.teamHeadUserid}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #10b981; font-weight: 700;">🔐 Team Lead Password:</td>
                    <td style="padding: 6px 0; color: #10b981; font-weight: 800; font-family: monospace; font-size: 15px;">${details.teamHeadPassword || 'abc@123'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 6px 0; color: #10b981; font-weight: 700;">🔗 Portal Access Link:</td>
                    <td style="padding: 6px 0;"><a href="http://localhost:5173/login" style="color: #38bdf8; font-weight: 700; text-decoration: underline;">http://localhost:5173/login</a></td>
                  </tr>
                  ` : ''}
                </table>
              </div>
  
              <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 24px; margin-bottom: 24px;">
                <strong style="color: #f8fafc; font-size: 14px; display: block; margin-bottom: 8px;">📝 Scope / Description:</strong>
                <p style="margin: 0; color: #94a3b8; font-size: 14px; text-align: justify; line-height: 1.6;">${details.description || 'No detailed description provided.'}</p>
              </div>
  
              ${skillsHtml}
  
              <div style="text-align: center; margin: 36px 0 12px;">
                <a href="http://localhost:5173/login" style="background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(16, 185, 129, 0.3);">Login to Team Leader Portal ➔</a>
              </div>
              
              <p style="color: #64748b; font-size: 12px; text-align: center; margin-top: 24px;">
                If you have any questions or require revisions, please contact support at <a href="mailto:263hro@gmail.com" style="color: #6366f1; text-decoration: none;">263hro@gmail.com</a>.
              </p>
            </div>
            
            <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
              <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
              <p style="margin: 0;">This is an automated matching service notification.</p>
            </div>
          </div>
        </div>
      `
    };
  },

  /**
   * Task Assignment Email Template
   */
  taskAssigned: (details) => ({
    subject: `New Task Assigned: ${details.taskTitle}`,
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(99, 102, 241, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #1e204a, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #818cf8; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Task Allocation</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
            <h2 style="color: #38bdf8; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">🎯 New Task Assigned</h2>
            <p style="margin: 0 0 20px;">Hi ${details.empName}, you have been assigned a new task under project: <strong style="color: #f8fafc;">${details.projectName}</strong></p>
            
            <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 24px; margin-bottom: 24px;">
              <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                  <td style="padding: 8px 0; color: #94a3b8; font-weight: 600; width: 40%;">Task Title:</td>
                  <td style="padding: 8px 0; color: #f8fafc; font-weight: 700;">${details.taskTitle}</td>
                </tr>
                <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                  <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Priority:</td>
                  <td style="padding: 8px 0; color: ${details.priority === 'high' ? '#ef4444' : details.priority === 'medium' ? '#fbbf24' : '#34d399'}; font-weight: 700; text-transform: capitalize;">${details.priority}</td>
                </tr>
                <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                  <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Due Date:</td>
                  <td style="padding: 8px 0; color: #fbbf24; font-weight: 700;">${details.dueDate}</td>
                </tr>
              </table>
            </div>
            
            <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 24px; margin-bottom: 24px;">
              <strong style="color: #f8fafc; font-size: 14px; display: block; margin-bottom: 8px;">📝 Task Description:</strong>
              <p style="margin: 0; color: #94a3b8; font-size: 14px; line-height: 1.6;">${details.description}</p>
            </div>
            
            <p style="margin: 0 0 24px;">Please review your task backlog, update your status/progress, and add notes on completion.</p>
            
            <div style="text-align: center; margin: 12px 0 24px;">
              <a href="http://localhost:5173/login" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(99, 102, 241, 0.3);">Go to Task Workspace</a>
            </div>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
            <p style="margin: 0;">This is an automated workflow notification.</p>
          </div>
        </div>
      </div>
    `
  }),

  /**
   * Project Status Update Email Template
   */
  projectStatusUpdate: (projectName, statusLabel, messageDetails) => ({
    subject: `Project Update: ${projectName} is now ${statusLabel}`,
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(99, 102, 241, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #1e204a, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #818cf8; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Project Status Update</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
            <h2 style="color: #f8fafc; font-size: 20px; font-weight: 700; margin-top: 0; margin-bottom: 16px; text-align: center;">📈 Status Changed to: ${statusLabel}</h2>
            <p style="margin: 0 0 20px; text-align: center;">Your project <strong style="color: #38bdf8;">${projectName}</strong> has been updated.</p>
            
            <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 24px; margin-bottom: 24px; font-size: 14px;">
              <strong>Details:</strong>
              <p style="margin: 8px 0 0; color: #cbd5e1; line-height: 1.6;">${messageDetails}</p>
            </div>
            
            <p style="margin: 0 0 24px; text-align: center;">You can track real-time milestones, tasks, and communicate with the team leads on the portal dashboard.</p>
            
            <div style="text-align: center; margin: 12px 0 24px;">
              <a href="http://localhost:5173/login" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(99, 102, 241, 0.3);">Access Portal</a>
            </div>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
          </div>
        </div>
      </div>
    `
  }),

  /**
   * New Message / Discussion Comment Email Template
   */
  newComment: (projectName, senderName, content) => ({
    subject: `New Message on Project: ${projectName}`,
    html: `
      <div style="background-color: #080a14; padding: 40px 20px; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #cbd5e1;">
        <div style="max-width: 580px; margin: 0 auto; background: #111326; border: 1px solid rgba(99, 102, 241, 0.15); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          <div style="background: linear-gradient(135deg, #1e204a, #0f1129); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
            <h1 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
            <p style="color: #818cf8; margin: 6px 0 0; font-size: 13px; font-weight: 500; letter-spacing: 1px; text-transform: uppercase;">Project Communication</p>
          </div>
          <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
            <h2 style="color: #f8fafc; font-size: 18px; font-weight: 700; margin-top: 0; margin-bottom: 12px;">New Comment from ${senderName}</h2>
            <p style="margin: 0 0 16px;">There is a new message in the project discussion for <strong style="color: #38bdf8;">${projectName}</strong>:</p>
            
            <div style="background-color: #161830; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 20px; margin-bottom: 24px; font-size: 14px; color: #e2e8f0; font-style: italic;">
              "${content}"
            </div>
            
            <div style="text-align: center; margin: 12px 0 24px;">
              <a href="http://localhost:5173/login" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 8px 20px rgba(99, 102, 241, 0.3);">Reply in Dashboard</a>
            </div>
          </div>
          <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 24px 32px; text-align: center; font-size: 12px; color: #64748b; background: rgba(0, 0, 0, 0.15);">
            <p style="margin: 0 0 4px;">&copy; 2026 CleanCode Club. All rights reserved.</p>
          </div>
        </div>
      </div>
    `
  })
};

module.exports = {
  transporter,
  verifySMTP,
  sendEmail,
  templates,
};
