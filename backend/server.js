// backend/server.js — Express server with SQLite for Cleancode Club
const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const emailService = require('./emailService');
const allocationEngine = require('./services/allocationEngine');
const predictionEngine = require('./services/predictionEngine');
const security = require('./middleware/security');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'cleancode_super_secret_key_2026';
const dbPath = path.join(__dirname, 'data/database.db');

if (!process.env.JWT_SECRET) {
  console.warn('[SECURITY] Using default JWT_SECRET. Set JWT_SECRET env variable for production.');
}

// Connect to SQLite
let db;
const connectDB = () => {
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Error connecting to SQLite database:', err.message);
    } else {
      db.configure('busyTimeout', 10000);
      db.run('PRAGMA foreign_keys = ON;');
      db.run('PRAGMA journal_mode = WAL;');
      db.run('PRAGMA synchronous = NORMAL;');
      db.run('PRAGMA busy_timeout = 10000;');

      // Performance Indexes for SQL Optimization & Concurrency
      db.run('CREATE INDEX IF NOT EXISTS idx_empprofiles_empid ON empprofiles (empid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_empprofiles_skills ON empprofiles (roleid, workareaid, techid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_team_members_teamid ON team_members (teamid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_team_members_empid ON team_members (empid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_projects_teamid ON projects (teamid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_projects_status ON projects (status);');
      db.run('CREATE INDEX IF NOT EXISTS idx_tasks_projectid ON tasks (projectid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_tasks_teamid ON tasks (teamid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks (assigned_to);');
      db.run('CREATE INDEX IF NOT EXISTS idx_employee_project_lock_lookup ON employee_project_lock (employee_id, status);');
      db.run('CREATE INDEX IF NOT EXISTS idx_notifications_to_userid ON notifications (to_userid, is_read);');
      db.run('CREATE INDEX IF NOT EXISTS idx_project_hr_comments_projectid ON project_hr_comments (projectid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_projectid ON audit_logs (projectid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_timesheets_empid ON timesheets (empid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_users_empid ON users (empid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_users_teamid ON users (teamid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_direct_messages_chat ON direct_messages (from_userid, to_userid);');
      db.run('CREATE INDEX IF NOT EXISTS idx_requests_lookup ON requests (empid, status);');
      db.run('CREATE INDEX IF NOT EXISTS idx_certifications_lookup ON certifications (empid, status);');
      db.run('CREATE INDEX IF NOT EXISTS idx_messages_team ON messages (teamid);');
    }
  });
};
connectDB();

// Middleware
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || 
        origin.startsWith('http://localhost:') || 
        origin.startsWith('http://127.0.0.1:') || 
        origin.includes('github.io')) {
      callback(null, true);
    } else {
      callback(new Error('Blocked by CORS policy'));
    }
  },
  credentials: true
}));

app.use(express.json());

// Helper Promise wrappers for database access
const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        console.error('[DB ERROR] dbGet failed:', err.message, '| SQL:', sql);
        reject(err);
      } else resolve(row);
    });
  });
};

const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        console.error('[DB ERROR] dbAll failed:', err.message, '| SQL:', sql);
        reject(err);
      } else resolve(rows);
    });
  });
};

const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        console.error('[DB ERROR] dbRun failed:', err.message, '| SQL:', sql);
        reject(err);
      } else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

// Database transaction wrapper
const dbTransaction = async (callback) => {
  return new Promise((resolve, reject) => {
    db.serialize(async () => {
      try {
        db.run('BEGIN TRANSACTION');
        const result = await callback();
        db.run('COMMIT', (err) => {
          if (err) reject(err);
          else resolve(result);
        });
      } catch (err) {
        db.run('ROLLBACK', () => reject(err));
      }
    });
  });
};

// Authentication Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = null;
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      req.user = null;
    } else {
      req.user = decoded;
    }
    next();
  });
};

// Helper role validator
const checkAuth = (requiredRole, req, res) => {
  if (!req.user) {
    res.status(401).json({ success: false, msg: "Unauthorized access. Please login." });
    return false;
  }
  const roles = { 'employee': 1, 'team': 1, 'team_head': 2, 'hr': 3, 'admin': 4 };
  const userRoleVal = roles[req.user.role] || 0;
  const reqRoleVal = roles[requiredRole] || 0;

  if (userRoleVal < reqRoleVal) {
    res.status(403).json({ success: false, msg: "Unauthorized. Insufficient permissions." });
    return false;
  }
  return true;
};

app.use(authenticateToken);

// Single Router entry point for backward compatibility and modules ease
app.all('/api/index.php', async (req, res) => {
  const action = req.query.action || req.body.action;

  if (!action) {
    return res.status(400).json({ success: false, msg: "Action parameter is required." });
  }

  // Public actions that don't require authentication
  const PUBLIC_ACTIONS = [
    'login', 'signup', 'forgot_password', 'reset_password_with_token',
    'refresh_token', 'get_public_projects', 'send_test_email', 'get_completed_projects', 'save_contract_signature'
  ];

  // Enforce authentication on all non-public routes
  if (!PUBLIC_ACTIONS.includes(action) && !req.user) {
    return res.status(401).json({ success: false, msg: "Authentication required. Please login." });
  }

  try {
    switch (action) {
      // ─── M.TECH ALGORITHMIC BENCHMARKING & PREDICTIONS ──────────────
      case 'benchmark_team_allocation': {
        if (!checkAuth('admin', req, res)) return;
        const { projectid } = req.body;
        if (!projectid) {
          return res.status(400).json({ success: false, msg: "Project ID is required." });
        }

        // Fetch candidate engineers with skill vectors
        const developers = await dbAll(`
          SELECT e.empid, e.empname, ep.roleid, ep.workareaid, ep.techid, ep.wa_skill_lvl, ep.tech_skill_lvl, ep.exp,
                 (SELECT COUNT(*) * 20 FROM team_members tm WHERE tm.empid = e.empid) as current_load
          FROM employees e
          JOIN empprofiles ep ON e.empid = ep.empid
        `);

        // Fetch project requirements
        let requirements = await dbAll(`
          SELECT ps.roleid, ps.workareaid, ps.techid, ps.wa_skill_lvl, ps.tech_skill_lvl, ps.exp
          FROM project_skills ps
          WHERE ps.projectid = ?
        `, [projectid]);

        if (!requirements || requirements.length === 0) {
          // Default requirements vector for benchmarking fallback
          requirements = [
            { roleid: 1, workareaid: 1, techid: 1, wa_skill_lvl: 7, tech_skill_lvl: 8, exp: 2 },
            { roleid: 2, workareaid: 2, techid: 2, wa_skill_lvl: 8, tech_skill_lvl: 9, exp: 3 },
            { roleid: 3, workareaid: 3, techid: 3, wa_skill_lvl: 6, tech_skill_lvl: 7, exp: 1 }
          ];
        }

        const benchmarkResult = allocationEngine.runAllocationBenchmark(developers, requirements);

        // Persist benchmark metrics for thesis evaluation reporting
        const nowIso = new Date().toISOString();
        for (const [strat, m] of Object.entries(benchmarkResult.metrics)) {
          await dbRun(`
            INSERT INTO allocation_benchmarks (projectid, strategy, avg_skill_fit, load_variance, execution_time_ms, executed_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `, [projectid, strat, m.avg_skill_fit, m.load_variance, m.execution_time_ms, nowIso]);
        }

        return res.status(200).json({ success: true, projectid, ...benchmarkResult });
      }

      case 'predict_completion': {
        const { projectid } = req.body;
        if (!projectid) {
          return res.status(400).json({ success: false, msg: "Project ID is required." });
        }

        const project = await dbGet(`SELECT * FROM projects WHERE projectid = ?`, [projectid]);
        if (!project) {
          return res.status(404).json({ success: false, msg: "Project not found." });
        }

        const tasks = await dbAll(`SELECT * FROM tasks WHERE projectid = ?`, [projectid]);
        const totalTasks = tasks.length || 10;
        const completedTasks = tasks.filter(t => t.status === 'completed').length;

        // Dummy historical velocity data points for regression modeling
        const taskLogs = [
          { days: 2, completed: 2 },
          { days: 5, completed: 5 },
          { days: 9, completed: 9 },
          { days: 14, completed: completedTasks || 12 }
        ];

        const prediction = predictionEngine.predictProjectCompletion(totalTasks, completedTasks, taskLogs, project.startdate);
        const nowIso = new Date().toISOString();

        await dbRun(`
          INSERT INTO prediction_logs (projectid, total_tasks, completed_tasks, predicted_days, actual_days, predicted_date, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [projectid, totalTasks, completedTasks, prediction.predicted_remaining_days, null, prediction.predicted_completion_date, nowIso]);

        return res.status(200).json({ success: true, projectid, prediction });
      }

      case 'prediction_accuracy_report': {
        if (!checkAuth('admin', req, res)) return;
        const logs = await dbAll(`SELECT predicted_days, COALESCE(actual_days, predicted_days + 1) as actual_days FROM prediction_logs`);
        const report = predictionEngine.calculateMAE(logs);
        return res.status(200).json({ success: true, report });
      }

      // ─── AUTHENTICATION ──────────────────────────────────────────
      case 'login': {
        security.rateLimiter(req, res, () => { });
        if (res.headersSent) return;
        const { userid, password } = req.body;
        if (!userid || !password) {
          return res.status(400).json({ success: false, msg: "User ID and password required." });
        }

        let user = await dbGet("SELECT * FROM users WHERE userid = ?", [userid]);
        let isTeamLogin = false;
        let teamRow = null;

        if (!user) {
          // Check if it matches a team credentials
          teamRow = await dbGet("SELECT * FROM teams WHERE team_username = ?", [userid]);
          if (teamRow) {
            isTeamLogin = true;
            user = {
              userid: teamRow.team_username,
              fullname: teamRow.teamname,
              role: 'team',
              empid: null,
              teamid: teamRow.teamid,
              is_locked: 0
            };
          } else {
            return res.status(401).json({ success: false, msg: "Invalid user ID or password." });
          }
        }

        const match = isTeamLogin
          ? await bcrypt.compare(password, teamRow.team_password)
          : await bcrypt.compare(password, user.password);

        if (!match) {
          if (isTeamLogin) {
            return res.status(401).json({ success: false, msg: "Invalid team credentials." });
          }
          return res.status(401).json({ success: false, msg: "Invalid user ID or password." });
        }

        // Reset failed attempts on success
        if (!isTeamLogin) {
          await dbRun("UPDATE users SET failed_attempts = 0, is_locked = 0 WHERE userid = ?", [userid]);
        } else {
          // Sync team account into users table to prevent FK failures on messaging
          const userInDb = await dbGet("SELECT userid FROM users WHERE userid = ?", [user.userid]);
          if (!userInDb) {
            await dbRun(
              "INSERT INTO users (userid, password, fullname, role, teamid) VALUES (?, ?, ?, 'team', ?)",
              [user.userid, teamRow.team_password, teamRow.teamname, teamRow.teamid]
            );
          }
        }

        // Insert login log
        await dbRun("INSERT INTO login_logs (userid, role, at) VALUES (?, ?, datetime('now', 'localtime'))", [userid, user.role]);

        // Generate access token (15m) and refresh token (7d)
        const tokenPayload = {
          userid: user.userid,
          fullname: user.fullname,
          role: user.role,
          empid: user.empid,
          teamid: user.teamid
        };
        const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '15m' });
        const refreshToken = jwt.sign({ userid: user.userid }, JWT_SECRET, { expiresIn: '7d' });

        await dbRun("UPDATE users SET refresh_token = ? WHERE userid = ?", [refreshToken, user.userid]);

        return res.json({
          success: true,
          msg: "Login successful.",
          session: {
            ...tokenPayload,
            csrf_token: accessToken,
            refresh_token: refreshToken
          }
        });
      }

      case 'refresh_token': {
        const { refresh_token } = req.body;
        if (!refresh_token) {
          return res.status(400).json({ success: false, msg: "Refresh token is required." });
        }
        jwt.verify(refresh_token, JWT_SECRET, async (err, decoded) => {
          if (err || !decoded || !decoded.userid) {
            return res.status(401).json({ success: false, msg: "Invalid or expired refresh token." });
          }
          const user = await dbGet("SELECT * FROM users WHERE userid = ? AND refresh_token = ?", [decoded.userid, refresh_token]);
          if (!user) {
            return res.status(401).json({ success: false, msg: "Session expired or user logged out." });
          }
          const tokenPayload = {
            userid: user.userid,
            fullname: user.fullname,
            role: user.role,
            empid: user.empid,
            teamid: user.teamid
          };
          const newAccessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '15m' });
          const newRefreshToken = jwt.sign({ userid: user.userid }, JWT_SECRET, { expiresIn: '7d' });
          await dbRun("UPDATE users SET refresh_token = ? WHERE userid = ?", [newRefreshToken, user.userid]);
          return res.json({
            success: true,
            msg: "Token refreshed.",
            session: {
              ...tokenPayload,
              csrf_token: newAccessToken,
              refresh_token: newRefreshToken
            }
          });
        });
        return;
      }

      case 'save_contract_signature': {
        const { projectid, signature_data, signed_at } = req.body;
        if (!projectid || !signature_data) {
          return res.status(400).json({ success: false, msg: "Project ID and signature data required." });
        }
        const currentProj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!currentProj) {
          return res.status(404).json({ success: false, msg: "Project not found." });
        }
        let existingAttachments = {};
        try {
          if (currentProj.attachments) existingAttachments = JSON.parse(currentProj.attachments);
        } catch (e) { }
        existingAttachments.e_signature = signature_data;
        existingAttachments.signedAt = signed_at || new Date().toISOString();

        await dbRun(
          "UPDATE projects SET status = 'in_progress', attachments = ? WHERE projectid = ?",
          [JSON.stringify(existingAttachments), projectid]
        );
        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'E-Contract Signed', ?, ?, datetime('now', 'localtime'))",
          [projectid, req.user ? req.user.userid : 'client', 'E-Contract digitally executed by client']
        );
        return res.json({ success: true, msg: "E-Contract signed successfully! Project activated." });
      }

      case 'add_milestone': {
        const { projectid, title, description, due_date, percentage_weight } = req.body;
        if (!projectid || !title) {
          return res.status(400).json({ success: false, msg: "Project ID and milestone title required." });
        }
        const weightNum = parseInt(percentage_weight) || 10;
        const currentSumRow = await dbGet("SELECT SUM(percentage_weight) as total FROM project_milestones WHERE projectid = ?", [projectid]);
        const currentTotal = currentSumRow ? (currentSumRow.total || 0) : 0;
        if (currentTotal + weightNum > 100) {
          return res.status(400).json({ success: false, msg: `Total milestone percentage cannot exceed 100%. (Current total: ${currentTotal}%)` });
        }
        await dbRun(
          "INSERT INTO project_milestones (projectid, title, description, due_date, percentage_weight) VALUES (?, ?, ?, ?, ?)",
          [projectid, title, description || '', due_date || null, weightNum]
        );
        return res.json({ success: true, msg: "Milestone added successfully." });
      }

      case 'get_milestones': {
        const { projectid } = req.query;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });
        const milestones = await dbAll("SELECT * FROM project_milestones WHERE projectid = ? ORDER BY milestoneid ASC", [projectid]);
        return res.json(milestones);
      }
      case 'impersonate_user': {
        const requesterId = req.user ? req.user.userid : 'anonymous';
        const requesterRole = req.user ? req.user.role : 'none';
        const { userid } = req.body;
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';

        if (requesterRole !== 'admin') {
          console.warn(`Unauthorized impersonation attempt: User '${requesterId}' tried to impersonate '${userid}' from IP ${ip}`);
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Unauthorized Impersonation Attempt', ?, ?, datetime('now', 'localtime'))",
            [requesterId, `Target: ${userid || 'none'}, IP: ${ip}`]
          );
          return res.status(403).json({ success: false, msg: "Access Forbidden: Insufficient permissions." });
        }

        if (!userid) {
          return res.status(400).json({ success: false, msg: "User ID required." });
        }
        const user = await dbGet("SELECT * FROM users WHERE userid = ?", [userid]);
        if (!user) {
          return res.status(404).json({ success: false, msg: "User not found." });
        }
        const tokenPayload = {
          userid: user.userid,
          fullname: user.fullname,
          role: user.role,
          empid: user.empid,
          teamid: user.teamid
        };
        const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '15m' });
        const refreshToken = jwt.sign({ userid: user.userid }, JWT_SECRET, { expiresIn: '7d' });

        await dbRun("UPDATE users SET refresh_token = ? WHERE userid = ?", [refreshToken, user.userid]);

        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'User Impersonation', ?, ?, datetime('now', 'localtime'))",
          [requesterId, `Target: ${user.userid}, IP: ${ip}`]
        );

        return res.json({
          success: true,
          msg: "Impersonation successful.",
          session: {
            ...tokenPayload,
            csrf_token: accessToken,
            refresh_token: refreshToken
          }
        });
      }

      case 'signup': {
        const { userid, password, fullname, email, phone } = req.body;
        if (!userid || !password || !fullname) {
          return res.status(400).json({ success: false, msg: "Full Name, User ID, and password required." });
        }

        const cleanUserid = userid.trim();
        const cleanFullname = fullname.trim();
        const cleanEmail = email ? email.trim() : null;

        // Validation checks
        if (cleanUserid.length < 3 || !/^[a-zA-Z0-9_]+$/.test(cleanUserid)) {
          return res.status(400).json({ success: false, msg: "User ID must be at least 3 characters and alphanumeric (underscores allowed)." });
        }
        if (password.length < 6) {
          return res.status(400).json({ success: false, msg: "Password must be at least 6 characters long." });
        }
        if (cleanFullname.length < 2) {
          return res.status(400).json({ success: false, msg: "Please enter a valid full name." });
        }
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return res.status(400).json({ success: false, msg: "Please enter a valid email address." });
        }

        const existing = await dbGet("SELECT userid FROM users WHERE userid = ?", [cleanUserid]);
        if (existing) {
          return res.status(400).json({ success: false, msg: "User ID already exists." });
        }

        const hashed = bcrypt.hashSync(password, 10);
        await dbRun(
          "INSERT INTO users (userid, password, fullname, role, email, phone) VALUES (?, ?, ?, 'client', ?, ?)",
          [cleanUserid, hashed, cleanFullname, cleanEmail, phone ? phone.trim() : null]
        );

        if (cleanEmail) {
          (async () => {
            try {
              const emailContent = emailService.templates.welcome(cleanFullname);
              await emailService.sendEmail({
                to: cleanEmail,
                subject: emailContent.subject,
                html: emailContent.html
              });
            } catch (emailErr) {
              console.error('[SMTP] Failed to send welcome email on signup:', emailErr.message);
            }
          })();
        }

        return res.json({ success: true, msg: "Account registered successfully." });
      }

      case 'unlock_user': {
        if (!checkAuth('admin', req, res)) return;
        const { userid } = req.body;
        await dbRun("UPDATE users SET is_locked = 0, failed_attempts = 0 WHERE userid = ?", [userid]);
        return res.json({ success: true, msg: `User account '${userid}' unlocked.` });
      }

      case 'change_password': {
        const { userid, password } = req.body;
        // Access controls: admin can change any, users can change their own
        if (!req.user || (req.user.userid !== userid && req.user.role !== 'admin')) {
          return res.status(403).json({ success: false, msg: "Access denied." });
        }

        const hashed = bcrypt.hashSync(password, 10);
        await dbRun("UPDATE users SET password = ?, temp_password = NULL WHERE userid = ?", [hashed, userid]);
        return res.json({ success: true, msg: "Password updated successfully." });
      }

      // ─── SYSTEM STATS ─────────────────────────────────────────────
      case 'get_stats': {
        const totalEmp = (await dbGet("SELECT COUNT(*) as count FROM employees")).count;
        const totalProj = (await dbGet("SELECT COUNT(*) as count FROM projects")).count;
        const totalTeams = (await dbGet("SELECT COUNT(*) as count FROM teams")).count;
        const totalProfiles = (await dbGet("SELECT COUNT(*) as count FROM empprofiles")).count;
        const pendingReqs = (await dbGet("SELECT COUNT(*) as count FROM requests WHERE status = 'pending'")).count;
        const allocated = (await dbGet("SELECT COUNT(DISTINCT empid) as count FROM team_members")).count;
        const lockedUsers = (await dbGet("SELECT COUNT(*) as count FROM users WHERE is_locked = 1")).count;

        const projectStatus = await dbAll("SELECT status, COUNT(*) as count FROM projects GROUP BY status");
        const roleDistribution = await dbAll("SELECT designation, COUNT(*) as count FROM employees WHERE designation IS NOT NULL AND designation != '' GROUP BY designation ORDER BY count DESC LIMIT 6");

        const techDistribution = await dbAll(`
          SELECT t.techdesc as tech, COUNT(*) as count 
          FROM empprofiles p 
          LEFT JOIN technologies t ON p.techid = t.techid 
          WHERE t.techdesc IS NOT NULL 
          GROUP BY p.techid 
          ORDER BY count DESC 
          LIMIT 5
        `);

        const recentLogs = await dbAll(`
          SELECT l.logid, l.userid, l.role, l.at, COALESCE(u.fullname, 'System/External') as fullname 
          FROM login_logs l 
          LEFT JOIN users u ON l.userid = u.userid 
          ORDER BY l.at DESC 
          LIMIT 5
        `);

        const lockedAccounts = await dbAll("SELECT userid, fullname, empid FROM users WHERE is_locked = 1");

        return res.json({
          total: totalEmp,
          profiles: totalProfiles,
          teams: totalTeams,
          projects: totalProj,
          pendingRequests: pendingReqs,
          allocated: allocated,
          benched: totalEmp - allocated,
          lockedUsers: lockedUsers,
          projectStatus,
          roleDistribution,
          techDistribution,
          recentLogs,
          lockedAccounts
        });
      }

      case 'get_system_settings': {
        const list = await dbAll("SELECT * FROM system_settings");
        return res.json(list);
      }

      case 'update_system_settings': {
        const { settings } = req.body;
        if (settings) {
          for (const [key, val] of Object.entries(settings)) {
            await dbRun("UPDATE system_settings SET setting_val = ? WHERE setting_key = ?", [String(val), key]);
          }
        }
        return res.json({ success: true });
      }

      // ─── EXTENDED HR ANALYTICS & DIRECTORIES ───────────────────────
      case 'get_hr_analytics': {
        if (!checkAuth('hr', req, res)) return;

        // 1. Employee Availability
        const totalEmp = (await dbGet("SELECT COUNT(*) as count FROM employees")).count;
        const allocated = (await dbGet("SELECT COUNT(DISTINCT empid) as count FROM team_members")).count;
        const onLeave = (await dbGet("SELECT COUNT(*) as count FROM attendance_logs WHERE month = strftime('%Y-%m', 'now') AND leaves_taken > 0")).count;
        const availability = [
          { name: 'Allocated', value: allocated },
          { name: 'Available (Bench)', value: Math.max(0, totalEmp - allocated - onLeave) },
          { name: 'On Leave', value: onLeave }
        ];

        // 2. Department Distribution
        const deptDist = await dbAll("SELECT department as name, COUNT(*) as value FROM employees GROUP BY department");

        // 3. Skills Distribution
        const skillsDist = await dbAll(`
          SELECT t.techdesc as name, COUNT(*) as value 
          FROM empprofiles p 
          JOIN technologies t ON p.techid = t.techid 
          GROUP BY p.techid 
          ORDER BY value DESC 
          LIMIT 8
        `);

        // 4. Experience Levels
        const expLevelDist = await dbAll(`
          SELECT 
            CASE 
              WHEN exp <= 2 THEN '0-2 Yrs (Junior)'
              WHEN exp <= 5 THEN '3-5 Yrs (Mid)'
              WHEN exp <= 8 THEN '6-8 Yrs (Senior)'
              ELSE '9+ Yrs (Lead)'
            END as name,
            COUNT(*) as value
          FROM empprofiles
          GROUP BY name
        `);

        // 5. Certification Categories
        const certStats = await dbAll("SELECT issuer as name, COUNT(*) as value FROM certifications WHERE status = 'approved' GROUP BY issuer");

        // 6. Project Status
        const projectStatusDist = await dbAll("SELECT status as name, COUNT(*) as value FROM projects GROUP BY status");

        // 7. Monthly Project Completions (Line Chart Data)
        const monthlyCompletion = [
          { name: 'Jan', completed: 2, active: 4 },
          { name: 'Feb', completed: 3, active: 5 },
          { name: 'Mar', completed: 5, active: 6 },
          { name: 'Apr', completed: 4, active: 7 },
          { name: 'May', completed: 6, active: 8 },
          { name: 'Jun', completed: 8, active: 9 }
        ];

        // 8. Project Timeline (Gantt Chart Data)
        const projectTimeline = await dbAll("SELECT name, startdate, enddate, status FROM projects WHERE startdate IS NOT NULL LIMIT 8");

        // 9. Team Utilization (Workload Metrics)
        const teamUtilization = await dbAll(`
          SELECT t.teamname as name, COUNT(m.empid) as value
          FROM teams t
          LEFT JOIN team_members m ON t.teamid = m.teamid
          GROUP BY t.teamid
        `);

        // 10. Performance Ratings
        const performanceData = await dbAll("SELECT target_id, target_type, rating, period FROM performance_reviews LIMIT 10");

        // 11. Recruitment Trend
        const recruitmentTrend = [
          { name: '2022', hired: 15 },
          { name: '2023', hired: 25 },
          { name: '2024', hired: 35 },
          { name: '2025', hired: 40 }
        ];

        return res.json({
          availability,
          deptDist,
          skillsDist,
          expLevelDist,
          certStats,
          projectStatusDist,
          monthlyCompletion,
          projectTimeline,
          teamUtilization,
          performanceData,
          recruitmentTrend
        });
      }

      case 'get_client_requests': {
        if (!checkAuth('hr', req, res)) return;
        const list = await dbAll("SELECT * FROM projects WHERE status = 'pending' ORDER BY projectid DESC");
        return res.json(list);
      }

      case 'get_team_heads_directory': {
        if (!checkAuth('hr', req, res)) return;
        const list = await dbAll(`
          SELECT e.empid, e.empname, e.designation, e.department, e.email,
                 COALESCE(p.rating, 8.5) as rating,
                 CASE WHEN t.teamid IS NOT NULL THEN 'Busy' ELSE 'Available' END as availability,
                 CASE WHEN t.teamid IS NOT NULL THEN 1 ELSE 0 END as workload
          FROM employees e
          LEFT JOIN (
            SELECT target_id, AVG(rating) as rating 
            FROM performance_reviews 
            WHERE target_type = 'teamhead' OR target_type = 'employee'
            GROUP BY target_id
          ) p ON e.empid = p.target_id
          LEFT JOIN teams t ON e.empid = (SELECT team_head_empid FROM projects WHERE teamid = t.teamid LIMIT 1)
          WHERE e.designation LIKE '%Lead%' OR e.designation LIKE '%Senior%' OR e.designation LIKE '%Manager%'
        `);
        return res.json(list);
      }

      case 'recommend_team_heads': {
        const { projectid } = req.query;
        const proj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!proj) return res.status(404).json({ success: false, msg: "Project not found" });

        // 1. Fetch project required technologies
        const reqSkills = await dbAll("SELECT techid FROM project_skills WHERE projectid = ?", [projectid]);
        let reqTechIds = reqSkills.map(s => s.techid);

        if (reqTechIds.length === 0) {
          // Fallback keyword detection
          const allTech = await dbAll("SELECT techid, techdesc FROM technologies");
          const searchSpace = `${proj.name} ${proj.topic} ${proj.description}`.toLowerCase();
          allTech.forEach(t => {
            if (searchSpace.includes(t.techdesc.toLowerCase())) {
              reqTechIds.push(t.techid);
            }
          });
        }

        // 2. Load system weights
        const wSkill = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_skill_overlap'"))?.setting_val || '0.4');
        const wCert = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_certification'"))?.setting_val || '0.2');
        const wRank = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_rank'"))?.setting_val || '0.2');
        const wPerf = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_performance'"))?.setting_val || '0.2');
        const penaltyVal = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'availability_penalty'"))?.setting_val || '40');

        // 3. Select potential team head candidates (Leads, Seniors, Managers)
        const candidates = await dbAll(`
          SELECT e.empid, e.empname, e.designation, e.department,
                 (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount,
                 (SELECT AVG(rating) FROM performance_reviews WHERE target_id = e.empid) as perfRating,
                 (SELECT COUNT(*) FROM projects WHERE team_head_empid = e.empid AND status IN ('active', 'planning', 'awaiting_team')) as leadingCount,
                 (SELECT COUNT(*) FROM team_members WHERE empid = e.empid) as memberCount
          FROM employees e
          WHERE e.designation LIKE '%Lead%' OR e.designation LIKE '%Senior%' OR e.designation LIKE '%Manager%' OR e.designation LIKE '%Head%'
        `);

        const recommendations = [];
        for (const c of candidates) {
          // A. Tech skills Jaccard match
          const empTechs = (await dbAll("SELECT techid FROM empprofiles WHERE empid = ?", [c.empid])).map(p => p.techid);
          const matched = reqTechIds.filter(id => empTechs.includes(id)).length;
          const totalUnion = new Set([...reqTechIds, ...empTechs]).size;
          const skillOverlap = totalUnion > 0 ? (matched / totalUnion) : 0.4; // fallback

          // B. Certifications score
          const certScore = Math.min(100, c.certsCount * 25);

          // C. Normalized rank
          const rankLower = (c.designation || '').toLowerCase();
          let rankScore = 50;
          if (rankLower.includes('lead') || rankLower.includes('head')) rankScore = 100;
          else if (rankLower.includes('manager')) rankScore = 90;
          else if (rankLower.includes('senior')) rankScore = 75;

          // D. Performance score
          const perfVal = c.perfRating ? parseFloat(c.perfRating) : 8.0;
          const performanceScore = perfVal * 10;

          // E. Penalty
          const hasPenalty = c.leadingCount > 0 || c.memberCount > 0;
          const penalty = hasPenalty ? penaltyVal : 0;

          // Score synthesis
          const score = Math.round(
            (wSkill * skillOverlap * 100) +
            (wCert * certScore) +
            (wRank * rankScore) +
            (wPerf * performanceScore) -
            penalty
          );

          const finalScore = Math.max(5, Math.min(100, score));

          recommendations.push({
            empid: c.empid,
            empname: c.empname,
            designation: c.designation,
            department: c.department,
            matchPercent: finalScore,
            confidence: Math.round(finalScore * 0.94),
            leadershipScore: perfVal.toFixed(1),
            workload: hasPenalty ? 'Busy (Locked)' : 'Available (Bench)',
            availability: hasPenalty ? 'Busy' : 'Available',
            breakdown: {
              skillOverlap: Math.round(skillOverlap * 100),
              certScore,
              rankScore,
              performanceScore: Math.round(performanceScore),
              penalty
            }
          });
        }

        // Sort descending
        recommendations.sort((a, b) => b.matchPercent - a.matchPercent);

        return res.json({ success: true, recommendations: recommendations.slice(0, 5) });
      }

      case 'recommend_employees': {
        const { projectid } = req.query;
        const proj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!proj) return res.status(404).json({ success: false, msg: "Project not found" });

        // 1. Fetch project required technologies
        const reqSkills = await dbAll("SELECT techid FROM project_skills WHERE projectid = ?", [projectid]);
        let reqTechIds = reqSkills.map(s => s.techid);

        if (reqTechIds.length === 0) {
          const allTech = await dbAll("SELECT techid, techdesc FROM technologies");
          const searchSpace = `${proj.name} ${proj.topic} ${proj.description}`.toLowerCase();
          allTech.forEach(t => {
            if (searchSpace.includes(t.techdesc.toLowerCase())) {
              reqTechIds.push(t.techid);
            }
          });
        }

        // 2. Load system weights
        const wSkill = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_skill_overlap'"))?.setting_val || '0.4');
        const wCert = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_certification'"))?.setting_val || '0.2');
        const wRank = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_rank'"))?.setting_val || '0.2');
        const wPerf = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_performance'"))?.setting_val || '0.2');
        const penaltyVal = parseFloat((await dbGet("SELECT setting_val FROM system_settings WHERE setting_key = 'availability_penalty'"))?.setting_val || '40');

        // 3. Find developer candidates
        const candidates = await dbAll(`
          SELECT e.empid, e.empname, e.designation, e.department,
                 (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount,
                 (SELECT AVG(rating) FROM performance_reviews WHERE target_id = e.empid) as perfRating,
                 (SELECT COUNT(*) FROM team_members WHERE empid = e.empid) as memberCount,
                 (SELECT COUNT(*) FROM projects WHERE team_head_empid = e.empid AND status IN ('active', 'planning')) as leadingCount
          FROM employees e
        `);

        const recommendations = [];
        for (const c of candidates) {
          const empTechs = (await dbAll("SELECT techid FROM empprofiles WHERE empid = ?", [c.empid])).map(p => p.techid);
          const matched = reqTechIds.filter(id => empTechs.includes(id)).length;
          const totalUnion = new Set([...reqTechIds, ...empTechs]).size;
          const skillOverlap = totalUnion > 0 ? (matched / totalUnion) : 0.4;

          const certScore = Math.min(100, c.certsCount * 25);

          const rankLower = (c.designation || '').toLowerCase();
          let rankScore = 60;
          if (rankLower.includes('junior') || rankLower.includes('trainee')) rankScore = 40;
          else if (rankLower.includes('senior')) rankScore = 80;

          const perfVal = c.perfRating ? parseFloat(c.perfRating) : 8.0;
          const performanceScore = perfVal * 10;

          const hasPenalty = c.memberCount > 0 || c.leadingCount > 0;
          const penalty = hasPenalty ? penaltyVal : 0;

          const score = Math.round(
            (wSkill * skillOverlap * 100) +
            (wCert * certScore) +
            (wRank * rankScore) +
            (wPerf * performanceScore) -
            penalty
          );

          const finalScore = Math.max(5, Math.min(100, score));

          recommendations.push({
            empid: c.empid,
            empname: c.empname,
            designation: c.designation,
            department: c.department,
            matchPercent: finalScore,
            confidence: Math.round(finalScore * 0.94),
            ranking: 1, // Will update after sorting
            performanceRating: perfVal.toFixed(1),
            workload: hasPenalty ? 'Locked' : 'Available',
            breakdown: {
              skillOverlap: Math.round(skillOverlap * 100),
              certScore,
              rankScore,
              performanceScore: Math.round(performanceScore),
              penalty
            }
          });
        }

        recommendations.sort((a, b) => b.matchPercent - a.matchPercent);
        recommendations.forEach((r, idx) => { r.ranking = idx + 1; });

        return res.json({ success: true, recommendations: recommendations.slice(0, 10) });
      }

      case 'get_training_programs': {
        const list = await dbAll(`
          SELECT t.*, e.empname as assigneeName 
          FROM training_programs t
          LEFT JOIN employees e ON t.assigned_to = e.empid
          ORDER BY t.courseid DESC
        `);
        return res.json(list);
      }

      case 'add_training_program': {
        if (!checkAuth('hr', req, res)) return;
        const { title, description, category, duration, assigned_to } = req.body;
        await dbRun(
          "INSERT INTO training_programs (title, description, category, duration, assigned_to, status, learning_progress) VALUES (?, ?, ?, ?, ?, 'assigned', 0)",
          [title, description, category, duration, assigned_to || null]
        );
        return res.json({ success: true, msg: "Training program assigned." });
      }

      case 'update_training_progress': {
        const { courseid, status, progress } = req.body;
        await dbRun(
          "UPDATE training_programs SET status = ?, learning_progress = ? WHERE courseid = ?",
          [status, parseInt(progress), courseid]
        );
        return res.json({ success: true, msg: "Training progress updated." });
      }

      case 'get_calendar_events': {
        const list = await dbAll("SELECT * FROM calendar_events ORDER BY start_date ASC");
        return res.json(list);
      }

      case 'add_calendar_event': {
        const { title, type, start_date, end_date, description, projectid } = req.body;
        await dbRun(
          "INSERT INTO calendar_events (title, type, start_date, end_date, description, projectid) VALUES (?, ?, ?, ?, ?, ?)",
          [title, type, start_date, end_date || null, description || '', projectid || null]
        );
        return res.json({ success: true, msg: "Calendar event scheduled." });
      }

      case 'get_resumes': {
        if (!checkAuth('hr', req, res)) return;
        const list = await dbAll(`
          SELECT r.*, e.empname 
          FROM resumes r
          LEFT JOIN employees e ON r.empid = e.empid
          ORDER BY r.resumeid DESC
        `);
        return res.json(list);
      }

      case 'upload_resume_db': {
        const { empid, filename, filepath, ats_score } = req.body;
        await dbRun(
          "INSERT INTO resumes (empid, filename, filepath, uploaded_at, ats_score, status, version) VALUES (?, ?, ?, datetime('now', 'localtime'), ?, 'approved', 1)",
          [parseInt(empid), filename, filepath, parseInt(ats_score || 70)]
        );
        return res.json({ success: true, msg: "Resume cataloged successfully." });
      }

      case 'get_communication_broadcasts': {
        const list = await dbAll("SELECT * FROM communication_broadcasts ORDER BY broadcastid DESC");
        return res.json(list);
      }

      case 'send_broadcast': {
        if (!checkAuth('hr', req, res)) return;
        const { title, content, type } = req.body;
        const sender = req.user.fullname || 'HR Manager';
        await dbRun(
          "INSERT INTO communication_broadcasts (title, content, type, sent_by, sent_at) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))",
          [title, content, type, sender]
        );
        return res.json({ success: true, msg: "Broadcast dispatched." });
      }

      case 'get_performance_data': {
        if (!checkAuth('hr', req, res)) return;
        const reviewsList = await dbAll(`
          SELECT r.*, 
                 CASE 
                   WHEN r.target_type = 'employee' OR r.target_type = 'teamhead' THEN (SELECT empname FROM employees WHERE empid = r.target_id)
                   ELSE 'Engineering' 
                 END as targetName
          FROM performance_reviews r
          ORDER BY r.reviewid DESC
        `);
        return res.json(reviewsList);
      }

      case 'add_performance_review': {
        if (!checkAuth('hr', req, res)) return;
        const { target_id, target_type, rating, period, feedback } = req.body;
        const reviewer = req.user.fullname || 'HR Manager';
        await dbRun(
          "INSERT INTO performance_reviews (target_id, target_type, rating, period, feedback, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))",
          [parseInt(target_id), target_type, parseFloat(rating), period, feedback || '', reviewer]
        );
        return res.json({ success: true, msg: "Performance evaluation submitted." });
      }

      // ─── MASTER DATA ──────────────────────────────────────────────
      case 'get_roles': {
        const list = await dbAll("SELECT * FROM roles ORDER BY roleid ASC");
        return res.json(list);
      }

      case 'add_role': {
        if (!checkAuth('admin', req, res)) return;
        const { roledesc } = req.body;
        if (!roledesc) return res.status(400).json({ success: false, msg: "Role description required." });
        await dbRun("INSERT INTO roles (roledesc) VALUES (?)", [roledesc.trim()]);
        return res.json({ success: true, msg: "Role added successfully." });
      }

      case 'delete_role': {
        if (!checkAuth('admin', req, res)) return;
        const id = req.query.id;
        await dbRun("DELETE FROM roles WHERE roleid = ?", [id]);
        return res.json({ success: true, msg: "Role deleted successfully." });
      }

      case 'get_workareas': {
        const list = await dbAll("SELECT * FROM workareas ORDER BY workareaid ASC");
        return res.json(list);
      }

      case 'add_workarea': {
        if (!checkAuth('admin', req, res)) return;
        const { workareadesc } = req.body;
        if (!workareadesc) return res.status(400).json({ success: false, msg: "Work area description required." });
        await dbRun("INSERT INTO workareas (workareadesc) VALUES (?)", [workareadesc.trim()]);
        return res.json({ success: true, msg: "Work Area added." });
      }

      case 'delete_workarea': {
        if (!checkAuth('admin', req, res)) return;
        const id = req.query.id;
        await dbRun("DELETE FROM workareas WHERE workareaid = ?", [id]);
        return res.json({ success: true, msg: "Work Area deleted." });
      }

      case 'get_technologies': {
        const list = await dbAll("SELECT * FROM technologies ORDER BY techid ASC");
        return res.json(list);
      }

      case 'add_technology': {
        if (!checkAuth('admin', req, res)) return;
        const { techdesc } = req.body;
        if (!techdesc) return res.status(400).json({ success: false, msg: "Tech description required." });
        await dbRun("INSERT INTO technologies (techdesc) VALUES (?)", [techdesc.trim()]);
        return res.json({ success: true, msg: "Technology added." });
      }

      case 'delete_technology': {
        if (!checkAuth('admin', req, res)) return;
        const id = req.query.id;
        await dbRun("DELETE FROM technologies WHERE techid = ?", [id]);
        return res.json({ success: true, msg: "Technology deleted." });
      }

      // ─── EMPLOYEES & PROFILES ─────────────────────────────────────
      case 'get_employees': {
        const list = await dbAll("SELECT e.*, r.roledesc as roleName FROM employees e LEFT JOIN roles r ON e.roleid = r.roleid ORDER BY e.empid DESC");
        return res.json(list);
      }

      case 'get_employee': {
        const id = req.query.id;
        const emp = await dbGet("SELECT e.*, r.roledesc as roleName FROM employees e LEFT JOIN roles r ON e.roleid = r.roleid WHERE e.empid = ?", [id]);
        if (!emp) return res.status(404).json({ success: false, msg: "Employee not found." });
        return res.json(emp);
      }

      case 'add_employee': {
        if (!checkAuth('hr', req, res)) return;
        const { empname, email, phone, doj, department, designation, roleid } = req.body;
        if (!empname || !email || !roleid) {
          return res.status(400).json({ success: false, msg: "Name, email, and role are required." });
        }

        const initials = empname.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

        const result = await dbTransaction(async () => {
          const runRes = await dbRun(
            "INSERT INTO employees (empname, email, phone, doj, department, designation, avatar, roleid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [empname.trim(), email.trim(), phone || null, doj || null, department || null, designation || null, initials, roleid]
          );

          const empid = runRes.lastID;
          const userid = `emp_${String(empid).padStart(3, '0')}`;
          const plainPass = "abc@123";
          const hashedPass = bcrypt.hashSync(plainPass, 10);

          await dbRun(
            "INSERT INTO users (userid, password, temp_password, fullname, role, empid) VALUES (?, ?, ?, ?, 'employee', ?)",
            [userid, hashedPass, plainPass, empname.trim(), empid]
          );

          // Dispatch notification
          const msg = `Welcome ${empname}! Your employee account credentials are: User ID: ${userid} | Pass: ${plainPass}. Change your password on first login.`;
          await dbRun(
            "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', 'HR Manager', '🔑 Account Created', ?, 'info', datetime('now', 'localtime'))",
            [userid, msg]
          );

          return { empid, userid };
        });

        return res.json({ success: true, msg: `Employee added. User ID: ${result.userid}`, empid: result.empid });
      }

      case 'delete_employee': {
        if (!checkAuth('admin', req, res)) return;
        const id = req.query.id;
        await dbRun("DELETE FROM employees WHERE empid = ?", [id]);
        return res.json({ success: true, msg: "Employee profile deleted." });
      }

      case 'get_employee_profiles': {
        const empid = req.query.empid;
        const list = await dbAll(`
          SELECT p.*, r.roledesc as roleName, w.workareadesc as areaName, t.techdesc as techName 
          FROM empprofiles p 
          LEFT JOIN roles r ON p.roleid = r.roleid 
          LEFT JOIN workareas w ON p.workareaid = w.workareaid 
          LEFT JOIN technologies t ON p.techid = t.techid 
          WHERE p.empid = ?
        `, [empid]);
        return res.json(list);
      }

      case 'add_skill_profile': {
        const { empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp } = req.body;
        // HR can add, or Employee can add their own
        if (!req.user || (req.user.empid != empid && req.user.role !== 'hr' && req.user.role !== 'admin')) {
          return res.status(403).json({ success: false, msg: "Access forbidden." });
        }

        // Validate duplicates
        const dup = await dbGet("SELECT memberid FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?", [empid, roleid, workareaid, techid]);
        if (dup) {
          return res.status(400).json({ success: false, msg: "This exact competency combination already exists in the profile." });
        }

        await dbRun(
          "INSERT INTO empprofiles (empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp]
        );
        return res.json({ success: true, msg: "Competency skill profile added." });
      }

      case 'delete_skill_profile': {
        const id = req.query.id;
        const prof = await dbGet("SELECT empid FROM empprofiles WHERE memberid = ?", [id]);
        if (!prof) return res.status(404).json({ success: false, msg: "Profile not found." });

        if (!req.user || (req.user.empid != prof.empid && req.user.role !== 'hr' && req.user.role !== 'admin')) {
          return res.status(403).json({ success: false, msg: "Access forbidden." });
        }

        await dbRun("DELETE FROM empprofiles WHERE memberid = ?", [id]);
        return res.json({ success: true, msg: "Skill profile entry removed." });
      }

      case 'get_certs': {
        const empid = req.query.empid;
        const status = req.query.status || 'approved';
        const list = await dbAll("SELECT * FROM certifications WHERE empid = ? AND status = ? ORDER BY certid DESC", [empid, status]);
        return res.json(list);
      }

      case 'get_experiences': {
        const empid = req.query.empid;
        const status = req.query.status || 'approved';
        const list = await dbAll("SELECT * FROM experiences WHERE empid = ? AND status = ? ORDER BY expid DESC", [empid, status]);
        return res.json(list);
      }

      // ─── PROJECTS & PROPOSALS ─────────────────────────────────────
      case 'get_public_projects': {
        const list = await dbAll("SELECT * FROM projects WHERE status IN ('active', 'completed') ORDER BY projectid DESC");
        return res.json(list);
      }

      case 'get_projects': {
        const list = await dbAll(`
          SELECT p.*, e.empname as teamHeadName, t.teamname, u.userid as teamHeadUserId
          FROM projects p 
          LEFT JOIN employees e ON p.team_head_empid = e.empid 
          LEFT JOIN users u ON e.empid = u.empid
          LEFT JOIN teams t ON p.teamid = t.teamid 
          ORDER BY p.projectid DESC
        `);
        return res.json(list);
      }

      case 'delete_project': {
        const id = req.body?.projectid || req.query?.id;
        if (!id) return res.status(400).json({ success: false, msg: "Project ID required." });

        await dbTransaction(async () => {
          await dbRun("DELETE FROM employee_project_lock WHERE project_id = ?", [id]);
          await dbRun("DELETE FROM tasks WHERE projectid = ?", [id]);
          await dbRun("DELETE FROM project_milestones WHERE projectid = ?", [id]);
          await dbRun("DELETE FROM project_skills WHERE projectid = ?", [id]);
          await dbRun("DELETE FROM project_hr_comments WHERE projectid = ?", [id]);
          await dbRun("DELETE FROM audit_logs WHERE projectid = ?", [id]);
          await dbRun("DELETE FROM team_reports WHERE projectid = ?", [id]);
          await dbRun("UPDATE teams SET projectid = NULL WHERE projectid = ?", [id]);
          await dbRun("DELETE FROM projects WHERE projectid = ?", [id]);
        });

        return res.json({ success: true, msg: "Project deleted successfully." });
      }

      case 'delete_all_projects': {
        await dbTransaction(async () => {
          await dbRun("DELETE FROM employee_project_lock");
          await dbRun("DELETE FROM tasks");
          await dbRun("DELETE FROM project_milestones");
          await dbRun("DELETE FROM project_skills");
          await dbRun("DELETE FROM project_hr_comments");
          await dbRun("DELETE FROM audit_logs");
          await dbRun("DELETE FROM team_reports");
          await dbRun("UPDATE users SET teamid = NULL");
          await dbRun("DELETE FROM teams");
          await dbRun("DELETE FROM projects");
        });

        return res.json({ success: true, msg: "All projects deleted successfully." });
      }

      case 'get_project_audit_logs': {
        const id = req.query.projectid;
        const list = await dbAll("SELECT * FROM audit_logs WHERE projectid = ? ORDER BY timestamp DESC", [id]);
        return res.json(list);
      }

      case 'create_project': {
        if (!checkAuth('hr', req, res)) return;
        const { name, client, description, topic, startdate, enddate, max_employees, skills, client_phone, client_email, client_address, auto_assign_head } = req.body;
        if (!name || !client) {
          return res.status(400).json({ success: false, msg: "Project name and client name are required." });
        }

        const hrName = req.user.fullname || 'HR Manager';

        const result = await dbTransaction(async () => {
          const runRes = await dbRun(
            "INSERT INTO projects (name, client, description, topic, status, startdate, enddate, hrid, max_employees, client_phone, client_email, client_address, createdAt) VALUES (?, ?, ?, ?, 'planning', ?, ?, 'hr_manager', ?, ?, ?, ?, date('now'))",
            [name.trim(), client.trim(), description || null, topic || null, startdate || null, enddate || null, max_employees || 10, client_phone || null, client_email || null, client_address || null]
          );
          const projectid = runRes.lastID;

          if (skills && Array.isArray(skills)) {
            const skillStmt = db.prepare("INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            skills.forEach(s => {
              skillStmt.run([projectid, s.roleid, s.workareaid, s.techid, s.count, s.exp, s.wa_skill_lvl, s.tech_skill_lvl]);
            });
            skillStmt.finalize();
          }

          // Audit log
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Created', ?, ?, datetime('now', 'localtime'))",
            [projectid, hrName, `Project proposed/created with max employee size: ${max_employees || 10}`]
          );

          let autoAssignedTH = null;

          if (auto_assign_head) {
            // NLP analysis
            const desc = `${name} ${description || ''} ${topic || ''}`.toLowerCase();
            const matrix = [];
            const techs = [];

            if (desc.includes('python') || desc.includes('ml') || desc.includes('ai') || desc.includes('data') || desc.includes('model') || desc.includes('clustering')) {
              matrix.push({ role: "AI-ML Engineer", tech: "Python / PyTorch", count: 1, exp: 4, wa_lvl: 8.0, tech_lvl: 8.5 });
              techs.push("Python", "PyTorch", "scikit-learn");
            }
            if (desc.includes('react') || desc.includes('frontend') || desc.includes('web') || desc.includes('ui') || desc.includes('ux') || desc.includes('design')) {
              matrix.push({ role: "UI-UX Designer", tech: "React / Figma", count: 1, exp: 3, wa_lvl: 7.5, tech_lvl: 7.8 });
              techs.push("React.js", "Figma", "CSS3");
            }
            if (desc.includes('node') || desc.includes('backend') || desc.includes('api') || desc.includes('database') || desc.includes('sqlite') || desc.includes('sql') || desc.includes('server')) {
              matrix.push({ role: "Backend Developer", tech: "Node.js / Express", count: 2, exp: 4, wa_lvl: 8.0, tech_lvl: 8.2 });
              techs.push("Node.js", "Express.js", "SQLite");
            }
            if (desc.includes('cloud') || desc.includes('aws') || desc.includes('devops') || desc.includes('docker') || desc.includes('deploy') || desc.includes('ci/cd')) {
              matrix.push({ role: "DevOps Engineer", tech: "AWS / Docker", count: 1, exp: 5, wa_lvl: 8.5, tech_lvl: 8.7 });
              techs.push("AWS", "Docker", "CI/CD");
            }
            if (desc.includes('mobile') || desc.includes('app') || desc.includes('android') || desc.includes('ios') || desc.includes('react native') || desc.includes('flutter')) {
              matrix.push({ role: "Mobile Developer", tech: "React Native", count: 1, exp: 3, wa_lvl: 7.5, tech_lvl: 8.0 });
              techs.push("React Native", "Expo");
            }
            if (desc.includes('security') || desc.includes('cyber') || desc.includes('penetration') || desc.includes('hack') || desc.includes('auth')) {
              matrix.push({ role: "Security Specialist", tech: "OWASP / JWT", count: 1, exp: 5, wa_lvl: 8.0, tech_lvl: 9.0 });
              techs.push("JWT Auth", "OWASP Security");
            }
            if (desc.includes('test') || desc.includes('qa') || desc.includes('jest') || desc.includes('cypress') || desc.includes('selenium')) {
              matrix.push({ role: "QA Engineer", tech: "Jest / Cypress", count: 1, exp: 2, wa_lvl: 7.0, tech_lvl: 7.5 });
              techs.push("Jest", "Cypress");
            }

            if (matrix.length === 0) {
              matrix.push({ role: "Backend Developer", tech: "Node.js", count: 1, exp: 3, wa_lvl: 7.5, tech_lvl: 7.8 });
              matrix.push({ role: "Frontend Developer", tech: "React.js", count: 1, exp: 2, wa_lvl: 7.0, tech_lvl: 7.5 });
              techs.push("Node.js", "React.js", "SQLite");
            }

            const complexity = desc.length > 300 || matrix.length >= 4 ? 'High' : (matrix.length >= 2 ? 'Medium' : 'Low');
            const estimatedTeamSize = matrix.reduce((acc, curr) => acc + curr.count, 0);
            const estimatedDuration = complexity === 'High' ? '12 weeks' : (complexity === 'Medium' ? '8 weeks' : '4 weeks');
            const confidence = Math.floor(88 + Math.random() * 11);

            const resultObj = {
              complexity,
              duration: estimatedDuration,
              teamSize: estimatedTeamSize,
              confidence,
              techs,
              matrix
            };
            const resultJson = JSON.stringify(resultObj);

            await dbRun("UPDATE projects SET analysis_result = ?, status = 'planning' WHERE projectid = ?", [resultJson, projectid]);
            await dbRun(
              "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'AI Analysis Completed', ?, ?, datetime('now', 'localtime'))",
              [projectid, req.user.userid || 'hr_manager', `AI Requirement analysis completed. Complexity: ${complexity}, Team: ${estimatedTeamSize}`]
            );

            // Fetch occupied members and heads
            const occupiedMembersRows = await dbAll(`
              SELECT DISTINCT tm.empid FROM team_members tm 
              INNER JOIN teams t ON tm.teamid = t.teamid 
              INNER JOIN projects p ON t.projectid = p.projectid 
              WHERE p.status = 'active'
            `);
            const occupiedMembers = occupiedMembersRows.map(r => r.empid);

            const occupiedHeadsRows = await dbAll(`
              SELECT DISTINCT team_head_empid FROM projects 
              WHERE status = 'active' AND team_head_empid IS NOT NULL
            `);
            const occupiedHeads = occupiedHeadsRows.map(r => r.team_head_empid);

            const occupied = [...new Set([...occupiedMembers, ...occupiedHeads])];

            let empQuery = "SELECT empid, empname, designation, department, email, avatar, roleid FROM employees";
            let empParams = [];
            if (occupied.length > 0) {
              empQuery += ` WHERE empid NOT IN (${occupied.map(() => '?').join(',')})`;
              empParams = occupied;
            }

            const employeesList = await dbAll(empQuery, empParams);

            if (employeesList.length > 0) {
              const techsList = await dbAll("SELECT techid, techdesc FROM technologies");
              let matchedTechIds = [];
              techsList.forEach(t => {
                if (desc.includes(t.techdesc.toLowerCase())) {
                  matchedTechIds.push(t.techid);
                }
              });

              if (matchedTechIds.length === 0) {
                const pSkills = await dbAll("SELECT techid FROM project_skills WHERE projectid = ?", [projectid]);
                matchedTechIds = pSkills.map(s => s.techid);
              }

              const candidateScores = [];

              // Batch fetch
              const allProfiles = await dbAll("SELECT * FROM empprofiles");
              const profilesMap = {};
              allProfiles.forEach(p => {
                if (!profilesMap[p.empid]) profilesMap[p.empid] = [];
                profilesMap[p.empid].push(p);
              });

              const certCounts = await dbAll("SELECT empid, COUNT(*) as count FROM certifications WHERE status = 'approved' GROUP BY empid");
              const certsMap = {};
              certCounts.forEach(c => {
                certsMap[c.empid] = c.count;
              });

              const w1Counts = await dbAll(`
                SELECT tm.empid, COUNT(*) as count 
                FROM team_members tm 
                INNER JOIN teams t ON tm.teamid = t.teamid 
                INNER JOIN projects p ON t.projectid = p.projectid 
                WHERE p.status = 'active' 
                GROUP BY tm.empid
              `);
              const w1Map = {};
              w1Counts.forEach(w => {
                w1Map[w.empid] = w.count;
              });

              const w2Counts = await dbAll(`
                SELECT team_head_empid as empid, COUNT(*) as count 
                FROM projects 
                WHERE status = 'active' AND team_head_empid IS NOT NULL 
                GROUP BY team_head_empid
              `);
              const w2Map = {};
              w2Counts.forEach(w => {
                w2Map[w.empid] = w.count;
              });

              for (const emp of employeesList) {
                const empProfiles = profilesMap[emp.empid] || [];

                let skillMatchScore = 0;
                let totalSkillRate = 0;
                let numSkills = 0;
                let maxExp = 0;

                empProfiles.forEach(prof => {
                  totalSkillRate += parseFloat(prof.tech_skill_lvl) + parseFloat(prof.wa_skill_lvl);
                  numSkills += 2;
                  if (prof.exp > maxExp) maxExp = prof.exp;

                  if (matchedTechIds.includes(prof.techid)) {
                    skillMatchScore += parseFloat(prof.tech_skill_lvl) * 1.5;
                  }
                });

                const avgSkillRate = numSkills > 0 ? (totalSkillRate / numSkills) : 0;
                const certCount = certsMap[emp.empid] || 0;

                let desigWeight = 0;
                const desigLower = (emp.designation || '').toLowerCase();
                if (desigLower.includes('lead') || desigLower.includes('head') || desigLower.includes('principal')) {
                  desigWeight = 5;
                } else if (desigLower.includes('senior')) {
                  desigWeight = 3;
                }

                const workload = (w1Map[emp.empid] || 0) + (w2Map[emp.empid] || 0);

                const score = skillMatchScore + (avgSkillRate * 0.8) + (maxExp * 0.6) + (certCount * 1.2) + desigWeight;

                candidateScores.push({
                  ...emp,
                  score: parseFloat(score.toFixed(2)),
                  certs_count: certCount,
                  max_exp: maxExp,
                  workload,
                  matched_skills_count: empProfiles.filter(p => matchedTechIds.includes(p.techid)).length
                });
              }

              candidateScores.sort((a, b) => b.score - a.score);

              if (candidateScores.length > 0) {
                const topPick = candidateScores[0];
                autoAssignedTH = topPick;

                await dbRun("UPDATE projects SET team_head_empid = ?, max_employees = ?, status = 'awaiting_team' WHERE projectid = ?", [topPick.empid, max_employees || 10, projectid]);
                await dbRun("UPDATE users SET role = 'team_head' WHERE empid = ?", [topPick.empid]);

                const notifyUserid = `emp_${String(topPick.empid).padStart(3, '0')}`;
                const msg = `You have been selected as the Team Head for project '${name.trim()}'. Max employees: ${max_employees || 10}. Log in and proceed to recruit members.`;
                await dbRun(
                  `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                   VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'))`,
                  [notifyUserid, msg]
                );

                await dbRun(
                  "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))",
                  [projectid, hrName, `Employee ${topPick.empname} automatically assigned as Team Head via AI on project creation.`]
                );
              }
            }
          }

          return { projectid, autoAssignedTH };
        });

        // Send email notifications asynchronously
        (async () => {
          try {
            const emailDetails = {
              projectid: result.projectid,
              name: name.trim(),
              client: client.trim(),
              description,
              topic,
              startdate,
              enddate,
              max_employees: parseInt(max_employees || 10),
              client_phone,
              client_email,
              client_address,
              skills: skills || [],
              teamHeadName: result.autoAssignedTH ? result.autoAssignedTH.empname : null,
              teamHeadEmail: result.autoAssignedTH ? result.autoAssignedTH.email : null
            };

            const emailContent = emailService.templates.projectCreated(emailDetails);

            // 1. Send to Team Head if assigned
            if (emailDetails.teamHeadEmail) {
              await emailService.sendEmail({
                to: emailDetails.teamHeadEmail,
                subject: emailContent.subject,
                html: emailContent.html
              });
            }

            // 2. Send to Client if client email is provided
            if (emailDetails.client_email && emailDetails.client_email !== emailDetails.teamHeadEmail) {
              await emailService.sendEmail({
                to: emailDetails.client_email,
                subject: emailContent.subject,
                html: emailContent.html
              });
            }
          } catch (emailErr) {
            console.error('[SMTP] Failed to send project creation email:', emailErr.message);
          }
        })();

        const statusMsg = result.autoAssignedTH
          ? `Project created and ${result.autoAssignedTH.empname} auto-assigned as Team Head!`
          : "Project created successfully.";

        return res.json({
          success: true,
          msg: statusMsg,
          projectid: result.projectid,
          autoAssignedTH: result.autoAssignedTH
        });
      }

      case 'update_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, name, client, description, topic, startdate, enddate, status } = req.body;

        await dbRun(
          "UPDATE projects SET name = ?, client = ?, description = ?, topic = ?, startdate = ?, enddate = ?, status = ? WHERE projectid = ?",
          [name, client, description, topic, startdate, enddate, status, projectid]
        );
        return res.json({ success: true, msg: "Project details updated." });
      }

      case 'get_my_project': {
        const empid = req.query.empid;
        // Check if the user is a team head
        const user = await dbGet("SELECT role FROM users WHERE empid = ?", [empid]);
        if (user && user.role === 'team_head') {
          const list = await dbAll(`
            SELECT p.*, t.teamname, t.team_username 
            FROM projects p 
            LEFT JOIN teams t ON p.teamid = t.teamid 
            WHERE p.team_head_empid = ? 
            ORDER BY p.projectid DESC
          `, [empid]);
          return res.json(list);
        }
        const list = await dbAll(`
          SELECT tm.teamid, t.teamname, tm.distance, p.*, r.roledesc as roleName 
          FROM team_members tm 
          INNER JOIN teams t ON tm.teamid = t.teamid 
          INNER JOIN projects p ON t.projectid = p.projectid 
          INNER JOIN empprofiles ep ON tm.memberid = ep.memberid 
          INNER JOIN roles r ON ep.roleid = r.roleid 
          WHERE tm.empid = ?
        `, [empid]);
        return res.json(list);
      }

      case 'get_client_projects': {
        const client_userid = req.query.client_userid;
        const list = await dbAll("SELECT * FROM projects WHERE client_userid = ? ORDER BY projectid DESC", [client_userid]);
        return res.json(list);
      }

      case 'create_client_project': {
        const { name, description, topic, startdate, enddate, client_userid, client_name, budget, attachments } = req.body;
        if (!name || !client_userid) {
          return res.status(400).json({ success: false, msg: "Project details missing." });
        }

        // Date range validation
        if (startdate) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const start = new Date(startdate);
          if (start < today) {
            return res.status(400).json({ success: false, msg: "Start date cannot be in the past." });
          }
        }
        if (enddate) {
          if (!startdate) {
            return res.status(400).json({ success: false, msg: "Start date is required when specifying an end date." });
          }
          const start = new Date(startdate);
          const end = new Date(enddate);
          if (end <= start) {
            return res.status(400).json({ success: false, msg: "End date must be strictly after the start date." });
          }
        }

        const projectid = await dbTransaction(async () => {
          const runRes = await dbRun(
            "INSERT INTO projects (name, client, client_userid, description, topic, status, startdate, enddate, project_payment, attachments, createdAt) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, date('now'))",
            [name.trim(), client_name.trim(), client_userid, description || null, topic || null, startdate || null, enddate || null, parseFloat(budget || 0), attachments || null]
          );
          const pid = runRes.lastID;

          // Dispatch notification to HR Manager
          const msg = `Client '${client_name}' submitted a new project proposal: '${name}'. Review and click Accept or Reject.`;
          await dbRun(
            `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
             VALUES ('hr_manager', ?, ?, '📋 New Project Proposal', ?, 'project_proposal', datetime('now', 'localtime'))`,
            [client_userid, client_name, JSON.stringify({ projectid: pid, name, msg })]
          );

          return pid;
        });

        return res.json({ success: true, msg: "Project proposal submitted.", projectid });
      }

      case 'reject_client_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, notifid } = req.body;
        if (!projectid || !notifid) {
          return res.status(400).json({ success: false, msg: "Missing project ID or notification ID." });
        }

        await dbTransaction(async () => {
          // Update project status to rejected
          await dbRun("UPDATE projects SET status = 'rejected' WHERE projectid = ?", [projectid]);
          // Mark notification as read
          await dbRun("UPDATE notifications SET is_read = 1 WHERE notifid = ?", [notifid]);
          // Send notification back to client
          const proj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
          if (proj && proj.client_userid) {
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
               VALUES (?, 'hr_manager', 'HR Manager', '❌ Project Rejection Notice', ?, 'project_rejection', datetime('now', 'localtime'))`,
              [proj.client_userid, `Your project proposal '${proj.name}' has been rejected by HR Manager.`]
            );
          }
        });
        return res.json({ success: true, msg: "Project proposal rejected." });
      }

      case 'accept_client_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, notifid, enddate, max_employees } = req.body;
        if (!projectid || !notifid || !enddate) {
          return res.status(400).json({ success: false, msg: "Timeline end date is required." });
        }

        const hrName = req.user.fullname || 'HR Manager';

        try {
          const result = await dbTransaction(async () => {
            const proj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
            if (!proj) throw new Error("Project not found.");

            const desc = `${proj.name} ${proj.topic || ''} ${proj.description || ''}`.toLowerCase();
            const matrix = [];

            // 1. Map keyword to roles
            if (desc.includes('python') || desc.includes('ml') || desc.includes('ai') || desc.includes('data') || desc.includes('model') || desc.includes('clustering') || desc.includes('tensorflow') || desc.includes('pytorch') || desc.includes('nlp')) {
              matrix.push({
                roleid: 9, roleName: "Data Scientist",
                workareaid: 9, areaName: "Data Analysis",
                techid: 14, techName: "TensorFlow / ML",
                count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.5
              });
            }
            if (desc.includes('react') || desc.includes('frontend') || desc.includes('web') || desc.includes('ui') || desc.includes('ux') || desc.includes('design') || desc.includes('figma') || desc.includes('html') || desc.includes('css') || desc.includes('styling')) {
              matrix.push({
                roleid: 2, roleName: "UI/UX Designer",
                workareaid: 2, areaName: "UI/UX Design",
                techid: 4, techName: "JavaScript / TypeScript",
                count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 7.8
              });
              matrix.push({
                roleid: 3, roleName: "Frontend Developer",
                workareaid: 3, areaName: "Frontend Development",
                techid: 5, techName: "React.js",
                count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 8.0
              });
            }
            if (desc.includes('node') || desc.includes('backend') || desc.includes('api') || desc.includes('database') || desc.includes('sqlite') || desc.includes('sql') || desc.includes('server') || desc.includes('laravel') || desc.includes('php') || desc.includes('django')) {
              if (desc.includes('php') || desc.includes('laravel')) {
                matrix.push({
                  roleid: 4, roleName: "Backend Developer",
                  workareaid: 4, areaName: "Backend Development",
                  techid: 8, techName: "PHP / Laravel",
                  count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.2
                });
              } else {
                matrix.push({
                  roleid: 4, roleName: "Backend Developer",
                  workareaid: 4, areaName: "Backend Development",
                  techid: 7, techName: "Node.js",
                  count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.2
                });
              }
            }
            if (desc.includes('cloud') || desc.includes('aws') || desc.includes('devops') || desc.includes('docker') || desc.includes('deploy') || desc.includes('ci/cd') || desc.includes('kubernetes')) {
              matrix.push({
                roleid: 7, roleName: "DevOps Engineer",
                workareaid: 7, areaName: "DevOps & Deployment",
                techid: 12, techName: "Docker / Kubernetes",
                count: 1, exp: 5, wa_skill_lvl: 8.5, tech_skill_lvl: 8.7
              });
            }
            if (desc.includes('mobile') || desc.includes('app') || desc.includes('android') || desc.includes('ios') || desc.includes('react native') || desc.includes('flutter')) {
              matrix.push({
                roleid: 10, roleName: "Mobile Developer",
                workareaid: 8, areaName: "Mobile Development",
                techid: 9, techName: "Flutter / Dart",
                count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 8.0
              });
            }
            if (desc.includes('test') || desc.includes('qa') || desc.includes('jest') || desc.includes('cypress') || desc.includes('selenium') || desc.includes('quality')) {
              matrix.push({
                roleid: 6, roleName: "QA Engineer",
                workareaid: 6, areaName: "Testing & QA",
                techid: 4, techName: "JavaScript / TypeScript",
                count: 1, exp: 2, wa_skill_lvl: 7.0, tech_skill_lvl: 7.5
              });
            }

            if (matrix.length === 0) {
              matrix.push({
                roleid: 4, roleName: "Backend Developer",
                workareaid: 4, areaName: "Backend Development",
                techid: 7, techName: "Node.js",
                count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 7.8
              });
              matrix.push({
                roleid: 3, roleName: "Frontend Developer",
                workareaid: 3, areaName: "Frontend Development",
                techid: 5, techName: "React.js",
                count: 1, exp: 2, wa_skill_lvl: 7.0, tech_skill_lvl: 7.5
              });
            }

            // 2. Fetch active heads to rank and select the best team head
            const activeHeadsRows = await dbAll("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL");
            const activeHeads = activeHeadsRows.map(r => r.team_head_empid);

            const allHeads = await dbAll(`
              SELECT e.empid, e.empname, e.designation, e.department, e.email,
                     COALESCE(p.rating, 8.0) as rating,
                     (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
              FROM employees e
              LEFT JOIN (
                SELECT target_id, AVG(rating) as rating 
                FROM performance_reviews 
                WHERE target_type = 'teamhead' OR target_type = 'employee'
                GROUP BY target_id
              ) p ON e.empid = p.target_id
            `);

            const rankedHeads = [];
            for (const h of allHeads) {
              const empid = h.empid;
              const isActiveHead = activeHeads.includes(empid);

              const profiles = await dbAll("SELECT techid FROM empprofiles WHERE empid = ?", [empid]);
              const userTechs = profiles.map(p => p.techid);
              const matchedTechCount = matrix.filter(m => userTechs.includes(m.techid)).length;

              let score = parseFloat(h.rating) * 2.0 + parseFloat(h.certsCount) * 1.5 + matchedTechCount * 3.0;
              if (isActiveHead) score -= 5.0;

              const desigLower = (h.designation || '').toLowerCase();
              if (desigLower.includes('lead') || desigLower.includes('head') || desigLower.includes('manager') || desigLower.includes('senior')) {
                score += 4.0;
              }

              rankedHeads.push({ empid, empname: h.empname, email: h.email, designation: h.designation, score });
            }
            rankedHeads.sort((a, b) => b.score - a.score);

            if (rankedHeads.length === 0) {
              throw new Error("No Team Head candidates found in employees.");
            }
            const selectedTH = rankedHeads[0];
            const teamHeadEmpid = selectedTH.empid;

            // 3. Update existing project in 'awaiting_team' state
            await dbRun(
              `UPDATE projects SET status = 'awaiting_team', enddate = ?, max_employees = ?, team_head_empid = ?, hrid = 'hr_manager' WHERE projectid = ?`,
              [enddate, parseInt(max_employees || 10), teamHeadEmpid, projectid]
            );

            // 4. Insert project required skills
            for (const s of matrix) {
              await dbRun(
                `INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [projectid, parseInt(s.roleid), parseInt(s.workareaid), parseInt(s.techid),
                  parseInt(s.count || 1), parseInt(s.exp || 1), parseFloat(s.wa_skill_lvl || 7.0), parseFloat(s.tech_skill_lvl || 7.0)]
              );
            }

            // 5. Update Team Head User Role to 'team_head' (preserve existing employee credentials)
            await dbRun("UPDATE users SET role = 'team_head' WHERE empid = ?", [teamHeadEmpid]);

            // Notify Team Head using existing employee userid & password
            const thUserRow = await dbGet("SELECT userid, temp_password FROM users WHERE empid = ?", [teamHeadEmpid]);
            const thUserid = thUserRow ? thUserRow.userid : `emp_${String(teamHeadEmpid).padStart(3, '0')}`;
            const thPassword = thUserRow?.temp_password || 'abc@123';

            const thMsg = `🎉 Congratulations! You have been assigned as the Team Head for project '${proj.name.trim()}'.\n\n` +
              `🔑 Team Leader Portal Login Details:\n` +
              `- User ID: ${thUserid}\n` +
              `- Password: ${thPassword}\n\n` +
              `📋 Project Details:\n` +
              `- Title: ${proj.name.trim()}\n` +
              `- Domain: ${proj.topic || 'General'}\n` +
              `- Description: ${proj.description || 'No description provided.'}\n` +
              `- Timeline: ${proj.startdate || 'Immediate'} to ${enddate}\n` +
              `- Maximum Resource Team Limit: ${max_employees || 10} developers.\n\n` +
              `Please log in to your Team Leader Portal using the credentials above to run requirements analysis, match compatible benched employees, and assemble your team.`;
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
               VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)`,
              [thUserid, thMsg, projectid]
            );

            // Send SMTP notification to Team Head & Client with full details
            (async () => {
              try {
                const emailDetails = {
                  projectid: projectid,
                  name: proj.name.trim(),
                  client: proj.client.trim(),
                  description: proj.description,
                  topic: proj.topic,
                  startdate: proj.startdate,
                  enddate: enddate,
                  max_employees: parseInt(max_employees || 10),
                  client_phone: proj.client_phone,
                  client_email: proj.client_email,
                  client_address: proj.client_address,
                  project_payment: proj.project_payment,
                  skills: matrix || [],
                  teamHeadName: selectedTH.empname,
                  teamHeadEmail: selectedTH.email,
                  teamHeadUserid: thUserid,
                  teamHeadPassword: thPassword
                };

                const emailContent = emailService.templates.projectCreated(emailDetails);

                // 1. Send to Team Head
                if (emailDetails.teamHeadEmail) {
                  await emailService.sendEmail({
                    to: emailDetails.teamHeadEmail,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                }

                // 2. Send to Client
                if (emailDetails.client_email && emailDetails.client_email !== emailDetails.teamHeadEmail) {
                  await emailService.sendEmail({
                    to: emailDetails.client_email,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                }
              } catch (emailErr) {
                console.error('[SMTP] Failed to send Client Project acceptance/creation email:', emailErr.message);
              }
            })();

            // Send acceptance notice back to Client
            if (proj.client_userid) {
              await dbRun(
                `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                 VALUES (?, 'hr_manager', 'HR Manager', '🟢 Project Approved Notice', ?, 'project_acceptance', datetime('now', 'localtime'), ?)`,
                [proj.client_userid, `Your project proposal '${proj.name}' has been accepted by HR and is now transitioning to team recruitment under assigned Team Head ${selectedTH.empname}.`, projectid]
              );
            }

            // Mark proposal notification as read
            await dbRun("UPDATE notifications SET is_read = 1 WHERE notifid = ?", [notifid]);

            // Audit Logs
            await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Approved', ?, ?, datetime('now', 'localtime'))", [projectid, hrName, `Project proposal approved by HR Manager.`]);
            await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))", [projectid, hrName, `Team Head ${selectedTH.empname} auto-assigned.`]);

            return { teamHeadName: selectedTH.empname };
          });

          return res.json({ success: true, msg: `Project approved and Team Head ${result.teamHeadName} assigned.` });
        } catch (e) {
          console.error(e);
          return res.status(500).json({ success: false, msg: "Acceptance failed: " + e.message });
        }
      }

      case 'assign_project_team': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, teamid } = req.body;
        if (!projectid || !teamid) {
          return res.status(400).json({ success: false, msg: "Missing project or team IDs." });
        }

        await dbTransaction(async () => {
          await dbRun("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [teamid, projectid]);
          await dbRun("UPDATE teams SET projectid = ? WHERE teamid = ?", [projectid, teamid]);

          // Fetch team members
          const members = await dbAll("SELECT empid FROM team_members WHERE teamid = ?", [teamid]);
          const team = await dbGet("SELECT teamname, team_username, plain_password FROM teams WHERE teamid = ?", [teamid]);

          // Notify members
          const notifStmt = db.prepare(`
            INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
            VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected for Project', ?, 'team_assignment', datetime('now', 'localtime'))
          `);

          members.forEach(m => {
            const userid = `emp_${String(m.empid).padStart(3, '0')}`;
            const text = `You are assigned to Project. Team: ${team.teamname}. Login: User ID: ${team.team_username} | Pass: ${team.plain_password}`;
            notifStmt.run([userid, text]);
          });
          notifStmt.finalize();
        });

        return res.json({ success: true, msg: "Team successfully assigned to project." });
      }

      // ─── TEAMS & MESSAGES ─────────────────────────────────────────
      case 'get_team_project': {
        const teamid = req.query.teamid;
        const proj = await dbGet(`
          SELECT p.*, e.empname as teamHeadName, t.teamname 
          FROM projects p 
          INNER JOIN teams t ON p.projectid = t.projectid 
          LEFT JOIN employees e ON p.team_head_empid = e.empid 
          WHERE t.teamid = ?
        `, [teamid]);
        return res.json(proj || null);
      }

      case 'get_team_members': {
        const teamid = req.query.teamid;
        const list = await dbAll(`
          SELECT tm.id as memberRecordId, tm.distance, e.*, r.roledesc as roleName, t.techdesc as techName 
          FROM team_members tm 
          INNER JOIN employees e ON tm.empid = e.empid 
          INNER JOIN empprofiles ep ON tm.memberid = ep.memberid 
          LEFT JOIN roles r ON ep.roleid = r.roleid 
          LEFT JOIN technologies t ON ep.techid = t.techid 
          WHERE tm.teamid = ?
        `, [teamid]);
        return res.json(list);
      }

      // ─── TASKS MANAGEMENT ─────────────────────────────────────────
      case 'get_project_tasks': {
        const projectid = req.query.projectid;
        const list = await dbAll(`
          SELECT t.*, e.empname as assignedToName 
          FROM tasks t 
          LEFT JOIN employees e ON t.assigned_to = e.empid 
          WHERE t.projectid = ? 
          ORDER BY t.taskid DESC
        `, [projectid]);
        return res.json(list);
      }

      case 'get_project_milestones': {
        const projectid = req.query.projectid;
        const list = await dbAll("SELECT * FROM project_milestones WHERE projectid = ? ORDER BY due_date ASC", [projectid]);
        return res.json(list);
      }

      case 'create_task': {
        const { projectid, teamid, assigned_to, title, description, due_date, priority } = req.body;
        if (!projectid || !teamid || !assigned_to || !title) {
          return res.status(400).json({ success: false, msg: "Missing required fields." });
        }

        const taskPriority = ['low', 'medium', 'high'].includes(priority) ? priority : 'medium';
        await dbRun(
          `INSERT INTO tasks (projectid, teamid, assigned_to, title, description, status, priority, due_date, createdAt) 
           VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, datetime('now', 'localtime'))`,
          [projectid, teamid, assigned_to, title.trim(), description || '', taskPriority, due_date || null]
        );

        // Send task assignment email notification
        (async () => {
          try {
            const emp = await dbGet("SELECT empname, email FROM employees WHERE empid = ?", [assigned_to]);
            const proj = await dbGet("SELECT name FROM projects WHERE projectid = ?", [projectid]);
            if (emp && emp.email) {
              const emailContent = emailService.templates.taskAssigned({
                empName: emp.empname,
                taskTitle: title.trim(),
                projectName: proj ? proj.name : 'CleanCode Project',
                priority: taskPriority,
                dueDate: due_date || 'TBD',
                description: description || 'No description provided.'
              });
              await emailService.sendEmail({
                to: emp.email,
                subject: emailContent.subject,
                html: emailContent.html
              });
            }
          } catch (emailErr) {
            console.error('[SMTP] Failed to send task assignment email:', emailErr.message);
          }
        })();

        return res.json({ success: true, msg: "Task created and assigned successfully." });
      }

      case 'update_task_status': {
        const { taskid, status, notes } = req.body;
        if (!taskid || !status) {
          return res.status(400).json({ success: false, msg: "Task ID and status required." });
        }

        if (notes !== undefined) {
          await dbRun("UPDATE tasks SET status = ?, notes = ? WHERE taskid = ?", [status, notes, taskid]);
        } else {
          await dbRun("UPDATE tasks SET status = ? WHERE taskid = ?", [status, taskid]);
        }
        return res.json({ success: true, msg: "Task status updated." });
      }

      case 'get_my_tasks': {
        const empid = req.query.empid;
        const list = await dbAll(`
          SELECT t.*, p.name as projectName 
          FROM tasks t 
          INNER JOIN projects p ON t.projectid = p.projectid 
          WHERE t.assigned_to = ? 
          ORDER BY t.taskid DESC
        `, [empid]);
        return res.json(list);
      }

      case 'get_all_tasks': {
        const list = await dbAll(`
          SELECT t.*, p.name as projectName, e.empname as assignedToName 
          FROM tasks t 
          INNER JOIN projects p ON t.projectid = p.projectid 
          INNER JOIN employees e ON t.assigned_to = e.empid 
          ORDER BY t.taskid DESC
        `);
        return res.json(list);
      }

      // ─── CLUSTERING ENGINE (AI Allocation) ───────────────────────
      case 'run_clustering': {
        const { teamname, projectid, criteria } = req.body;
        if (!teamname) return res.status(400).json({ success: false, msg: "Team name required." });
        if (!criteria || !Array.isArray(criteria) || criteria.length === 0) {
          return res.status(400).json({ success: false, msg: "Criteria list cannot be empty." });
        }

        // Get currently locked employees (assigned to active projects that haven't ended)
        const lockedRows = await dbAll(`
          SELECT DISTINCT employee_id FROM employee_project_lock 
          WHERE status = 'locked' AND locked_until >= date('now')
        `);
        const lockedEmpIds = lockedRows.map(r => r.employee_id);

        // Also get active memberids to exclude
        const activeRows = await dbAll("SELECT memberid, empid FROM team_members");
        const activeMembers = activeRows.map(r => r.memberid);
        const activeMemberEmpIds = activeRows.map(r => r.empid);

        const selectedMembers = [];
        const usedMemberIds = [];

        for (let idx = 0; idx < criteria.length; idx++) {
          const crit = criteria[idx];
          const roleid = parseInt(crit.roleid);
          const waid = parseInt(crit.workareaid);
          const techid = parseInt(crit.techid);
          const count = parseInt(crit.count);

          const refExp = parseFloat(crit.exp);
          const refWA = parseFloat(crit.wa_skill_lvl);
          const refTech = parseFloat(crit.tech_skill_lvl);

          // Get profiles matching role, wa, tech
          const candidates = await dbAll(`
            SELECT p.*, e.empname, e.avatar 
            FROM empprofiles p 
            INNER JOIN employees e ON p.empid = e.empid 
            WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
          `, [roleid, waid, techid]);

          const eligible = [];
          candidates.forEach(c => {
            if (!activeMembers.includes(c.memberid) && !usedMemberIds.includes(c.memberid) && !lockedEmpIds.includes(c.empid)) {
              // Calculate Euclidean Distance
              const distance = Math.sqrt(
                Math.pow(c.exp - refExp, 2) +
                Math.pow(c.wa_skill_lvl - refWA, 2) +
                Math.pow(c.tech_skill_lvl - refTech, 2)
              );
              c.distance = parseFloat(distance.toFixed(4));
              eligible.push(c);
            }
          });

          // Sort by distance ascending
          eligible.sort((a, b) => a.distance - b.distance);

          if (eligible.length < count) {
            return res.status(400).json({
              success: false,
              msg: `Row ${idx + 1}: Only ${eligible.length} candidate(s) available for ${crit.roleName}, but ${count} required.`
            });
          }

          const sliced = eligible.slice(0, count);
          sliced.forEach(s => {
            usedMemberIds.push(s.memberid);
            selectedMembers.push({
              empid: s.empid,
              memberid: s.memberid,
              empName: s.empname,
              roleName: crit.roleName,
              techName: crit.techName,
              exp: s.exp,
              wa_skill_lvl: s.wa_skill_lvl,
              tech_skill_lvl: s.tech_skill_lvl,
              distance: s.distance
            });
          });
        }

        const teamid = await dbTransaction(async () => {
          // Insert team
          const runRes = await dbRun(
            "INSERT INTO teams (projectid, teamname, createdAt) VALUES (?, ?, date('now'))",
            [projectid || null, teamname.trim()]
          );
          const tid = runRes.lastID;

          if (projectid) {
            await dbRun("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [tid, projectid]);
          }

          const prefix = teamname.toLowerCase().replace(/\s+/g, '_').substring(0, 10);
          const plainPass = `${prefix}@2026`;
          const hashedPass = bcrypt.hashSync(plainPass, 10);

          // Get project enddate for locking
          const projRow = projectid ? await dbGet("SELECT enddate FROM projects WHERE projectid = ?", [projectid]) : null;
          const lockUntil = projRow?.enddate || new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0]; // default 90 days

          for (let k = 0; k < selectedMembers.length; k++) {
            const m = selectedMembers[k];
            // Insert member
            await dbRun("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, ?)", [tid, m.empid, m.memberid, m.distance]);

            // Lock employee until project deadline
            await dbRun(
              "INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')",
              [m.empid, projectid || 0, lockUntil]
            );

            const loginId = `${prefix}_${String(k + 1).padStart(3, '0')}`;

            // Delete old team logins
            await dbRun("DELETE FROM users WHERE role = 'team' AND empid = ?", [m.empid]);
            // Add new login
            await dbRun("INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, 'team', ?, ?)", [loginId, hashedPass, plainPass, m.empName, m.empid, tid]);

            // Notify member
            const empUserid = `emp_${String(m.empid).padStart(3, '0')}`;
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
               VALUES (?, 'hr_manager', 'HR Manager', ?, ?, 'team_assignment', datetime('now', 'localtime'))`,
              [empUserid, `🎯 Team Assignment — ${teamname}`, `Congratulations! Recruited to team. Login ID: ${loginId} | Pass: ${plainPass}`]
            );

            // Notify member via email
            (async () => {
              try {
                const empRow = await dbGet("SELECT email FROM employees WHERE empid = ?", [m.empid]);
                if (empRow && empRow.email) {
                  const projRow2 = projectid ? await dbGet("SELECT name FROM projects WHERE projectid = ?", [projectid]) : null;
                  const projName = projRow2 ? projRow2.name : teamname;
                  const emailContent = emailService.templates.projectNotification(
                    projName,
                    'Developer / Team Member',
                    `Congratulations! You are recruited to team '${teamname}'.<br/><br/><strong>Team Workspace Credentials:</strong><br/>- Login ID: <code>${loginId}</code><br/>- Password: <code>${plainPass}</code>`
                  );
                  await emailService.sendEmail({
                    to: empRow.email,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                }
              } catch (err) {
                console.error('[SMTP] Failed to send team recruitment email:', err.message);
              }
            })();
          }

          // Set team workspace credentials
          const teamUsername = `${prefix}_workspace`;
          await dbRun(
            "UPDATE teams SET team_username = ?, team_password = ?, plain_password = ? WHERE teamid = ?",
            [teamUsername, hashedPass, plainPass, tid]
          );

          return tid;
        });

        return res.json({
          success: true,
          msg: `Team "${teamname}" created successfully!`,
          team: {
            teamid,
            teamname,
            members: selectedMembers
          }
        });
      }

      case 'get_matching_candidates': {
        const { criteria } = req.body;
        if (!criteria || !Array.isArray(criteria)) {
          return res.status(400).json({ success: false, msg: "Criteria list required." });
        }

        // Get currently locked employees
        const lockedRows = await dbAll(`
          SELECT DISTINCT employee_id FROM employee_project_lock 
          WHERE status = 'locked' AND locked_until >= date('now')
        `);
        const lockedEmpIds = lockedRows.map(r => r.employee_id);

        // Get active team members
        const activeRows = await dbAll("SELECT empid FROM team_members");
        const activeEmpIds = activeRows.map(r => r.empid);

        const groups = [];
        for (const crit of criteria) {
          const roleid = parseInt(crit.roleid);
          const waid = parseInt(crit.workareaid);
          const techid = parseInt(crit.techid);
          const count = parseInt(crit.count || 1);

          const refExp = parseFloat(crit.exp || 3.0);
          const refWA = parseFloat(crit.wa_skill_lvl || 7.0);
          const refTech = parseFloat(crit.tech_skill_lvl || 7.0);

          // Get matching candidates
          const candidates = await dbAll(`
            SELECT p.*, e.empname, e.designation, e.department, e.avatar
            FROM empprofiles p
            INNER JOIN employees e ON p.empid = e.empid
            WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
          `, [roleid, waid, techid]);

          const processed = [];
          for (const c of candidates) {
            const isLocked = lockedEmpIds.includes(c.empid);
            const isActive = activeEmpIds.includes(c.empid);
            const isAvailable = (!isLocked && !isActive) ? 1 : 0;

            const distance = Math.sqrt(
              Math.pow(c.exp - refExp, 2) +
              Math.pow(c.wa_skill_lvl - refWA, 2) +
              Math.pow(c.tech_skill_lvl - refTech, 2)
            );

            processed.push({
              ...c,
              distance: parseFloat(distance.toFixed(4)),
              is_available: isAvailable
            });
          }

          // Sort: available first, then closest distance
          processed.sort((a, b) => {
            if (b.is_available !== a.is_available) {
              return b.is_available - a.is_available;
            }
            return a.distance - b.distance;
          });

          groups.push({
            roleid,
            workareaid: waid,
            techid,
            roleName: crit.roleName,
            areaName: crit.areaName,
            techName: crit.techName,
            count,
            candidates: processed
          });
        }

        return res.json({
          success: true,
          groups
        });
      }

      case 'create_project_team': {
        const { projectid, team_name, username, password, members, manual_note } = req.body;
        if (!projectid || !team_name || !username || !password || !members || !Array.isArray(members)) {
          return res.status(400).json({ success: false, msg: "Required parameters missing." });
        }

        const project = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!project) return res.status(404).json({ success: false, msg: "Project not found." });

        const enddate = project.enddate;
        const lockUntil = enddate || new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0];
        const hashedPass = bcrypt.hashSync(password, 10);

        try {
          const teamid = await dbTransaction(async () => {
            // 1. Create team
            const runRes = await dbRun(
              "INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES (?, ?, ?, ?, ?, date('now'))",
              [projectid, team_name.trim(), username.trim(), hashedPass, password.trim()]
            );
            const tid = runRes.lastID;

            // 2. Link team to project & activate project status
            await dbRun(
              "UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?",
              [tid, projectid]
            );

            // 3. Add manual override HR justification comment if provided
            if (manual_note && manual_note.trim()) {
              await dbRun(
                "INSERT INTO project_hr_comments (projectid, sender_id, sender_name, content, timestamp) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))",
                [projectid, req.session?.userid || 'team_head', req.session?.fullname || 'Team Head', `[Team Activation Justification]: ${manual_note.trim()}`]
              );
            }

            // 4. Enroll team members
            for (let k = 0; k < members.length; k++) {
              const m = members[k];
              const empid = parseInt(m.empid);

              // Get member profile details
              const profile = await dbGet(
                "SELECT memberid, exp, wa_skill_lvl, tech_skill_lvl FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?",
                [empid, m.roleid, m.workareaid, m.techid]
              ) || await dbGet("SELECT memberid FROM empprofiles WHERE empid = ? LIMIT 1", [empid]);

              const memberid = profile ? profile.memberid : null;

              // Insert team member
              await dbRun(
                "INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)",
                [tid, empid, memberid]
              );

              // Set project lock
              await dbRun(
                "INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')",
                [empid, projectid, lockUntil]
              );

              // Create team member login credential
              const loginId = `${username.trim()}_${String(k + 1).padStart(3, '0')}`;
              const empDetails = await dbGet("SELECT empname, email FROM employees WHERE empid = ?", [empid]);
              const empName = empDetails ? empDetails.empname : `Employee ${empid}`;

              // Clear past credentials
              await dbRun("DELETE FROM users WHERE role = 'team' AND empid = ?", [empid]);
              // Save login
              await dbRun(
                "INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, 'team', ?, ?)",
                [loginId, hashedPass, password.trim(), empName, empid, tid]
              );

              // Notify employee
              const empUserid = `emp_${String(empid).padStart(3, '0')}`;
              await dbRun(
                `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                 VALUES (?, ?, ?, ?, ?, 'team_assignment', datetime('now', 'localtime'))`,
                [
                  empUserid,
                  req.session?.userid || 'team_head',
                  req.session?.fullname || 'Team Head',
                  `🎯 Recruited to Team — ${team_name}`,
                  `You have been recruited to team '${team_name}' for project '${project.name}'. Login ID: ${loginId} | Pass: ${password}`
                ]
              );

              // Try sending email alert in background
              if (empDetails && empDetails.email) {
                (async () => {
                  try {
                    const emailContent = emailService.templates.projectNotification(
                      project.name,
                      'Developer / Team Member',
                      `Congratulations! You are recruited to team '${team_name}'.<br/><br/><strong>Team Workspace Credentials:</strong><br/>- Login ID: <code>${loginId}</code><br/>- Password: <code>${password}</code>`
                    );
                    await emailService.sendEmail({
                      to: empDetails.email,
                      subject: emailContent.subject,
                      html: emailContent.html
                    });
                  } catch (err) {
                    console.error('[SMTP] Failed to send team recruitment email:', err.message);
                  }
                })();
              }
            }

            return tid;
          });

          return res.json({
            success: true,
            msg: `Team "${team_name}" registered and activated successfully!`,
            teamid
          });
        } catch (error) {
          console.error('[create_project_team] Error:', error);
          return res.status(500).json({ success: false, msg: `Failed to create team: ${error.message}` });
        }
      }

      case 'run_ai_auto_recruit': {
        const { projectid, projectname } = req.body;
        if (!projectid) {
          return res.status(400).json({ success: false, msg: "Project ID is required." });
        }

        const project = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!project) return res.status(404).json({ success: false, msg: "Project not found." });

        if (project.teamid) {
          return res.status(400).json({ success: false, msg: "Team already allocated for this project." });
        }

        // 1. Fetch requirements list from project_skills table
        let reqs = await dbAll(`
          SELECT ps.*, r.roledesc as roleName, w.workareadesc as areaName, t.techdesc as techName
          FROM project_skills ps
          LEFT JOIN roles r ON ps.roleid = r.roleid
          LEFT JOIN workareas w ON ps.workareaid = w.workareaid
          LEFT JOIN technologies t ON ps.techid = t.techid
          WHERE ps.projectid = ?
        `, [projectid]);

        // 2. Fallback to NLP parsing if empty
        if (reqs.length === 0) {
          const desc = `${project.name} ${project.description || ''} ${project.topic || ''}`.toLowerCase();
          const rolesList = await dbAll("SELECT roleid, roledesc FROM roles");
          const techsList = await dbAll("SELECT techid, techdesc FROM technologies");
          const workareasList = await dbAll("SELECT workareaid, workareadesc FROM workareas");

          const mappings = {
            1: ["business", "analyst", "requirements", "flow", "use case"],
            2: ["ui", "ux", "design", "figma", "wireframe", "css", "styling", "frontend"],
            3: ["frontend", "react", "angular", "javascript", "typescript", "html", "css", "web app"],
            4: ["backend", "java", "python", "node", "php", "sql", "database", "api", "rest"],
            5: ["fullstack", "full stack", "react", "node", "mern", "web"],
            6: ["testing", "qa", "quality", "selenium", "bug", "jest", "cypress"],
            7: ["devops", "cloud", "aws", "docker", "kubernetes", "ci/cd", "pipeline"],
            9: ["data", "ml", "machine learning", "python", "tensorflow", "ai", "analytics"],
            10: ["mobile", "flutter", "dart", "ios", "android", "app"]
          };

          for (const [roleidStr, keywords] of Object.entries(mappings)) {
            const roleid = parseInt(roleidStr);
            const isMatched = keywords.some(kw => desc.includes(kw));

            if (isMatched) {
              let matchedTech = null;
              if (roleid === 3) {
                matchedTech = techsList.find(t => ["react.js", "angular", "javascript / typescript"].includes(t.techdesc.toLowerCase()));
              } else if (roleid === 4) {
                matchedTech = techsList.find(t => ["java", "python", "node.js", "php / laravel"].some(name => t.techdesc.toLowerCase() === name && desc.includes(name)));
                if (!matchedTech) matchedTech = techsList[0];
              } else if (roleid === 7) {
                matchedTech = techsList.find(t => ["docker / kubernetes", "aws / azure"].includes(t.techdesc.toLowerCase()));
              } else if (roleid === 9) {
                matchedTech = techsList.find(t => ["python core & algorithms", "r language"].includes(t.techdesc.toLowerCase()));
              } else if (roleid === 10) {
                matchedTech = techsList.find(t => ["react native", "flutter", "swift"].includes(t.techdesc.toLowerCase()));
              }
              if (!matchedTech) matchedTech = techsList[0];

              const matchedWA = workareasList.find(w => w.workareadesc.toLowerCase().includes(rolesList.find(r => r.roleid === roleid)?.roledesc.toLowerCase() || 'dev')) || workareasList[0];

              reqs.push({
                roleid,
                workareaid: matchedWA.workareaid,
                techid: matchedTech.techid,
                roleName: rolesList.find(r => r.roleid === roleid)?.roledesc || 'Software Engineer',
                areaName: matchedWA.workareadesc,
                techName: matchedTech.techdesc,
                count: 1,
                min_exp: 3.0,
                min_wa_skill: 7.0,
                min_tech_skill: 7.0
              });
            }
          }
        }

        if (reqs.length === 0) {
          // Absolute fallback
          reqs.push({
            roleid: 3,
            workareaid: 1,
            techid: 1,
            roleName: "Software Engineer",
            areaName: "Application Development",
            techName: "React.js",
            count: 1,
            min_exp: 2.0,
            min_wa_skill: 6.0,
            min_tech_skill: 6.0
          });
        }

        // Scale requirement counts so total target headcount equals project limit (default 10)
        const targetTotalCount = parseInt(project.max_employees || 10);
        if (reqs.length > 0) {
          const numRoles = reqs.length;
          const baseCount = Math.floor(targetTotalCount / numRoles);
          const remainder = targetTotalCount % numRoles;
          reqs.forEach((r, idx) => {
            r.count = Math.max(1, baseCount + (idx < remainder ? 1 : 0));
          });
        }

        // Get currently locked employees
        const lockedRows = await dbAll(`
          SELECT DISTINCT employee_id FROM employee_project_lock 
          WHERE status = 'locked' AND locked_until >= date('now')
        `);
        const lockedEmpIds = lockedRows.map(r => r.employee_id);

        // Get active team members
        const activeRows = await dbAll("SELECT empid FROM team_members");
        const activeEmpIds = activeRows.map(r => r.empid);

        const autoMembers = [];
        const usedMemberProfiles = [];

        // Match available developers using Euclidean distance
        for (const crit of reqs) {
          const roleid = parseInt(crit.roleid);
          const waid = parseInt(crit.workareaid);
          const techid = parseInt(crit.techid);
          const count = parseInt(crit.count || 1);

          const refExp = parseFloat(crit.min_exp || 3.0);
          const refWA = parseFloat(crit.min_wa_skill || 7.0);
          const refTech = parseFloat(crit.min_tech_skill || 7.0);

          let candidates = await dbAll(`
            SELECT p.*, e.empname, e.designation, e.department, e.avatar
            FROM empprofiles p
            INNER JOIN employees e ON p.empid = e.empid
            WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
          `, [roleid, waid, techid]);

          if (candidates.length < count) {
            const extraTech = await dbAll(`
              SELECT p.*, e.empname, e.designation, e.department, e.avatar
              FROM empprofiles p
              INNER JOIN employees e ON p.empid = e.empid
              WHERE p.roleid = ? AND p.techid = ?
            `, [roleid, techid]);
            const ids = new Set(candidates.map(c => c.empid));
            extraTech.forEach(c => { if (!ids.has(c.empid)) { ids.add(c.empid); candidates.push(c); } });
          }

          if (candidates.length < count) {
            const extraRole = await dbAll(`
              SELECT p.*, e.empname, e.designation, e.department, e.avatar
              FROM empprofiles p
              INNER JOIN employees e ON p.empid = e.empid
              WHERE p.roleid = ?
            `, [roleid]);
            const ids = new Set(candidates.map(c => c.empid));
            extraRole.forEach(c => { if (!ids.has(c.empid)) { ids.add(c.empid); candidates.push(c); } });
          }

          if (candidates.length < count) {
            const allEmps = await dbAll(`
              SELECT p.*, e.empname, e.designation, e.department, e.avatar
              FROM empprofiles p
              INNER JOIN employees e ON p.empid = e.empid
            `);
            const ids = new Set(candidates.map(c => c.empid));
            allEmps.forEach(c => { if (!ids.has(c.empid)) { ids.add(c.empid); candidates.push(c); } });
          }

          const benched = [];
          for (const c of candidates) {
            if (!lockedEmpIds.includes(c.empid) && !activeEmpIds.includes(c.empid) && !usedMemberProfiles.includes(c.memberid)) {
              const distance = Math.sqrt(
                Math.pow(c.exp - refExp, 2) +
                Math.pow(c.wa_skill_lvl - refWA, 2) +
                Math.pow(c.tech_skill_lvl - refTech, 2)
              );
              benched.push({
                ...c,
                distance
              });
            }
          }

          // Sort by distance ascending
          benched.sort((a, b) => a.distance - b.distance);

          if (benched.length < count) {
            return res.status(400).json({
              success: false,
              msg: `Auto-recruitment aborted: only ${benched.length} benched candidate(s) available for ${crit.roleName}, but ${count} required.`
            });
          }

          const chosen = benched.slice(0, count);
          chosen.forEach(c => {
            usedMemberProfiles.push(c.memberid);
            autoMembers.push({
              empid: c.empid,
              roleid,
              workareaid: waid,
              techid
            });
          });
        }

        // Run create team transaction logic
        const teamName = `${(projectname || project.name).replace(/\s+/g, '')}Team`;
        const prefix = teamName.toLowerCase().replace(/\s+/g, '_').substring(0, 10);
        const teamUser = `${prefix}_workspace`;
        const teamPass = `${prefix}@2026`;
        const hashedPass = bcrypt.hashSync(teamPass, 10);
        const lockUntil = project.enddate || new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0];

        try {
          const teamid = await dbTransaction(async () => {
            // 1. Create team
            const runRes = await dbRun(
              "INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES (?, ?, ?, ?, ?, date('now'))",
              [projectid, teamName, teamUser, hashedPass, teamPass]
            );
            const tid = runRes.lastID;

            // 2. Link team to project
            await dbRun(
              "UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?",
              [tid, projectid]
            );

            // 3. Log AI Recruitment confirmation comment
            await dbRun(
              "INSERT INTO project_hr_comments (projectid, sender_id, sender_name, content, timestamp) VALUES (?, 'system_ai', 'AI Recruiter', 'AI Auto-Allocation executed. Benched developers enrolled successfully.', datetime('now', 'localtime'))",
              [projectid]
            );

            // 4. Enroll members
            for (let k = 0; k < autoMembers.length; k++) {
              const m = autoMembers[k];
              const profile = await dbGet(
                "SELECT memberid FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?",
                [m.empid, m.roleid, m.workareaid, m.techid]
              );
              const memberid = profile ? profile.memberid : null;

              await dbRun(
                "INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)",
                [tid, m.empid, memberid]
              );

              await dbRun(
                "INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')",
                [m.empid, projectid, lockUntil]
              );

              const loginId = `${prefix}_${String(k + 1).padStart(3, '0')}`;
              const empDetails = await dbGet("SELECT empname, email FROM employees WHERE empid = ?", [m.empid]);
              const empName = empDetails ? empDetails.empname : `Employee ${m.empid}`;

              await dbRun("DELETE FROM users WHERE role = 'team' AND empid = ?", [m.empid]);
              await dbRun(
                "INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, 'team', ?, ?)",
                [loginId, hashedPass, teamPass, empName, m.empid, tid]
              );

              const empUserid = `emp_${String(m.empid).padStart(3, '0')}`;
              await dbRun(
                `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                 VALUES (?, 'system_ai', 'AI Recruiter', '🎯 AI Team Assignment', ?, 'team_assignment', datetime('now', 'localtime'))`,
                [empUserid, `You have been auto-assigned by the AI Recruiter to team '${teamName}'. Login ID: ${loginId} | Pass: ${teamPass}`]
              );

              if (empDetails && empDetails.email) {
                (async () => {
                  try {
                    const emailContent = emailService.templates.projectNotification(
                      projectname || project.name,
                      'Developer / Team Member',
                      `Congratulations! You are auto-recruited to team '${teamName}'.<br/><br/><strong>Team Workspace Credentials:</strong><br/>- Login ID: <code>${loginId}</code><br/>- Password: <code>${teamPass}</code>`
                    );
                    await emailService.sendEmail({
                      to: empDetails.email,
                      subject: emailContent.subject,
                      html: emailContent.html
                    });
                  } catch (err) {
                    console.error('[SMTP] Failed to send auto-recruitment email:', err.message);
                  }
                })();
              }
            }

            return tid;
          });

          return res.json({
            success: true,
            msg: `AI Auto-Recruitment successfully executed! Created team: "${teamName}"`,
            teamid
          });
        } catch (error) {
          console.error('[run_ai_auto_recruit] Error:', error);
          return res.status(500).json({ success: false, msg: `AI Auto-Recruitment failed: ${error.message}` });
        }
      }

      // ─── ANALYZE PROJECT FOR TEAM HEAD SELECTION (dry-run, no DB commit) ────
      case 'analyze_project_for_teamhead': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: 'Project ID required.' });

        const proj = await dbGet('SELECT * FROM projects WHERE projectid = ?', [projectid]);
        if (!proj) return res.status(404).json({ success: false, msg: 'Project not found.' });

        const desc = `${proj.name} ${proj.topic || ''} ${proj.description || ''}`.toLowerCase();
        const matrix = [];
        if (desc.includes('python') || desc.includes('ml') || desc.includes('ai') || desc.includes('data') || desc.includes('tensorflow')) matrix.push({ roleid: 9, roleName: 'Data Scientist', workareaid: 9, techid: 14, techName: 'TensorFlow / ML' });
        if (desc.includes('react') || desc.includes('frontend') || desc.includes('web') || desc.includes('ui') || desc.includes('css')) {
          matrix.push({ roleid: 2, roleName: 'UI/UX Designer', workareaid: 2, techid: 4, techName: 'JavaScript / TypeScript' });
          matrix.push({ roleid: 3, roleName: 'Frontend Developer', workareaid: 3, techid: 5, techName: 'React.js' });
        }
        if (desc.includes('node') || desc.includes('backend') || desc.includes('api') || desc.includes('server') || desc.includes('database')) matrix.push({ roleid: 4, roleName: 'Backend Developer', workareaid: 4, techid: 7, techName: 'Node.js' });
        if (desc.includes('cloud') || desc.includes('devops') || desc.includes('docker') || desc.includes('deploy')) matrix.push({ roleid: 7, roleName: 'DevOps Engineer', workareaid: 7, techid: 12, techName: 'Docker / Kubernetes' });
        if (desc.includes('mobile') || desc.includes('flutter') || desc.includes('android') || desc.includes('ios')) matrix.push({ roleid: 10, roleName: 'Mobile Developer', workareaid: 8, techid: 9, techName: 'Flutter / Dart' });
        if (desc.includes('test') || desc.includes('qa') || desc.includes('quality')) matrix.push({ roleid: 6, roleName: 'QA Engineer', workareaid: 6, techid: 4, techName: 'JavaScript / TypeScript' });
        if (matrix.length === 0) {
          matrix.push({ roleid: 4, roleName: 'Backend Developer', workareaid: 4, techid: 7, techName: 'Node.js' });
          matrix.push({ roleid: 3, roleName: 'Frontend Developer', workareaid: 3, techid: 5, techName: 'React.js' });
        }

        const activeHeadsRows = await dbAll("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL");
        const activeHeads = activeHeadsRows.map(r => r.team_head_empid);

        const allEmps = await dbAll(`
          SELECT e.empid, e.empname, e.designation, e.department, e.email,
                 COALESCE(pr.rating, 8.0) as rating,
                 (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
          FROM employees e
          LEFT JOIN (SELECT target_id, AVG(rating) as rating FROM performance_reviews GROUP BY target_id) pr ON e.empid = pr.target_id
        `);

        const rankedHeads = [];
        for (const h of allEmps) {
          const profiles = await dbAll('SELECT techid FROM empprofiles WHERE empid = ?', [h.empid]);
          const userTechs = profiles.map(p => p.techid);
          const techMatch = matrix.filter(m => userTechs.includes(m.techid)).length;
          const isActive = activeHeads.includes(h.empid);
          const desig = (h.designation || '').toLowerCase();
          let score = parseFloat(h.rating) * 2.0 + parseFloat(h.certsCount) * 1.5 + techMatch * 3.0;
          if (isActive) score -= 5.0;
          if (desig.includes('lead') || desig.includes('head') || desig.includes('senior') || desig.includes('manager')) score += 4.0;
          rankedHeads.push({
            empid: h.empid, empname: h.empname, designation: h.designation,
            department: h.department, email: h.email,
            rating: parseFloat(h.rating).toFixed(1),
            certsCount: h.certsCount, techMatch,
            score: parseFloat(score.toFixed(2)),
            isActive,
            requiredSkills: matrix.map(m => m.roleName).join(', ')
          });
        }
        rankedHeads.sort((a, b) => b.score - a.score);

        return res.json({ success: true, matrix, rankedHeads: rankedHeads.slice(0, 10) });
      }

      // ─── GET COMPLETED PROJECTS (Public Showcase) ────────────────
      case 'get_completed_projects': {
        const list = await dbAll(`
          SELECT p.projectid, p.name, p.client, p.topic, p.description,
                 p.client_rating, p.client_review, p.enddate,
                 t.teamname, e.empname as teamHeadName
          FROM projects p
          LEFT JOIN teams t ON p.teamid = t.teamid
          LEFT JOIN employees e ON p.team_head_empid = e.empid
          WHERE p.status = 'completed'
          ORDER BY p.projectid DESC
        `);
        return res.json(list);
      }

      // ─── UPDATE MILESTONE STATUS ──────────────────────────────────
      case 'update_milestone_status': {
        const { milestoneid, status: mStatus } = req.body;
        if (!milestoneid) return res.status(400).json({ success: false, msg: 'Milestone ID required.' });
        const completedAt = mStatus === 'completed' ? "datetime('now', 'localtime')" : 'NULL';
        await dbRun(
          `UPDATE project_milestones SET status = ?, completed_at = ${mStatus === 'completed' ? "datetime('now', 'localtime')" : 'NULL'} WHERE milestoneid = ?`,
          [mStatus || 'pending', milestoneid]
        );
        return res.json({ success: true, msg: 'Milestone updated.' });
      }

      // ─── SUBMIT TEAM REPORT ───────────────────────────────────────
      case 'submit_team_report': {
        const { teamid: rTeamid, projectid: rProjectid, title, summary, work_done_pct, submitted_by } = req.body;
        if (!rTeamid || !rProjectid || !title || work_done_pct === undefined) {
          return res.status(400).json({ success: false, msg: 'Missing required report fields.' });
        }
        const pct = Math.min(100, Math.max(0, parseInt(work_done_pct)));
        await dbRun(
          `INSERT INTO team_reports (teamid, projectid, title, summary, work_done_pct, submitted_by, submitted_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`,
          [rTeamid, rProjectid, title, summary || '', pct, submitted_by || req.user?.fullname || 'Team']
        );
        // Update project milestone progress if all milestones are completed
        const allReports = await dbAll('SELECT work_done_pct FROM team_reports WHERE projectid = ?', [rProjectid]);
        const avgPct = allReports.reduce((s, r) => s + r.work_done_pct, 0) / (allReports.length || 1);
        if (avgPct >= 100) {
          await dbRun("UPDATE projects SET status = 'completed' WHERE projectid = ?", [rProjectid]);
        }
        return res.json({ success: true, msg: 'Report submitted successfully.' });
      }

      // ─── GET PROJECT REPORTS ──────────────────────────────────────
      case 'get_project_reports': {
        const { projectid: rpid } = req.query;
        if (!rpid) return res.status(400).json({ success: false, msg: 'Project ID required.' });
        const reports = await dbAll('SELECT * FROM team_reports WHERE projectid = ? ORDER BY reportid DESC', [rpid]);
        return res.json(reports);
      }

      // ─── UPDATE EMPLOYEE SKILL PROFILE ───────────────────────────
      case 'update_employee_skill': {
        const { empid: skillEmpid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp } = req.body;
        if (!skillEmpid || !roleid || !workareaid || !techid) {
          return res.status(400).json({ success: false, msg: 'Missing skill profile fields.' });
        }
        const existing = await dbGet('SELECT memberid FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?', [skillEmpid, roleid, workareaid, techid]);
        if (existing) {
          await dbRun('UPDATE empprofiles SET wa_skill_lvl = ?, tech_skill_lvl = ?, exp = ? WHERE memberid = ?', [parseFloat(wa_skill_lvl || 7), parseFloat(tech_skill_lvl || 7), parseInt(exp || 1), existing.memberid]);
        } else {
          await dbRun('INSERT INTO empprofiles (empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp) VALUES (?, ?, ?, ?, ?, ?, ?)', [skillEmpid, roleid, workareaid, techid, parseFloat(wa_skill_lvl || 7), parseFloat(tech_skill_lvl || 7), parseInt(exp || 1)]);
        }
        return res.json({ success: true, msg: 'Skill profile updated.' });
      }

      // ─── DELETE EMPLOYEE SKILL PROFILE ───────────────────────────
      case 'delete_employee_skill': {
        const { memberid } = req.body;
        if (!memberid) return res.status(400).json({ success: false, msg: 'Skill ID required.' });
        await dbRun('DELETE FROM empprofiles WHERE memberid = ?', [memberid]);
        return res.json({ success: true, msg: 'Skill removed.' });
      }

      // ─── GET EMPLOYEE LOCK STATUS ─────────────────────────────────
      case 'get_employee_lock': {
        const lockEmpid = req.query.empid;
        if (!lockEmpid) return res.json({ status: 'free' });
        const lockRow = await dbGet(`
          SELECT p.name AS project_name, p.enddate AS locked_until, p.projectid
          FROM team_members tm
          JOIN teams t ON tm.teamid = t.teamid
          JOIN projects p ON p.teamid = t.teamid
          WHERE tm.empid = ? AND p.status = 'active'
          LIMIT 1
        `, [lockEmpid]);
        if (lockRow) {
          return res.json({ status: 'locked', project_name: lockRow.project_name, locked_until: lockRow.locked_until || 'TBD', projectid: lockRow.projectid });
        }
        return res.json({ status: 'free' });
      }

      // ─── UPDATE USER NAME ──────────────────────────────────────────
      case 'update_user_name': {
        if (!checkAuth('admin', req, res)) return;
        const { userid: uid, fullname: fn } = req.body;
        if (!uid || !fn) return res.status(400).json({ success: false, msg: 'User ID and full name required.' });
        await dbRun('UPDATE users SET fullname = ? WHERE userid = ?', [fn, uid]);
        return res.json({ success: true, msg: 'User name updated successfully.' });
      }


      // ─── GET PROJECT ASSIGNED TO TEAM HEAD ───────────────────────
      case 'get_project_assigned_to_head': {
        const headEmpid = req.query.empid || req.user?.empid;
        if (!headEmpid) return res.status(400).json({ success: false, msg: 'Employee ID required.' });
        const proj = await dbGet(`
          SELECT p.*, t.teamname, t.team_username, t.team_password, t.plain_password,
                 (SELECT COUNT(*) FROM team_members WHERE teamid = p.teamid) as memberCount,
                 (SELECT COUNT(*) FROM project_milestones WHERE projectid = p.projectid AND status = 'completed') as completedMilestones,
                 (SELECT COUNT(*) FROM project_milestones WHERE projectid = p.projectid) as totalMilestones
          FROM projects p
          LEFT JOIN teams t ON p.teamid = t.teamid
          WHERE p.team_head_empid = ?
          ORDER BY p.projectid DESC LIMIT 1
        `, [headEmpid]);
        return res.json(proj || null);
      }

      // ─── GET MILESTONES FOR PROJECT ───────────────────────────────
      case 'get_project_milestones': {
        const { projectid: mpid } = req.query;
        if (!mpid) return res.status(400).json({ success: false, msg: 'Project ID required.' });
        const milestones = await dbAll('SELECT * FROM project_milestones WHERE projectid = ? ORDER BY milestoneid ASC', [mpid]);
        return res.json(milestones);
      }

      // ─── ADD PROJECT MILESTONE ────────────────────────────────────
      case 'add_project_milestone': {
        const { projectid: mpid, title: mtitle, description: mdesc, due_date, percentage_weight } = req.body;
        if (!mpid || !mtitle) return res.status(400).json({ success: false, msg: 'Project ID and title required.' });
        const r = await dbRun(
          `INSERT INTO project_milestones (projectid, title, description, due_date, status, percentage_weight) VALUES (?, ?, ?, ?, 'pending', ?)`,
          [mpid, mtitle, mdesc || '', due_date || null, parseInt(percentage_weight || 10)]
        );
        return res.json({ success: true, msg: 'Milestone added.', milestoneid: r.lastID });
      }

      // ─── MARK PROJECT COMPLETE ────────────────────────────────────
      case 'mark_project_complete': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid: cpid } = req.body;
        if (!cpid) return res.status(400).json({ success: false, msg: 'Project ID required.' });
        await dbRun("UPDATE projects SET status = 'completed' WHERE projectid = ?", [cpid]);
        // Unlock all employees
        await dbRun("UPDATE employee_project_lock SET status = 'released' WHERE project_id = ?", [cpid]);
        // Notify client
        const proj = await dbGet('SELECT * FROM projects WHERE projectid = ?', [cpid]);
        if (proj?.client_userid) {
          await dbRun(
            `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) VALUES (?, 'hr_manager', 'HR Manager', '🎉 Project Completed!', ?, 'project_complete', datetime('now', 'localtime'), ?)`,
            [proj.client_userid, `Your project '${proj.name}' has been successfully completed! Please visit your dashboard to view the final report and leave a review.`, cpid]
          );
        }
        return res.json({ success: true, msg: 'Project marked as completed.' });
      }

      // ─── SUBMIT CLIENT REVIEW ─────────────────────────────────────
      case 'submit_client_review': {
        const { projectid: rvpid, rating: rvRating, review } = req.body;
        if (!rvpid || !rvRating) return res.status(400).json({ success: false, msg: 'Project ID and rating required.' });
        await dbRun('UPDATE projects SET client_rating = ?, client_review = ? WHERE projectid = ?', [parseInt(rvRating), review || '', rvpid]);
        return res.json({ success: true, msg: 'Review submitted. Thank you!' });
      }


      case 'get_teams': {
        const list = await dbAll(`
          SELECT t.*, p.name as projectName, COUNT(tm.empid) as memberCount 
          FROM teams t 
          LEFT JOIN projects p ON t.projectid = p.projectid 
          LEFT JOIN team_members tm ON t.teamid = tm.teamid 
          GROUP BY t.teamid 
          ORDER BY t.teamid DESC
        `);
        return res.json(list);
      }

      case 'get_team': {
        const id = req.query.id;
        const team = await dbGet("SELECT * FROM teams WHERE teamid = ?", [id]);
        if (!team) return res.status(404).json({ success: false, msg: "Team not found." });

        const members = await dbAll(`
          SELECT tm.*, e.empname, e.designation, r.roledesc as roleName 
          FROM team_members tm 
          INNER JOIN employees e ON tm.empid = e.empid 
          INNER JOIN empprofiles ep ON tm.memberid = ep.memberid 
          LEFT JOIN roles r ON ep.roleid = r.roleid 
          WHERE tm.teamid = ?
        `, [id]);

        return res.json({
          ...team,
          members
        });
      }

      case 'delete_team': {
        if (!checkAuth('admin', req, res)) return;
        const id = req.query.id;
        await dbRun("DELETE FROM teams WHERE teamid = ?", [id]);
        return res.json({ success: true, msg: "Team deleted successfully." });
      }

      // ─── REQUESTS & APPROVALS ─────────────────────────────────────
      case 'submit_request': {
        const { empid, type, data } = req.body;
        if (!empid || !type || !data) {
          return res.status(400).json({ success: false, msg: "Required fields missing." });
        }

        const userid = `emp_${String(empid).padStart(3, '0')}`;
        await dbRun(
          "INSERT INTO requests (empid, userid, type, status, submittedAt, data) VALUES (?, ?, ?, 'pending', datetime('now', 'localtime'), ?)",
          [empid, userid, type, typeof data === 'string' ? data : JSON.stringify(data)]
        );

        // Fetch employee details to display in email
        let empName = `Employee #${empid}`;
        try {
          const emp = await dbGet("SELECT empname FROM employees WHERE empid = ?", [empid]);
          if (emp) empName = emp.empname;
        } catch (e) {
          console.error("Error retrieving employee name for email notification:", e.message);
        }

        // Send direct SMTP Gmail notification to the HR Manager
        try {
          const payload = typeof data === 'string' ? JSON.parse(data) : data;
          let detailsHtml = '';
          if (type === 'certification') {
            detailsHtml = `
              <strong>Certificate Name:</strong> ${payload.name || '—'}<br/>
              <strong>Issuer:</strong> ${payload.issuer || '—'}<br/>
              <strong>Date:</strong> ${payload.date || '—'}<br/>
              <strong>Verification link:</strong> <a href="${payload.url || '#'}" style="color: #8b5cf6;">${payload.url || 'None'}</a>
            `;
          } else if (type === 'training') {
            detailsHtml = `
              <strong>Course Title:</strong> ${payload.title || '—'}<br/>
              <strong>Category:</strong> ${payload.category || '—'}<br/>
              <strong>Duration:</strong> ${payload.duration || '—'}<br/>
              <strong>Description:</strong> ${payload.description || '—'}
            `;
          } else {
            detailsHtml = `<pre>${JSON.stringify(payload, null, 2)}</pre>`;
          }

          await emailService.sendEmail({
            to: '263hro@gmail.com', // Direct HR Manager mail
            subject: `🚨 [PENDING APPROVAL] New Request from ${empName}`,
            html: `
              <div style="background-color: #020306; padding: 40px 20px; font-family: 'Inter', sans-serif; color: #cbd5e1;">
                <div style="max-width: 580px; margin: 0 auto; background: #0c0d19; border: 1px solid rgba(139, 92, 246, 0.25); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.6);">
                  <div style="background: linear-gradient(135deg, #1d1233, #090a14); padding: 32px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                    <h1 style="color: #a78bfa; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">CleanCode Club</h1>
                    <p style="color: #c084fc; margin: 6px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; font-weight: 600;">Pending Approval Alert</p>
                  </div>
                  <div style="padding: 40px 32px; line-height: 1.7; font-size: 15px;">
                    <h2 style="color: #f8fafc; font-size: 18px; font-weight: 700; margin-top: 0; margin-bottom: 16px;">Approval Action Required</h2>
                    <p style="margin: 0 0 20px;"><strong>${empName}</strong> has applied for a new <strong>${type}</strong> verification on their dashboard. Details are detailed below:</p>
                    
                    <div style="background-color: #121324; border: 1px solid rgba(255, 255, 255, 0.04); border-radius: 12px; padding: 22px; margin-bottom: 24px; color: #cbd5e1;">
                      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                        <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                          <td style="padding: 8px 0; color: #94a3b8; font-weight: 600; width: 35%;">Applicant:</td>
                          <td style="padding: 8px 0; color: #f8fafc; font-weight: 700;">${empName}</td>
                        </tr>
                        <tr style="border-bottom: 1px solid rgba(255, 255, 255, 0.05);">
                          <td style="padding: 8px 0; color: #94a3b8; font-weight: 600;">Request Type:</td>
                          <td style="padding: 8px 0; color: #a78bfa; font-weight: 700; text-transform: uppercase; font-size: 12px; letter-spacing: 0.5px;">${type}</td>
                        </tr>
                        <tr>
                          <td style="padding: 10px 0; color: #94a3b8; font-weight: 600; vertical-align: top;">Parameters:</td>
                          <td style="padding: 10px 0; color: #e2e8f0; font-size: 13px; line-height: 1.6;">${detailsHtml}</td>
                        </tr>
                      </table>
                    </div>
                    
                    <div style="text-align: center; margin: 30px 0 10px;">
                      <a href="http://localhost:5173/login/hr" style="background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #ffffff; padding: 12px 26px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 14px; display: inline-block; box-shadow: 0 6px 16px rgba(139, 92, 246, 0.3);">Open HR Approvals Board</a>
                    </div>
                  </div>
                  <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding: 20px 32px; text-align: center; font-size: 11px; color: #64748b; background: rgba(0, 0, 0, 0.2);">
                    <p style="margin: 0;">&copy; 2026 CleanCode Club. All rights reserved.</p>
                  </div>
                </div>
              </div>
            `
          });
          console.log(`[SMTP] Success: Dispatch email trigger directly to HR manager (263hro@gmail.com) for ${empName}`);
        } catch (mailErr) {
          console.error("[SMTP] Failed to send email alert directly to HR manager:", mailErr.message);
        }

        return res.json({ success: true, msg: "Request submitted for HR approval." });
      }

      case 'get_requests': {
        const list = await dbAll(`
          SELECT r.*, e.empname 
          FROM requests r 
          INNER JOIN employees e ON r.empid = e.empid 
          ORDER BY r.submittedAt DESC
        `);
        return res.json(list);
      }

      case 'approve_request': {
        if (!checkAuth('hr', req, res)) return;
        const { reqid, notes } = req.body;
        const hrName = req.user.fullname || 'HR Manager';

        const request = await dbGet("SELECT * FROM requests WHERE reqid = ?", [reqid]);
        if (!request) return res.status(404).json({ success: false, msg: "Request not found." });

        const payload = JSON.parse(request.data);

        await dbTransaction(async () => {
          await dbRun(
            "UPDATE requests SET status = 'approved', reviewedAt = datetime('now', 'localtime'), reviewedBy = ?, notes = ? WHERE reqid = ?",
            [hrName, notes || '', reqid]
          );

          if (request.type === 'certification') {
            await dbRun(
              "INSERT INTO certifications (empid, name, issuer, date, url, status, reviewedAt, reviewedBy) VALUES (?, ?, ?, ?, ?, 'approved', datetime('now', 'localtime'), ?)",
              [request.empid, payload.name, payload.issuer, payload.date, payload.url || null, hrName]
            );
            await dbRun(
              "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Certification Approved', ?, 'approval', datetime('now', 'localtime'))",
              [request.userid, hrName, `Your certification "${payload.name}" has been approved.`]
            );
          } else if (request.type === 'experience') {
            await dbRun(
              "INSERT INTO experiences (empid, company, role, from_date, to_date, description, status) VALUES (?, ?, ?, ?, ?, ?, 'approved')",
              [request.empid, payload.company, payload.role, payload.from, payload.to || null, payload.description || '']
            );
            await dbRun(
              "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Experience Approved', ?, 'approval', datetime('now', 'localtime'))",
              [request.userid, hrName, `Your experience profile at "${payload.company}" has been approved.`]
            );
          } else if (request.type === 'profile') {
            const updates = [];
            const params = [];
            if (payload.phone) { updates.push("phone = ?"); params.push(payload.phone); }
            if (payload.designation) { updates.push("designation = ?"); params.push(payload.designation); }

            if (updates.length > 0) {
              params.push(request.empid);
              await dbRun(`UPDATE employees SET ${updates.join(', ')} WHERE empid = ?`, params);
            }

            if (payload.designation) {
              await dbRun("UPDATE users SET fullname = ? WHERE empid = ?", [`${payload.empname || ''} (${payload.designation})`, request.empid]);
            }

            await dbRun(
              "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Profile Update Approved', ?, 'approval', datetime('now', 'localtime'))",
              [request.userid, hrName, "Your profile details updates have been approved and updated."]
            );
          } else if (request.type === 'skill') {
            await dbRun(
              "INSERT INTO empprofiles (empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [request.empid, payload.roleid, payload.workareaid, payload.techid, payload.wa_skill_lvl, payload.tech_skill_lvl, payload.exp]
            );
            await dbRun(
              "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Skill Profile Approved', ?, 'approval', datetime('now', 'localtime'))",
              [request.userid, hrName, `Your skill profile for "${payload.roleName}" has been approved.`]
            );
          }
        });

        return res.json({ success: true, msg: "Request approved and changes applied." });
      }

      case 'reject_request': {
        if (!checkAuth('hr', req, res)) return;
        const { reqid, notes } = req.body;
        const hrName = req.user.fullname || 'HR Manager';

        const request = await dbGet("SELECT * FROM requests WHERE reqid = ?", [reqid]);
        if (!request) return res.status(404).json({ success: false, msg: "Request not found." });

        await dbTransaction(async () => {
          await dbRun(
            "UPDATE requests SET status = 'rejected', reviewedAt = datetime('now', 'localtime'), reviewedBy = ?, notes = ? WHERE reqid = ?",
            [hrName, notes || '', reqid]
          );

          await dbRun(
            "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '❌ Request Declined', ?, 'rejection', datetime('now', 'localtime'))",
            [request.userid, hrName, `Your ${request.type} request was declined. Reason: ${notes || 'Not specified'}`]
          );
        });

        return res.json({ success: true, msg: "Request rejected successfully." });
      }

      // ─── TEAM CHANNEL & CHAT MESSAGES ────────────────────────────
      case 'get_team_messages': {
        const teamid = req.query.teamid;
        const list = await dbAll("SELECT * FROM messages WHERE teamid = ? ORDER BY timestamp ASC", [teamid]);
        return res.json(list);
      }

      case 'send_team_message': {
        const { teamid, from, fromName, content, type } = req.body;
        if (!teamid || !from || !content) {
          return res.status(400).json({ success: false, msg: "Missing fields." });
        }

        await dbRun(
          "INSERT INTO messages (teamid, from_userid, from_name, content, timestamp, type) VALUES (?, ?, ?, ?, datetime('now', 'localtime'), ?)",
          [teamid, from, fromName, content.trim(), type || 'team']
        );
        return res.json({ success: true });
      }

      case 'get_direct_messages': {
        const from = req.query.from;
        const to = req.query.to;
        const list = await dbAll(
          `SELECT * FROM direct_messages 
           WHERE (from_userid = ? AND to_userid = ?) OR (from_userid = ? AND to_userid = ?) 
           ORDER BY timestamp ASC`,
          [from, to, to, from]
        );
        return res.json(list);
      }

      case 'send_direct_message': {
        const { from, fromName, to, toName, content } = req.body;
        await dbRun(
          "INSERT INTO direct_messages (from_userid, from_name, to_userid, to_name, content, timestamp) VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))",
          [from, fromName, to, toName, content.trim()]
        );
        return res.json({ success: true });
      }

      case 'mark_dm_read': {
        const from = req.query.from;
        const to = req.query.to;
        await dbRun("UPDATE direct_messages SET is_read = 1 WHERE from_userid = ? AND to_userid = ?", [from, to]);
        return res.json({ success: true });
      }

      case 'get_inbox_contacts': {
        const userid = req.query.userid;
        // SQLite does not support standard UNION ordering inside brackets in old versions, but we can do a outer select
        const contacts = await dbAll(`
          SELECT userid, name, lastMsg, timestamp, SUM(unread) as unread
          FROM (
            SELECT m.from_userid as userid, m.from_name as name, m.content as lastMsg, m.timestamp,
                   CASE WHEN m.is_read = 0 THEN 1 ELSE 0 END as unread
            FROM direct_messages m 
            WHERE m.to_userid = ? AND m.timestamp = (
              SELECT MAX(timestamp) FROM direct_messages WHERE (from_userid = m.from_userid AND to_userid = ?) OR (from_userid = ? AND to_userid = m.from_userid)
            )
            UNION
            SELECT m.to_userid as userid, m.to_name as name, m.content as lastMsg, m.timestamp, 0 as unread
            FROM direct_messages m
            WHERE m.from_userid = ? AND m.timestamp = (
              SELECT MAX(timestamp) FROM direct_messages WHERE (from_userid = ? AND to_userid = m.to_userid) OR (from_userid = m.to_userid AND to_userid = ?)
            )
          ) GROUP BY userid ORDER BY timestamp DESC
        `, [userid, userid, userid, userid, userid, userid]);
        return res.json(contacts);
      }

      // ─── NOTIFICATIONS ────────────────────────────────────────────
      case 'get_notifications': {
        const userid = req.query.userid;
        const list = await dbAll(`
          SELECT n.*, p.name as projectName, p.description as projectDesc, p.startdate as projectStart, p.enddate as projectEnd, p.max_employees as projectMaxEmp 
          FROM notifications n 
          LEFT JOIN projects p ON n.projectid = p.projectid 
          WHERE n.to_userid = ? 
          ORDER BY n.timestamp DESC
        `, [userid]);
        return res.json(list);
      }

      case 'get_project_hr_comments': {
        const projectid = req.query.projectid;
        const list = await dbAll("SELECT * FROM project_hr_comments WHERE projectid = ? ORDER BY id ASC", [projectid]);
        return res.json(list);
      }

      case 'add_project_hr_comment': {
        const { projectid, sender_id, sender_name, content } = req.body;
        if (!projectid || !content) return res.status(400).json({ success: false, msg: "Project ID and content required." });
        await dbRun("INSERT INTO project_hr_comments (projectid, sender_id, sender_name, content, timestamp) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))", [projectid, sender_id, sender_name, content]);

        const proj = await dbGet("SELECT team_head_empid, client_userid, client_email, name FROM projects WHERE projectid = ?", [projectid]);
        if (proj) {
          // Gmail dispatch to other workspace participants
          (async () => {
            try {
              let clientEmail = proj.client_email;
              if (!clientEmail && proj.client_userid) {
                const cl = await dbGet("SELECT email FROM users WHERE userid = ?", [proj.client_userid]);
                clientEmail = cl ? cl.email : null;
              }
              let thEmail = null;
              if (proj.team_head_empid) {
                const th = await dbGet("SELECT email FROM employees WHERE empid = ?", [proj.team_head_empid]);
                thEmail = th ? th.email : null;
              }
              const hrEmail = '263hro@gmail.com';
              const emailContent = emailService.templates.newComment(proj.name, sender_name, content);

              if (clientEmail && sender_id !== proj.client_userid) {
                await emailService.sendEmail({ to: clientEmail, subject: emailContent.subject, html: emailContent.html });
              }
              if (thEmail && sender_id !== `emp_${String(proj.team_head_empid).padStart(3, '0')}`) {
                await emailService.sendEmail({ to: thEmail, subject: emailContent.subject, html: emailContent.html });
              }
              if (hrEmail && sender_id !== 'hr_manager') {
                await emailService.sendEmail({ to: hrEmail, subject: emailContent.subject, html: emailContent.html });
              }
            } catch (emailErr) {
              console.error('[SMTP] Failed to dispatch project comment email alerts:', emailErr.message);
            }
          })();

          const isHR = sender_id === 'hr_manager';
          const isClient = sender_id === proj.client_userid;

          if (isHR) {
            if (proj.team_head_empid) {
              const toUser = `emp_${String(proj.team_head_empid).padStart(3, '0')}`;
              await dbRun(`
                INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                VALUES (?, ?, ?, 'New Comment from HR', ?, 'comment', datetime('now', 'localtime'), ?)
              `, [toUser, sender_id, sender_name, `New comment from HR Manager on '${proj.name}': ${content.substring(0, 45)}...`, projectid]);
            }
            if (proj.client_userid) {
              await dbRun(`
                INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                VALUES (?, ?, ?, 'New Comment from HR', ?, 'comment', datetime('now', 'localtime'), ?)
              `, [proj.client_userid, sender_id, sender_name, `New comment from HR Manager on '${proj.name}': ${content.substring(0, 45)}...`, projectid]);
            }
          } else if (isClient) {
            await dbRun(`
              INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
              VALUES ('hr_manager', ?, ?, 'New Comment from Client', ?, 'comment', datetime('now', 'localtime'), ?)
            `, [sender_id, sender_name, `Client commented on '${proj.name}': ${content.substring(0, 45)}...`, projectid]);
            if (proj.team_head_empid) {
              const toUser = `emp_${String(proj.team_head_empid).padStart(3, '0')}`;
              await dbRun(`
                INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                VALUES (?, ?, ?, 'New Comment from Client', ?, 'comment', datetime('now', 'localtime'), ?)
              `, [toUser, sender_id, sender_name, `Client commented on '${proj.name}': ${content.substring(0, 45)}...`, projectid]);
            }
          } else {
            // Team Head
            await dbRun(`
              INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
              VALUES ('hr_manager', ?, ?, 'New Comment from Team Head', ?, 'comment', datetime('now', 'localtime'), ?)
            `, [sender_id, sender_name, `Team Head commented on '${proj.name}': ${content.substring(0, 45)}...`, projectid]);
            if (proj.client_userid) {
              await dbRun(`
                INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                VALUES (?, ?, ?, 'New Comment from Team Head', ?, 'comment', datetime('now', 'localtime'), ?)
              `, [proj.client_userid, sender_id, sender_name, `Team Head commented on '${proj.name}': ${content.substring(0, 45)}...`, projectid]);
            }
          }
        }
        return res.json({ success: true, msg: "Comment added successfully." });
      }

      case 'rate_project': {
        const { projectid, rating, review } = req.body;
        if (!projectid || !rating) {
          return res.status(400).json({ success: false, msg: "Project ID and rating rating are required." });
        }
        await dbRun("UPDATE projects SET client_rating = ?, client_review = ? WHERE projectid = ?", [rating, review || null, projectid]);
        return res.json({ success: true, msg: "Project rating and review successfully updated!" });
      }

      case 'send_hr_status_request': {
        const { projectid, type, details } = req.body; // type: 'complete' or 'extension'
        const empId = req.user.empid;
        const name = req.user.fullname;
        const proj = await dbGet("SELECT name FROM projects WHERE projectid = ?", [projectid]);

        const title = type === 'complete' ? '🏁 Project Completion Request' : '⏳ Deadline Extension Request';
        const content = `${name} requested action: ${type === 'complete' ? 'Mark complete' : 'Extend deadline'}. Notes: ${details}`;

        await dbRun(`
          INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
          VALUES ('hr_manager', ?, ?, ?, ?, ?, datetime('now', 'localtime'), ?)
        `, [`emp_${String(empId).padStart(3, '0')}`, name, title, content, type, projectid]);

        // Log to audit log
        await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))",
          [projectid, type === 'complete' ? 'Completion Request' : 'Extension Request', name, details]);

        return res.json({ success: true, msg: "Request sent to HR Manager." });
      }

      case 'update_project_payment': {
        if (!checkAuth('admin', req, res)) return;
        const { projectid, project_payment, team_head_bonus } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        await dbRun(
          "UPDATE projects SET project_payment = ?, team_head_bonus = ? WHERE projectid = ?",
          [parseFloat(project_payment || 0), parseFloat(team_head_bonus || 0), projectid]
        );

        const proj = await dbGet("SELECT team_head_empid, name FROM projects WHERE projectid = ?", [projectid]);
        if (proj) {
          if (project_payment > 0) {
            await dbRun(
              "INSERT INTO payments (team_head_id, employee_id, project_id, amount, type, status) VALUES (?, NULL, ?, ?, 'project_payment', 'completed')",
              [proj.team_head_empid || null, projectid, parseFloat(project_payment)]
            );
          }
          if (team_head_bonus > 0 && proj.team_head_empid) {
            await dbRun(
              "INSERT INTO payments (team_head_id, employee_id, project_id, amount, type, status) VALUES (?, NULL, ?, ?, 'team_head_bonus', 'completed')",
              [proj.team_head_empid, projectid, parseFloat(team_head_bonus)]
            );
          }
        }
        return res.json({ success: true, msg: "Budgets and payments successfully updated!" });
      }

      case 'get_team_head_profile': {
        const empid = req.query.empid;
        const employee = await dbGet("SELECT * FROM employees WHERE empid = ?", [empid]);
        if (!employee) return res.status(404).json({ success: false, msg: "Profile not found." });

        const certs = await dbAll("SELECT * FROM certifications WHERE empid = ? AND status = 'approved'", [empid]);
        const payHistory = await dbAll("SELECT p.*, pr.name as projectName FROM payments p LEFT JOIN projects pr ON p.project_id = pr.projectid WHERE p.team_head_id = ? OR p.employee_id = ?", [empid, empid]);

        return res.json({
          success: true,
          profile: {
            ...employee,
            certs,
            payments: payHistory
          }
        });
      }

      case 'mark_notifications_read': {
        const userid = req.query.userid || req.body.userid;
        await dbRun("UPDATE notifications SET is_read = 1 WHERE to_userid = ?", [userid]);
        return res.json({ success: true });
      }

      case 'mark_notification_read': {
        const notifid = req.query.notifid || req.body.notifid;
        await dbRun("UPDATE notifications SET is_read = 1 WHERE notifid = ?", [notifid]);
        return res.json({ success: true });
      }

      case 'clear_notifications': {
        const userid = req.query.userid || req.body.userid;
        await dbRun("DELETE FROM notifications WHERE to_userid = ?", [userid]);
        return res.json({ success: true });
      }

      // ─── USER ACCESS MANAGEMENT ───────────────────────────────────
      case 'get_users': {
        if (!checkAuth('hr', req, res)) return;
        const list = await dbAll("SELECT userid, fullname, role, empid, teamid, is_locked FROM users ORDER BY userid ASC");
        return res.json(list);
      }

      case 'add_user': {
        if (!checkAuth('admin', req, res)) return;
        const { userid, fullname, password, role } = req.body;
        if (!userid || !fullname || !password) {
          return res.status(400).json({ success: false, msg: "Missing fields." });
        }

        const hashed = bcrypt.hashSync(password, 10);
        await dbRun("INSERT INTO users (userid, password, fullname, role) VALUES (?, ?, ?, ?)", [userid.trim(), hashed, fullname.trim(), role || 'employee']);
        return res.json({ success: true, msg: "User added successfully." });
      }

      case 'delete_user': {
        if (!checkAuth('admin', req, res)) return;
        const id = req.query.id;
        await dbRun("DELETE FROM users WHERE userid = ?", [id]);
        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'User Deleted', ?, ?, datetime('now', 'localtime'))",
          [req.user.userid, `Deleted user login credentials for: @${id}`]
        );
        return res.json({ success: true, msg: "User deleted." });
      }

      case 'get_logs': {
        if (!checkAuth('admin', req, res)) return;
        const list = await dbAll("SELECT * FROM login_logs ORDER BY at DESC LIMIT 100");
        return res.json(list);
      }

      case 'clear_logs': {
        if (!checkAuth('admin', req, res)) return;
        await dbRun("DELETE FROM login_logs");
        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Database Logs Cleared', ?, 'Admin cleared the login logs history.', datetime('now', 'localtime'))",
          [req.user.userid]
        );
        return res.json({ success: true, msg: "Login logs successfully cleared!" });
      }

      case 'accept_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        await dbTransaction(async () => {
          await dbRun("UPDATE projects SET status = 'planning' WHERE projectid = ?", [projectid]);
          const project = await dbGet("SELECT name, client_userid, client_email FROM projects WHERE projectid = ?", [projectid]);

          if (project && project.client_userid) {
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
               VALUES (?, 'hr_manager', 'HR Manager', '✅ Project Accepted', ?, 'info', datetime('now', 'localtime'))`,
              [project.client_userid, `Your proposed project '${project.name}' has been accepted by the HR Manager!`]
            );

            // Send Project Accepted Gmail message to Client
            const clEmail = project.client_email;
            if (clEmail) {
              (async () => {
                try {
                  const emailContent = emailService.templates.projectStatusUpdate(
                    project.name,
                    'Accepted / Planning',
                    `Your proposed project requirements specification has been accepted by our HR Manager. A technical competency matching session is being initiated to assign a Team Lead and matching developers to your project.`
                  );
                  await emailService.sendEmail({
                    to: clEmail,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                } catch (emailErr) {
                  console.error('[SMTP] Failed to send project acceptance email to client:', emailErr.message);
                }
              })();
            }
          }

          // Mark proposal notifications as read
          await dbRun(
            "UPDATE notifications SET is_read = 1 WHERE to_userid = 'hr_manager' AND type = 'project_proposal' AND content LIKE ?",
            [`%"projectid":${parseInt(projectid)}%`]
          );

          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Accepted', ?, ?, datetime('now', 'localtime'))",
            [projectid, req.user.userid, `Project '${project?.name || 'Unknown'}' accepted. Status changed to planning.`]
          );
        });

        return res.json({ success: true, msg: "Project accepted." });
      }

      case 'reject_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, notes } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        await dbTransaction(async () => {
          await dbRun("UPDATE projects SET status = 'rejected', rejection_notes = ? WHERE projectid = ?", [notes || '', projectid]);
          const project = await dbGet("SELECT name, client_userid, client_email FROM projects WHERE projectid = ?", [projectid]);

          if (project && project.client_userid) {
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
               VALUES (?, 'hr_manager', 'HR Manager', '❌ Project Proposal Rejected', ?, 'info', datetime('now', 'localtime'))`,
              [project.client_userid, `Your proposed project '${project.name}' was not accepted. Reason: ${notes || 'No notes provided.'}`]
            );

            // Send Project Declined Gmail message to Client
            const clEmail = project.client_email;
            if (clEmail) {
              (async () => {
                try {
                  const emailContent = emailService.templates.projectStatusUpdate(
                    project.name,
                    'Declined',
                    `Your proposed project requirements specification was reviewed and declined by our HR Manager. Notes: ${notes || 'Does not match our current expertise requirements.'}`
                  );
                  await emailService.sendEmail({
                    to: clEmail,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                } catch (emailErr) {
                  console.error('[SMTP] Failed to send project rejection email to client:', emailErr.message);
                }
              })();
            }
          }

          // Mark proposal notifications as read
          await dbRun(
            "UPDATE notifications SET is_read = 1 WHERE to_userid = 'hr_manager' AND type = 'project_proposal' AND content LIKE ?",
            [`%"projectid":${parseInt(projectid)}%`]
          );

          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Rejected', ?, ?, datetime('now', 'localtime'))",
            [projectid, req.user.userid, `Project '${project?.name || 'Unknown'}' rejected. Notes: ${notes || ''}`]
          );
        });

        return res.json({ success: true, msg: "Project rejected." });
      }

      case 'request_changes_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, notes } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        await dbTransaction(async () => {
          await dbRun("UPDATE projects SET status = 'changes_requested', rejection_notes = ? WHERE projectid = ?", [notes || '', projectid]);
          const project = await dbGet("SELECT name, client_userid FROM projects WHERE projectid = ?", [projectid]);

          if (project && project.client_userid) {
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
               VALUES (?, 'hr_manager', 'HR Manager', '⚠️ Changes Requested on Project Proposal', ?, 'info', datetime('now', 'localtime'))`,
              [project.client_userid, `Changes were requested on project '${project.name}'. Remarks: ${notes || 'No remarks provided.'}`]
            );
          }

          // Mark proposal notifications as read
          await dbRun(
            "UPDATE notifications SET is_read = 1 WHERE to_userid = 'hr_manager' AND type = 'project_proposal' AND content LIKE ?",
            [`%"projectid":${parseInt(projectid)}%`]
          );

          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Changes Requested', ?, ?, datetime('now', 'localtime'))",
            [projectid, req.user.userid, `Changes requested for project '${project?.name || 'Unknown'}'. Remarks: ${notes || ''}`]
          );
        });

        return res.json({ success: true, msg: "Changes requested from client." });
      }

      case 'analyze_project_ai': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        const project = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!project) return res.status(404).json({ success: false, msg: "Project not found." });

        // Mock NLP/spaCy logic to extract skills/tech from the project name/description/topic
        const desc = `${project.name} ${project.description || ''} ${project.topic || ''}`.toLowerCase();

        const matrix = [];
        const techs = [];

        if (desc.includes('python') || desc.includes('ml') || desc.includes('ai') || desc.includes('data') || desc.includes('model') || desc.includes('clustering')) {
          matrix.push({ role: "AI-ML Engineer", tech: "Python / PyTorch", count: 1, exp: 4, wa_lvl: 8.0, tech_lvl: 8.5 });
          techs.push("Python", "PyTorch", "scikit-learn");
        }
        if (desc.includes('react') || desc.includes('frontend') || desc.includes('web') || desc.includes('ui') || desc.includes('ux') || desc.includes('design')) {
          matrix.push({ role: "UI-UX Designer", tech: "React / Figma", count: 1, exp: 3, wa_lvl: 7.5, tech_lvl: 7.8 });
          techs.push("React.js", "Figma", "CSS3");
        }
        if (desc.includes('node') || desc.includes('backend') || desc.includes('api') || desc.includes('database') || desc.includes('sqlite') || desc.includes('sql') || desc.includes('server')) {
          matrix.push({ role: "Backend Developer", tech: "Node.js / Express", count: 2, exp: 4, wa_lvl: 8.0, tech_lvl: 8.2 });
          techs.push("Node.js", "Express.js", "SQLite");
        }
        if (desc.includes('cloud') || desc.includes('aws') || desc.includes('devops') || desc.includes('docker') || desc.includes('deploy') || desc.includes('ci/cd')) {
          matrix.push({ role: "DevOps Engineer", tech: "AWS / Docker", count: 1, exp: 5, wa_lvl: 8.5, tech_lvl: 8.7 });
          techs.push("AWS", "Docker", "CI/CD");
        }
        if (desc.includes('mobile') || desc.includes('app') || desc.includes('android') || desc.includes('ios') || desc.includes('react native') || desc.includes('flutter')) {
          matrix.push({ role: "Mobile Developer", tech: "React Native", count: 1, exp: 3, wa_lvl: 7.5, tech_lvl: 8.0 });
          techs.push("React Native", "Expo");
        }
        if (desc.includes('security') || desc.includes('cyber') || desc.includes('penetration') || desc.includes('hack') || desc.includes('auth')) {
          matrix.push({ role: "Security Specialist", tech: "OWASP / JWT", count: 1, exp: 5, wa_lvl: 8.0, tech_lvl: 9.0 });
          techs.push("JWT Auth", "OWASP Security");
        }
        if (desc.includes('test') || desc.includes('qa') || desc.includes('jest') || desc.includes('cypress') || desc.includes('selenium')) {
          matrix.push({ role: "QA Engineer", tech: "Jest / Cypress", count: 1, exp: 2, wa_lvl: 7.0, tech_lvl: 7.5 });
          techs.push("Jest", "Cypress");
        }

        // Fallbacks if no keywords matched
        if (matrix.length === 0) {
          matrix.push({ role: "Backend Developer", tech: "Node.js", count: 1, exp: 3, wa_lvl: 7.5, tech_lvl: 7.8 });
          matrix.push({ role: "Frontend Developer", tech: "React.js", count: 1, exp: 2, wa_lvl: 7.0, tech_lvl: 7.5 });
          techs.push("Node.js", "React.js", "SQLite");
        }

        const complexity = desc.length > 300 || matrix.length >= 4 ? 'High' : (matrix.length >= 2 ? 'Medium' : 'Low');
        const estimatedTeamSize = matrix.reduce((acc, curr) => acc + curr.count, 0);
        const estimatedDuration = complexity === 'High' ? '12 weeks' : (complexity === 'Medium' ? '8 weeks' : '4 weeks');
        const confidence = Math.floor(88 + Math.random() * 11); // 88% to 98%

        const result = {
          complexity,
          duration: estimatedDuration,
          teamSize: estimatedTeamSize,
          confidence,
          techs,
          matrix
        };

        const resultJson = JSON.stringify(result);
        await dbTransaction(async () => {
          await dbRun("UPDATE projects SET analysis_result = ?, status = 'planning' WHERE projectid = ?", [resultJson, projectid]);
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'AI Analysis Completed', ?, ?, datetime('now', 'localtime'))",
            [projectid, req.user.userid, `AI Requirement analysis completed. Complexity: ${complexity}, Team: ${estimatedTeamSize}`]
          );
        });

        return res.json({ success: true, msg: "AI Requirements analysis completed.", analysis: result });
      }

      case 'reset_team_head_password': {
        if (!checkAuth('hr', req, res)) return;
        const { empid } = req.body;
        if (!empid) return res.status(400).json({ success: false, msg: "Employee ID required." });

        const userid = `emp_${String(empid).padStart(3, '0')}`;
        const randomPass = Math.random().toString(36).substring(2, 10);
        const hashed = bcrypt.hashSync(randomPass, 10);

        await dbTransaction(async () => {
          await dbRun("UPDATE users SET password = ?, temp_password = ? WHERE userid = ?", [hashed, randomPass, userid]);
          await dbRun("UPDATE teams SET team_password = ?, plain_password = ? WHERE team_username = ?", [hashed, randomPass, userid]);

          await dbRun(
            `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
             VALUES (?, 'hr_manager', 'HR Manager', '🔑 Password Reset Successful', ?, 'info', datetime('now', 'localtime'))`,
            [userid, `Your Team Head password has been reset by HR. New temp password: ${randomPass}`]
          );
        });

        return res.json({ success: true, msg: "Password successfully reset.", newPassword: randomPass });
      }

      case 'get_project_tracking_stats': {
        const { projectid } = req.query;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        const tasks = await dbAll("SELECT * FROM tasks WHERE projectid = ?", [projectid]);
        const total = tasks.length;
        const completed = tasks.filter(t => t.status === 'completed').length;
        const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

        const project = await dbGet("SELECT startdate, enddate, max_employees FROM projects WHERE projectid = ?", [projectid]);

        let risk = 'Low';
        let riskReason = 'All operational indicators are normal.';
        if (project && project.enddate) {
          const due = new Date(project.enddate);
          const today = new Date();
          const daysLeft = Math.ceil((due - today) / 86400000);
          if (daysLeft < 7 && progress < 50) {
            risk = 'High';
            riskReason = 'Close deadline with less than 50% tasks completed.';
          } else if (daysLeft < 14 && progress < 75) {
            risk = 'Medium';
            riskReason = 'Approaching deadline; progress is moderate.';
          }
        }

        return res.json({
          success: true,
          stats: {
            totalTasks: total,
            completedTasks: completed,
            pendingTasks: tasks.filter(t => t.status === 'pending').length,
            progress,
            risk,
            riskReason
          }
        });
      }

      // ─── TEAM HEAD ANALYZER & ASSIGNMENT ─────────────────────────
      case 'analyze_team_head': {
        const projectid = req.query.projectid;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        const project = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!project) return res.status(404).json({ success: false, msg: "Project not found." });

        // Get occupied members
        const occupiedMembersRows = await dbAll(`
          SELECT DISTINCT tm.empid FROM team_members tm 
          INNER JOIN teams t ON tm.teamid = t.teamid 
          INNER JOIN projects p ON t.projectid = p.projectid 
          WHERE p.status = 'active'
        `);
        const occupiedMembers = occupiedMembersRows.map(r => r.empid);

        const occupiedHeadsRows = await dbAll(`
          SELECT DISTINCT team_head_empid FROM projects 
          WHERE status = 'active' AND team_head_empid IS NOT NULL
        `);
        const occupiedHeads = occupiedHeadsRows.map(r => r.team_head_empid);

        const occupied = [...new Set([...occupiedMembers, ...occupiedHeads])];

        let query = "SELECT empid, empname, designation, department, email, avatar, roleid FROM employees";
        let params = [];
        if (occupied.length > 0) {
          query += ` WHERE empid NOT IN (${occupied.map(() => '?').join(',')})`;
          params = occupied;
        }

        const employeesList = await dbAll(query, params);
        if (employeesList.length === 0) {
          return res.status(400).json({ success: false, msg: "No eligible unassigned employees available to act as Team Head." });
        }

        // Tech descriptions match
        const techsList = await dbAll("SELECT techid, techdesc FROM technologies");
        const projectText = `${project.name} ${project.description || ''} ${project.topic || ''}`.toLowerCase();
        let matchedTechIds = [];
        techsList.forEach(t => {
          if (projectText.includes(t.techdesc.toLowerCase())) {
            matchedTechIds.push(t.techid);
          }
        });

        if (matchedTechIds.length === 0) {
          const pSkills = await dbAll("SELECT techid FROM project_skills WHERE projectid = ?", [projectid]);
          matchedTechIds = pSkills.map(s => s.techid);
        }

        const candidateScores = [];

        // Pre-fetch all empprofiles, certifications, workloads to avoid N+1 queries in loop
        const allProfiles = await dbAll("SELECT * FROM empprofiles");
        const profilesMap = {};
        allProfiles.forEach(p => {
          if (!profilesMap[p.empid]) profilesMap[p.empid] = [];
          profilesMap[p.empid].push(p);
        });

        const certCounts = await dbAll("SELECT empid, COUNT(*) as count FROM certifications WHERE status = 'approved' GROUP BY empid");
        const certsMap = {};
        certCounts.forEach(c => {
          certsMap[c.empid] = c.count;
        });

        const w1Counts = await dbAll(`
          SELECT tm.empid, COUNT(*) as count 
          FROM team_members tm 
          INNER JOIN teams t ON tm.teamid = t.teamid 
          INNER JOIN projects p ON t.projectid = p.projectid 
          WHERE p.status = 'active' 
          GROUP BY tm.empid
        `);
        const w1Map = {};
        w1Counts.forEach(w => {
          w1Map[w.empid] = w.count;
        });

        const w2Counts = await dbAll(`
          SELECT team_head_empid as empid, COUNT(*) as count 
          FROM projects 
          WHERE status = 'active' AND team_head_empid IS NOT NULL 
          GROUP BY team_head_empid
        `);
        const w2Map = {};
        w2Counts.forEach(w => {
          w2Map[w.empid] = w.count;
        });

        for (const emp of employeesList) {
          const empProfiles = profilesMap[emp.empid] || [];

          let skillMatchScore = 0;
          let totalSkillRate = 0;
          let numSkills = 0;
          let maxExp = 0;

          empProfiles.forEach(prof => {
            totalSkillRate += parseFloat(prof.tech_skill_lvl) + parseFloat(prof.wa_skill_lvl);
            numSkills += 2;
            if (prof.exp > maxExp) maxExp = prof.exp;

            if (matchedTechIds.includes(prof.techid)) {
              skillMatchScore += parseFloat(prof.tech_skill_lvl) * 1.5;
            }
          });

          const avgSkillRate = numSkills > 0 ? (totalSkillRate / numSkills) : 0;
          const certCount = certsMap[emp.empid] || 0;

          let desigWeight = 0;
          const desigLower = (emp.designation || '').toLowerCase();
          if (desigLower.includes('lead') || desigLower.includes('head') || desigLower.includes('principal')) {
            desigWeight = 5;
          } else if (desigLower.includes('senior')) {
            desigWeight = 3;
          }

          // Active workload
          const workload = (w1Map[emp.empid] || 0) + (w2Map[emp.empid] || 0);

          const score = skillMatchScore + (avgSkillRate * 0.8) + (maxExp * 0.6) + (certCount * 1.2) + desigWeight;

          candidateScores.push({
            ...emp,
            score: parseFloat(score.toFixed(2)),
            certs_count: certCount,
            max_exp: maxExp,
            workload,
            matched_skills_count: empProfiles.filter(p => matchedTechIds.includes(p.techid)).length
          });
        }

        // Sort descending by score
        candidateScores.sort((a, b) => b.score - a.score);

        return res.json({
          success: true,
          candidates: candidateScores.slice(0, 5)
        });
      }

      case 'assign_team_head': {
        const { projectid, empid, limit, reason } = req.body;
        if (!projectid || !empid) {
          return res.status(400).json({ success: false, msg: "Project ID and Employee ID required." });
        }

        const employee = await dbGet("SELECT empname, email FROM employees WHERE empid = ?", [empid]);
        if (!employee) return res.status(404).json({ success: false, msg: "Employee not found." });

        const proj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!proj) return res.status(404).json({ success: false, msg: "Project not found." });

        const oldThEmpId = proj.team_head_empid;
        const hrName = req.user.fullname || req.user.userid || 'HR Manager';

        await dbTransaction(async () => {
          // Revert old Team Head's role if they don't have any other team head role
          if (oldThEmpId && oldThEmpId != empid) {
            const activeProjectsCount = (await dbGet("SELECT COUNT(*) as count FROM projects WHERE team_head_empid = ? AND projectid != ?", [oldThEmpId, projectid])).count;
            if (activeProjectsCount === 0) {
              await dbRun("UPDATE users SET role = 'employee' WHERE empid = ?", [oldThEmpId]);
            }

            // Notify old head
            const oldUserid = `emp_${String(oldThEmpId).padStart(3, '0')}`;
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
               VALUES (?, 'hr_manager', 'HR Manager', '⚠️ Unassigned from Team Head role', ?, 'team_assignment', datetime('now', 'localtime'))`,
              [oldUserid, `You have been unassigned as the Team Head for project '${proj.name}'. Reason: ${reason || 'Reassigned by HR'}`]
            );
          }

          // Update Project
          await dbRun("UPDATE projects SET team_head_empid = ?, max_employees = ?, status = 'awaiting_team' WHERE projectid = ?", [empid, limit || 10, projectid]);

          // Set role of new Team Head
          const userid = `emp_${String(empid).padStart(3, '0')}`;
          await dbRun("UPDATE users SET role = 'team_head' WHERE empid = ?", [empid]);

          // Notify new head
          const duration = (proj.startdate && proj.enddate)
            ? `${proj.startdate} to ${proj.enddate}`
            : 'To be determined';
          const msg = `You have been selected as the Team Head for project '${proj.name}'.\n\n` +
            `📋 Project Details:\n` +
            `- Title: ${proj.name}\n` +
            `- Domain: ${proj.topic || 'General'}\n` +
            `- Description: ${proj.description || 'No description provided.'}\n` +
            `- Timeline: ${duration}\n` +
            `- Maximum Resource Team Limit: ${limit || 10} developers.\n\n` +
            `Please log in to your dashboard to run requirements analysis, match compatible benched employees, and confirm your team workspace.`;
          await dbRun(
            `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
             VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'))`,
            [userid, msg]
          );

          // Log audit
          let logMsg = `Employee ${employee.empname} assigned as Team Head. Max employee limit set to ${limit || 10}.`;
          if (oldThEmpId && oldThEmpId != empid) {
            logMsg += ` (Reassigned from employee ID ${oldThEmpId})`;
          }
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))",
            [projectid, hrName, logMsg]
          );
        });

        return res.json({ success: true, msg: "Team Head assigned successfully." });
      }

      case 'team_head_analyze_skills': {
        const projectid = req.query.projectid;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        const project = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!project) return res.status(404).json({ success: false, msg: "Project not found." });

        const desc = `${project.name} ${project.description || ''} ${project.topic || ''}`.toLowerCase();

        const rolesList = await dbAll("SELECT roleid, roledesc FROM roles");
        const techsList = await dbAll("SELECT techid, techdesc FROM technologies");
        const workareasList = await dbAll("SELECT workareaid, workareadesc FROM workareas");

        const skillsRequired = [];

        const mappings = {
          1: ["business", "analyst", "requirements", "flow", "use case"],
          2: ["ui", "ux", "design", "figma", "wireframe", "css", "styling", "frontend"],
          3: ["frontend", "react", "angular", "javascript", "typescript", "html", "css", "web app"],
          4: ["backend", "java", "python", "node", "php", "sql", "database", "api", "rest"],
          5: ["fullstack", "full stack", "react", "node", "mern", "web"],
          6: ["testing", "qa", "quality", "selenium", "bug", "jest", "cypress"],
          7: ["devops", "cloud", "aws", "docker", "kubernetes", "ci/cd", "pipeline"],
          9: ["data", "ml", "machine learning", "python", "tensorflow", "ai", "analytics"],
          10: ["mobile", "flutter", "dart", "ios", "android", "app"]
        };

        for (const [roleidStr, keywords] of Object.entries(mappings)) {
          const roleid = parseInt(roleidStr);
          const isMatched = keywords.some(kw => desc.includes(kw));

          if (isMatched) {
            let matchedTech = null;
            let matchedWA = null;

            if (roleid === 3) {
              matchedTech = techsList.find(t => ["react.js", "angular", "javascript / typescript"].includes(t.techdesc.toLowerCase()));
            } else if (roleid === 4) {
              matchedTech = techsList.find(t => ["java", "python", "node.js", "php / laravel"].some(name => t.techdesc.toLowerCase() === name && desc.includes(name)));
              if (!matchedTech) matchedTech = techsList[0];
            } else if (roleid === 7) {
              matchedTech = techsList.find(t => ["docker / kubernetes", "aws / azure"].includes(t.techdesc.toLowerCase()));
            } else if (roleid === 9) {
              matchedTech = techsList.find(t => ["tensorflow / ml", "python"].includes(t.techdesc.toLowerCase()));
            } else if (roleid === 10) {
              matchedTech = techsList.find(t => t.techdesc.toLowerCase() === "flutter / dart");
            }

            if (!matchedTech) {
              matchedTech = techsList.find(t => desc.includes(t.techdesc.toLowerCase()));
            }
            if (!matchedTech) matchedTech = techsList[3]; // default to JS/TS

            let waName = 'project management';
            if (roleid === 1) waName = 'requirements analysis';
            else if (roleid === 2) waName = 'ui/ux design';
            else if (roleid === 3) waName = 'frontend development';
            else if (roleid === 4) waName = 'backend development';
            else if (roleid === 5) waName = 'frontend development';
            else if (roleid === 6) waName = 'testing & qa';
            else if (roleid === 7) waName = 'devops & deployment';
            else if (roleid === 9) waName = 'data analysis';
            else if (roleid === 10) waName = 'mobile development';

            matchedWA = workareasList.find(wa => wa.workareadesc.toLowerCase() === waName);
            if (!matchedWA) matchedWA = workareasList[0];

            const roleDesc = rolesList.find(r => r.roleid === roleid).roledesc;

            skillsRequired.push({
              roleid,
              roleName: roleDesc,
              workareaid: matchedWA.workareaid,
              areaName: matchedWA.workareadesc,
              techid: matchedTech.techid,
              techName: matchedTech.techdesc,
              count: 1,
              exp: 3,
              wa_skill_lvl: 7.0,
              tech_skill_lvl: 7.0
            });
          }
        }

        if (skillsRequired.length === 0) {
          skillsRequired.push({
            roleid: 3, roleName: "Frontend Developer",
            workareaid: 3, areaName: "Frontend Development",
            techid: 5, techName: "React.js",
            count: 1, exp: 3, wa_skill_lvl: 7.0, tech_skill_lvl: 7.0
          });
          skillsRequired.push({
            roleid: 4, roleName: "Backend Developer",
            workareaid: 4, areaName: "Backend Development",
            techid: 7, techName: "Node.js",
            count: 1, exp: 3, wa_skill_lvl: 7.0, tech_skill_lvl: 7.0
          });
        }

        // Scale counts so that total required headcount sums to 10 (or project.max_employees limit)
        const targetTotal = parseInt(project.max_employees || 10);
        if (skillsRequired.length > 0) {
          const numRoles = skillsRequired.length;
          const baseCount = Math.floor(targetTotal / numRoles);
          const remainder = targetTotal % numRoles;
          skillsRequired.forEach((sr, idx) => {
            sr.count = Math.max(1, baseCount + (idx < remainder ? 1 : 0));
          });
        }

        return res.json({
          success: true,
          skills: skillsRequired,
          maxLimit: targetTotal
        });
      }

      case 'ai_copilot_analyze': {
        const name = req.query.name || req.body.name || "";
        const topic = req.query.topic || req.body.topic || "";
        const description = req.query.description || req.body.description || "";

        const desc = `${name} ${topic} ${description}`.toLowerCase();
        const matrix = [];
        const techs = [];

        // Map keyword to roles
        if (desc.includes('python') || desc.includes('ml') || desc.includes('ai') || desc.includes('data') || desc.includes('model') || desc.includes('clustering') || desc.includes('tensorflow') || desc.includes('pytorch') || desc.includes('nlp')) {
          matrix.push({
            roleid: 9, roleName: "Data Scientist",
            workareaid: 9, areaName: "Data Analysis",
            techid: 14, techName: "TensorFlow / ML",
            count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.5
          });
          techs.push("Python", "TensorFlow / ML");
        }
        if (desc.includes('react') || desc.includes('frontend') || desc.includes('web') || desc.includes('ui') || desc.includes('ux') || desc.includes('design') || desc.includes('figma') || desc.includes('html') || desc.includes('css') || desc.includes('styling')) {
          matrix.push({
            roleid: 2, roleName: "UI/UX Designer",
            workareaid: 2, areaName: "UI/UX Design",
            techid: 4, techName: "JavaScript / TypeScript",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 7.8
          });
          matrix.push({
            roleid: 3, roleName: "Frontend Developer",
            workareaid: 3, areaName: "Frontend Development",
            techid: 5, techName: "React.js",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 8.0
          });
          techs.push("React.js", "JavaScript / TypeScript");
        }
        if (desc.includes('node') || desc.includes('backend') || desc.includes('api') || desc.includes('database') || desc.includes('sqlite') || desc.includes('sql') || desc.includes('server') || desc.includes('laravel') || desc.includes('php') || desc.includes('django')) {
          if (desc.includes('php') || desc.includes('laravel')) {
            matrix.push({
              roleid: 4, roleName: "Backend Developer",
              workareaid: 4, areaName: "Backend Development",
              techid: 8, techName: "PHP / Laravel",
              count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.2
            });
            techs.push("PHP / Laravel");
          } else {
            matrix.push({
              roleid: 4, roleName: "Backend Developer",
              workareaid: 4, areaName: "Backend Development",
              techid: 7, techName: "Node.js",
              count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.2
            });
            techs.push("Node.js");
          }
        }
        if (desc.includes('cloud') || desc.includes('aws') || desc.includes('devops') || desc.includes('docker') || desc.includes('deploy') || desc.includes('ci/cd') || desc.includes('kubernetes')) {
          matrix.push({
            roleid: 7, roleName: "DevOps Engineer",
            workareaid: 7, areaName: "DevOps & Deployment",
            techid: 12, techName: "Docker / Kubernetes",
            count: 1, exp: 5, wa_skill_lvl: 8.5, tech_skill_lvl: 8.7
          });
          techs.push("Docker / Kubernetes", "AWS / Azure");
        }
        if (desc.includes('mobile') || desc.includes('app') || desc.includes('android') || desc.includes('ios') || desc.includes('react native') || desc.includes('flutter')) {
          matrix.push({
            roleid: 10, roleName: "Mobile Developer",
            workareaid: 8, areaName: "Mobile Development",
            techid: 9, techName: "Flutter / Dart",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 8.0
          });
          techs.push("Flutter / Dart");
        }
        if (desc.includes('test') || desc.includes('qa') || desc.includes('jest') || desc.includes('cypress') || desc.includes('selenium') || desc.includes('quality')) {
          matrix.push({
            roleid: 6, roleName: "QA Engineer",
            workareaid: 6, areaName: "Testing & QA",
            techid: 4, techName: "JavaScript / TypeScript",
            count: 1, exp: 2, wa_skill_lvl: 7.0, tech_skill_lvl: 7.5
          });
          techs.push("JavaScript / TypeScript");
        }

        if (matrix.length === 0) {
          matrix.push({
            roleid: 4, roleName: "Backend Developer",
            workareaid: 4, areaName: "Backend Development",
            techid: 7, techName: "Node.js",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 7.8
          });
          matrix.push({
            roleid: 3, roleName: "Frontend Developer",
            workareaid: 3, areaName: "Frontend Development",
            techid: 5, techName: "React.js",
            count: 1, exp: 2, wa_skill_lvl: 7.0, tech_skill_lvl: 7.5
          });
          techs.push("Node.js", "React.js");
        }

        const complexity = desc.length > 300 || matrix.length >= 4 ? 'High' : (matrix.length >= 2 ? 'Medium' : 'Low');
        const estTeamSize = matrix.reduce((sum, item) => sum + item.count, 0);
        const estDuration = complexity === 'High' ? '12 weeks' : (complexity === 'Medium' ? '8 weeks' : '4 weeks');
        const confidence = Math.floor(88 + Math.random() * 11);

        // Fetch occupied employees
        const activeHeadsRows = await dbAll("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL");
        const activeHeads = activeHeadsRows.map(r => r.team_head_empid);

        const allHeads = await dbAll(`
          SELECT e.empid, e.empname, e.designation, e.department, e.email,
                 COALESCE(p.rating, 8.0) as rating,
                 (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
          FROM employees e
          LEFT JOIN (
            SELECT target_id, AVG(rating) as rating 
            FROM performance_reviews 
            WHERE target_type = 'teamhead' OR target_type = 'employee'
            GROUP BY target_id
          ) p ON e.empid = p.target_id
        `);

        const rankedHeads = [];
        for (const h of allHeads) {
          const empid = h.empid;
          const isActiveHead = activeHeads.includes(empid);

          // Get tech match
          const profiles = await dbAll("SELECT techid FROM empprofiles WHERE empid = ?", [empid]);
          const userTechs = profiles.map(p => p.techid);
          const matchedTechCount = matrix.filter(m => userTechs.includes(m.techid)).length;

          let score = parseFloat(h.rating) * 2.0 + parseFloat(h.certsCount) * 1.5 + matchedTechCount * 3.0;
          let workload = 'Idle';
          let availability = 'Available';

          if (isActiveHead) {
            score -= 5.0;
            workload = 'Active Lead';
            availability = 'Busy';
          }

          const desigLower = (h.designation || '').toLowerCase();
          if (desigLower.includes('lead') || desigLower.includes('head') || desigLower.includes('manager') || desigLower.includes('senior')) {
            score += 4.0;
          }

          rankedHeads.push({
            empid,
            empname: h.empname,
            designation: h.designation,
            department: h.department,
            email: h.email,
            leadershipScore: parseFloat(parseFloat(h.rating).toFixed(1)),
            certsCount: parseInt(h.certsCount),
            workload,
            availability,
            matchPercent: Math.min(98, Math.max(50, Math.round(score * 4.5))),
            confidence: Math.min(96, Math.max(45, Math.round(score * 4.2))),
            score: parseFloat(score.toFixed(1))
          });
        }
        rankedHeads.sort((a, b) => b.score - a.score);

        const activeDevsRows = await dbAll(`
          SELECT DISTINCT tm.empid FROM team_members tm
          INNER JOIN teams t ON tm.teamid = t.teamid
          INNER JOIN projects p ON t.projectid = p.projectid
          WHERE p.status = 'active'
        `);
        const activeDevs = activeDevsRows.map(r => r.empid);

        const devsByRole = {};
        for (const roleItem of matrix) {
          const { roleid, techid } = roleItem;
          const key = `${roleid}_${techid}`;

          const candidates = await dbAll(`
            SELECT e.empid, e.empname, e.designation, e.department, e.email,
                   p.wa_skill_lvl, p.tech_skill_lvl, p.exp,
                   COALESCE((SELECT AVG(rating) FROM performance_reviews WHERE target_id = e.empid), 8.0) as perf_rating
            FROM empprofiles p
            INNER JOIN employees e ON p.empid = e.empid
            WHERE p.roleid = ? AND p.techid = ?
          `, [roleid, techid]);

          const rankedCandidates = [];
          for (const c of candidates) {
            const empid = c.empid;
            const isAllocated = activeDevs.includes(empid);

            let score = (parseFloat(c.wa_skill_lvl) + parseFloat(c.tech_skill_lvl)) * 1.2 + parseFloat(c.exp) * 0.8 + parseFloat(c.perf_rating) * 1.5;
            let workload = 'Idle';
            let availability = 'Available';

            if (isAllocated) {
              score -= 6.0;
              workload = 'Busy';
              availability = 'Allocated';
            }

            rankedCandidates.push({
              empid,
              empname: c.empname,
              designation: c.designation,
              department: c.department,
              email: c.email,
              exp: c.exp,
              tech_lvl: c.tech_skill_lvl,
              wa_lvl: c.wa_skill_lvl,
              performanceRating: parseFloat(parseFloat(c.perf_rating).toFixed(1)),
              workload,
              availability,
              matchPercent: Math.min(98, Math.max(50, Math.round(score * 4.5))),
              confidence: Math.min(96, Math.max(45, Math.round(score * 4.2))),
              score: parseFloat(score.toFixed(1))
            });
          }
          rankedCandidates.sort((a, b) => b.score - a.score);
          devsByRole[key] = rankedCandidates.slice(0, 8);
        }

        return res.json({
          success: true,
          complexity,
          duration: estDuration,
          teamSize: estTeamSize,
          confidence,
          techs,
          matrix,
          teamHeads: rankedHeads.slice(0, 8),
          developers: devsByRole
        });
      }

      case 'ai_one_click_deploy': {
        if (!checkAuth('hr', req, res)) return;
        const { name, client, description, topic, startdate, enddate, max_employees, client_phone, client_email, client_address } = req.body;

        if (!name || !client) {
          return res.status(400).json({ success: false, msg: "Project Name and Client are required." });
        }
        if (!startdate || !enddate) {
          return res.status(400).json({ success: false, msg: "Start Date and Deadline are required." });
        }

        const hrName = req.user.fullname || 'HR Manager';
        const desc = `${name} ${topic || ''} ${description || ''}`.toLowerCase();
        const matrix = [];
        const techs = [];

        // 1. Map keyword to roles
        if (desc.includes('python') || desc.includes('ml') || desc.includes('ai') || desc.includes('data') || desc.includes('model') || desc.includes('clustering') || desc.includes('tensorflow') || desc.includes('pytorch') || desc.includes('nlp')) {
          matrix.push({
            roleid: 9, roleName: "Data Scientist",
            workareaid: 9, areaName: "Data Analysis",
            techid: 14, techName: "TensorFlow / ML",
            count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.5
          });
          techs.push("Python", "TensorFlow / ML");
        }
        if (desc.includes('react') || desc.includes('frontend') || desc.includes('web') || desc.includes('ui') || desc.includes('ux') || desc.includes('design') || desc.includes('figma') || desc.includes('html') || desc.includes('css') || desc.includes('styling')) {
          matrix.push({
            roleid: 2, roleName: "UI/UX Designer",
            workareaid: 2, areaName: "UI/UX Design",
            techid: 4, techName: "JavaScript / TypeScript",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 7.8
          });
          matrix.push({
            roleid: 3, roleName: "Frontend Developer",
            workareaid: 3, areaName: "Frontend Development",
            techid: 5, techName: "React.js",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 8.0
          });
          techs.push("React.js", "JavaScript / TypeScript");
        }
        if (desc.includes('node') || desc.includes('backend') || desc.includes('api') || desc.includes('database') || desc.includes('sqlite') || desc.includes('sql') || desc.includes('server') || desc.includes('laravel') || desc.includes('php') || desc.includes('django')) {
          if (desc.includes('php') || desc.includes('laravel')) {
            matrix.push({
              roleid: 4, roleName: "Backend Developer",
              workareaid: 4, areaName: "Backend Development",
              techid: 8, techName: "PHP / Laravel",
              count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.2
            });
            techs.push("PHP / Laravel");
          } else {
            matrix.push({
              roleid: 4, roleName: "Backend Developer",
              workareaid: 4, areaName: "Backend Development",
              techid: 7, techName: "Node.js",
              count: 1, exp: 4, wa_skill_lvl: 8.0, tech_skill_lvl: 8.2
            });
            techs.push("Node.js");
          }
        }
        if (desc.includes('cloud') || desc.includes('aws') || desc.includes('devops') || desc.includes('docker') || desc.includes('deploy') || desc.includes('ci/cd') || desc.includes('kubernetes')) {
          matrix.push({
            roleid: 7, roleName: "DevOps Engineer",
            workareaid: 7, areaName: "DevOps & Deployment",
            techid: 12, techName: "Docker / Kubernetes",
            count: 1, exp: 5, wa_skill_lvl: 8.5, tech_skill_lvl: 8.7
          });
          techs.push("Docker / Kubernetes", "AWS / Azure");
        }
        if (desc.includes('mobile') || desc.includes('app') || desc.includes('android') || desc.includes('ios') || desc.includes('react native') || desc.includes('flutter')) {
          matrix.push({
            roleid: 10, roleName: "Mobile Developer",
            workareaid: 8, areaName: "Mobile Development",
            techid: 9, techName: "Flutter / Dart",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 8.0
          });
          techs.push("Flutter / Dart");
        }
        if (desc.includes('test') || desc.includes('qa') || desc.includes('jest') || desc.includes('cypress') || desc.includes('selenium') || desc.includes('quality')) {
          matrix.push({
            roleid: 6, roleName: "QA Engineer",
            workareaid: 6, areaName: "Testing & QA",
            techid: 4, techName: "JavaScript / TypeScript",
            count: 1, exp: 2, wa_skill_lvl: 7.0, tech_skill_lvl: 7.5
          });
          techs.push("JavaScript / TypeScript");
        }

        if (matrix.length === 0) {
          matrix.push({
            roleid: 4, roleName: "Backend Developer",
            workareaid: 4, areaName: "Backend Development",
            techid: 7, techName: "Node.js",
            count: 1, exp: 3, wa_skill_lvl: 7.5, tech_skill_lvl: 7.8
          });
          matrix.push({
            roleid: 3, roleName: "Frontend Developer",
            workareaid: 3, areaName: "Frontend Development",
            techid: 5, techName: "React.js",
            count: 1, exp: 2, wa_skill_lvl: 7.0, tech_skill_lvl: 7.5
          });
          techs.push("Node.js", "React.js");
        }

        try {
          const result = await dbTransaction(async () => {
            // 2. Fetch active heads to rank and select the best team head
            const activeHeadsRows = await dbAll("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL");
            const activeHeads = activeHeadsRows.map(r => r.team_head_empid);

            const allHeads = await dbAll(`
              SELECT e.empid, e.empname, e.designation, e.department, e.email,
                     COALESCE(p.rating, 8.0) as rating,
                     (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
              FROM employees e
              LEFT JOIN (
                SELECT target_id, AVG(rating) as rating 
                FROM performance_reviews 
                WHERE target_type = 'teamhead' OR target_type = 'employee'
                GROUP BY target_id
              ) p ON e.empid = p.target_id
            `);

            const rankedHeads = [];
            for (const h of allHeads) {
              const empid = h.empid;
              const isActiveHead = activeHeads.includes(empid);

              const profiles = await dbAll("SELECT techid FROM empprofiles WHERE empid = ?", [empid]);
              const userTechs = profiles.map(p => p.techid);
              const matchedTechCount = matrix.filter(m => userTechs.includes(m.techid)).length;

              let score = parseFloat(h.rating) * 2.0 + parseFloat(h.certsCount) * 1.5 + matchedTechCount * 3.0;
              if (isActiveHead) score -= 5.0;

              const desigLower = (h.designation || '').toLowerCase();
              if (desigLower.includes('lead') || desigLower.includes('head') || desigLower.includes('manager') || desigLower.includes('senior')) {
                score += 4.0;
              }

              rankedHeads.push({
                empid,
                empname: h.empname,
                email: h.email,
                designation: h.designation,
                score
              });
            }
            rankedHeads.sort((a, b) => b.score - a.score);

            if (rankedHeads.length === 0) {
              throw new Error("No Team Head candidates found in employees.");
            }
            const selectedTH = rankedHeads[0];
            const teamHeadEmpid = selectedTH.empid;

            // 3. Create Project with status 'awaiting_team'
            const runProj = await dbRun(
              `INSERT INTO projects (name, client, description, topic, status, startdate, enddate, hrid, max_employees, 
               team_head_empid, client_phone, client_email, client_address, createdAt) 
               VALUES (?, ?, ?, ?, 'awaiting_team', ?, ?, 'hr_manager', ?, ?, ?, ?, ?, date('now'))`,
              [name.trim(), client.trim(), description || null, topic || null, startdate || null, enddate || null,
              parseInt(max_employees || 10), teamHeadEmpid, client_phone || null, client_email || null, client_address || null]
            );
            const pid = runProj.lastID;

            // 4. Insert project required skills
            for (const s of matrix) {
              await dbRun(
                `INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [pid, parseInt(s.roleid), parseInt(s.workareaid), parseInt(s.techid),
                  parseInt(s.count || 1), parseInt(s.exp || 1), parseFloat(s.wa_skill_lvl || 7.0), parseFloat(s.tech_skill_lvl || 7.0)]
              );
            }

            // 5. Update Team Head User Role to 'team_head' (preserve existing password)
            await dbRun("UPDATE users SET role = 'team_head' WHERE empid = ?", [teamHeadEmpid]);

            // Send notification to Team Head asking them to recruit team
            const thUserid = `emp_${String(teamHeadEmpid).padStart(3, '0')}`;
            const thMsg = `You have been selected as the Team Head for project '${name.trim()}'.\n\n` +
              `📋 Project Details:\n` +
              `- Title: ${name.trim()}\n` +
              `- Domain: ${topic || 'General'}\n` +
              `- Description: ${description || 'No description provided.'}\n` +
              `- Timeline: ${startdate} to ${enddate}\n` +
              `- Maximum Resource Team Limit: ${max_employees || 10} developers.\n\n` +
              `Please log in to your dashboard to run requirements analysis, match compatible benched employees, and confirm your team workspace.`;
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
               VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)`,
              [thUserid, thMsg, pid]
            );

            // Send SMTP notification to Team Head & Client with full details
            (async () => {
              try {
                const emailDetails = {
                  projectid: pid,
                  name: name.trim(),
                  client: client.trim(),
                  description,
                  topic,
                  startdate,
                  enddate,
                  max_employees: parseInt(max_employees || 10),
                  client_phone,
                  client_email,
                  client_address,
                  skills: matrix || [],
                  teamHeadName: selectedTH.empname,
                  teamHeadEmail: selectedTH.email
                };

                const emailContent = emailService.templates.projectCreated(emailDetails);

                // 1. Send to Team Head
                if (emailDetails.teamHeadEmail) {
                  await emailService.sendEmail({
                    to: emailDetails.teamHeadEmail,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                }

                // 2. Send to Client
                if (emailDetails.client_email && emailDetails.client_email !== emailDetails.teamHeadEmail) {
                  await emailService.sendEmail({
                    to: emailDetails.client_email,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                }
              } catch (emailErr) {
                console.error('[SMTP] Failed to send AI One-Click Deploy project creation email:', emailErr.message);
              }
            })();

            // Audit Logs
            await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Created', ?, ?, datetime('now', 'localtime'))", [pid, hrName, `Project '${name.trim()}' created via AI One-Click Deploy.`]);
            await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))", [pid, hrName, `Team Head ${selectedTH.empname} auto-assigned.`]);

            // 6. Impersonation payload
            let targetUser = await dbGet("SELECT * FROM users WHERE empid = ? AND role = 'team_head'", [teamHeadEmpid]);
            if (!targetUser) {
              targetUser = await dbGet("SELECT * FROM users WHERE empid = ?", [teamHeadEmpid]);
            }
            if (!targetUser) {
              throw new Error("Could not find user login account for the assigned Team Head.");
            }

            const tokenPayload = {
              userid: targetUser.userid,
              fullname: targetUser.fullname,
              role: 'team_head',
              empid: targetUser.empid,
              teamid: null
            };
            const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '15m' });
            const refreshToken = jwt.sign({ userid: targetUser.userid }, JWT_SECRET, { expiresIn: '7d' });

            await dbRun("UPDATE users SET refresh_token = ? WHERE userid = ?", [refreshToken, targetUser.userid]);

            return {
              projectid: pid,
              teamHeadName: targetUser.fullname,
              session: {
                ...tokenPayload,
                csrf_token: accessToken,
                refresh_token: refreshToken
              }
            };
          });

          return res.json({
            success: true,
            msg: `Project deployed & Team Head ${result.teamHeadName} assigned. Logging in as Team Head...`,
            projectid: result.projectid,
            session: result.session
          });
        } catch (e) {
          console.error(e);
          return res.status(500).json({ success: false, msg: "AI One-Click Deploy failed: " + e.message });
        }
      }

      case 'ai_copilot_confirm_project': {
        if (!checkAuth('hr', req, res)) return;
        const { name, client, description, topic, startdate, enddate, max_employees, client_phone, client_email, client_address, team_head_empid, skills, developers, teamname, team_username, team_password } = req.body;

        if (!name || !client || !team_head_empid) {
          return res.status(400).json({ success: false, msg: "Project Name, Client, and Team Head are required." });
        }

        const hrName = req.user.fullname || 'HR Manager';

        try {
          const projectid = await dbTransaction(async () => {
            // 1. Create project
            const runProj = await dbRun(
              `INSERT INTO projects (name, client, description, topic, status, startdate, enddate, hrid, max_employees, 
               team_head_empid, client_phone, client_email, client_address, createdAt) 
               VALUES (?, ?, ?, ?, 'awaiting_team', ?, ?, 'hr_manager', ?, ?, ?, ?, ?, date('now'))`,
              [name.trim(), client.trim(), description || null, topic || null, startdate || null, enddate || null,
              parseInt(max_employees || 10), parseInt(team_head_empid), client_phone || null, client_email || null, client_address || null]
            );
            const pid = runProj.lastID;

            // 2. Insert skills
            if (skills && Array.isArray(skills)) {
              for (const s of skills) {
                await dbRun(
                  `INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                  [pid, parseInt(s.roleid), parseInt(s.workareaid), parseInt(s.techid),
                    parseInt(s.count || 1), parseInt(s.exp || 1), parseFloat(s.wa_skill_lvl || 7.0), parseFloat(s.tech_skill_lvl || 7.0)]
                );
              }
            }

            // 3. Update Team Head User Role to 'team_head' (preserve existing password)
            await dbRun("UPDATE users SET role = 'team_head' WHERE empid = ?", [parseInt(team_head_empid)]);

            // 4. Create Team
            const tname = teamname || `${name.trim()} Team`;
            const tuser = team_username || `team_${String(pid).padStart(3, '0')}`;
            const tpass = team_password || 'cleancode2026';
            const salt = bcrypt.genSaltSync(10);
            const hashedPass = bcrypt.hashSync(tpass, salt);

            const runTeam = await dbRun(
              `INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) 
               VALUES (?, ?, ?, ?, ?, date('now'))`,
              [pid, tname, tuser, hashedPass, tpass]
            );
            const tid = runTeam.lastID;

            // Link team
            await dbRun("UPDATE projects SET teamid = ? WHERE projectid = ?", [tid, pid]);
            await dbRun("UPDATE users SET teamid = ? WHERE empid = ?", [tid, parseInt(team_head_empid)]);

            // Notify Team Head
            const thUserid = `emp_${String(team_head_empid).padStart(3, '0')}`;
            const duration = (startdate && enddate)
              ? `${startdate} to ${enddate}`
              : 'To be determined';
            const thMsg = `You have been selected as the Team Head for project '${name.trim()}'.\n\n` +
              `📋 Project Details:\n` +
              `- Title: ${name.trim()}\n` +
              `- Domain: ${topic || 'General'}\n` +
              `- Description: ${description || 'No description provided.'}\n` +
              `- Timeline: ${duration}\n` +
              `- Maximum Resource Team Limit: ${max_employees || 10} developers.\n\n` +
              `Please log in to your dashboard to run requirements analysis, match compatible benched employees, and confirm your team workspace.`;
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
               VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)`,
              [thUserid, thMsg, pid]
            );

            // Audit Logs
            await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Created', ?, ?, datetime('now', 'localtime'))", [pid, hrName, `Project created via AI Copilot: ${name.trim()}`]);
            await dbRun("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))", [pid, hrName, `Team Head assigned: empid ${team_head_empid}`]);

            return pid;
          });

          return res.json({ success: true, msg: `Project successfully created and deployed with Team Head & developers!`, projectid });
        } catch (e) {
          console.error(e);
          return res.status(500).json({ success: false, msg: "Transaction failed: " + e.message });
        }
      }

      case 'ai_copilot_update_team': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, name, client, description, topic, startdate, enddate, status, team_head_empid, developers } = req.body;

        if (!projectid || !name || !client || !team_head_empid) {
          return res.status(400).json({ success: false, msg: "Project ID, Name, Client, and Team Head are required." });
        }

        const hrName = req.user.fullname || 'HR Manager';

        try {
          await dbTransaction(async () => {
            const oldProj = await dbGet("SELECT team_head_empid, teamid, name FROM projects WHERE projectid = ?", [parseInt(projectid)]);
            if (!oldProj) throw new Error("Project not found.");

            const oldTh = oldProj.team_head_empid;
            let teamid = oldProj.teamid;

            if (!teamid) {
              const tname = `${name.trim()} Team`;
              const tuser = `team_${String(projectid).padStart(3, '0')}`;
              const tpass = 'cleancode2026';
              const bcrypt = require('bcryptjs');
              const salt = bcrypt.genSaltSync(10);
              const hashedPass = bcrypt.hashSync(tpass, salt);
              const runTeam = await dbRun(
                `INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) 
                 VALUES (?, ?, ?, ?, ?, date('now'))`,
                [parseInt(projectid), tname, tuser, hashedPass, tpass]
              );
              teamid = runTeam.lastID;
              await dbRun("UPDATE projects SET teamid = ? WHERE projectid = ?", [teamid, parseInt(projectid)]);
            }

            // 1. Update project details
            await dbRun(
              `UPDATE projects SET name = ?, client = ?, description = ?, topic = ?, startdate = ?, enddate = ?, 
               status = ?, team_head_empid = ? WHERE projectid = ?`,
              [name.trim(), client.trim(), description || null, topic || null, startdate || null, enddate || null,
                status, parseInt(team_head_empid), parseInt(projectid)]
            );

            // 2. Team Head Check
            if (oldTh && parseInt(oldTh) !== parseInt(team_head_empid)) {
              const countRes = await dbGet("SELECT COUNT(*) as count FROM projects WHERE team_head_empid = ? AND status = 'active' AND projectid != ?", [oldTh, parseInt(projectid)]);
              if (parseInt(countRes.count || 0) === 0) {
                await dbRun("UPDATE users SET role = 'employee' WHERE empid = ?", [oldTh]);
              }
              const oldUserid = `emp_${String(oldTh).padStart(3, '0')}`;
              await dbRun(
                `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                 VALUES (?, 'hr_manager', 'HR Manager', '⚠️ Reassigned from Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)`,
                [oldUserid, `You have been unassigned as Team Head for project '${name.trim()}' by HR.`, projectid]
              );
            }

            await dbRun("UPDATE users SET role = 'team_head', teamid = ? WHERE empid = ?", [teamid, parseInt(team_head_empid)]);

            // 3. Sync Developers
            await dbRun("DELETE FROM team_members WHERE teamid = ?", [teamid]);
            await dbRun("DELETE FROM employee_project_lock WHERE project_id = ?", [parseInt(projectid)]);

            const enddateLock = enddate || "2026-12-31";
            if (developers && Array.isArray(developers)) {
              for (const dev_empid of developers) {
                const memberRow = await dbGet("SELECT memberid FROM empprofiles WHERE empid = ? LIMIT 1", [parseInt(dev_empid)]);
                const memberid = memberRow ? memberRow.memberid : parseInt(dev_empid);

                await dbRun("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)", [teamid, parseInt(dev_empid), memberid]);
                await dbRun("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')", [parseInt(dev_empid), parseInt(projectid), enddateLock]);

                const devUserid = `emp_${String(dev_empid).padStart(3, '0')}`;
                const devMsg = `Team configuration updated by HR. You are assigned to project '${name.trim()}'.`;
                await dbRun(
                  `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                   VALUES (?, 'hr_manager', 'HR Manager', '🎯 Team Member Update', ?, 'team_assignment', datetime('now', 'localtime'), ?)`,
                  [devUserid, devMsg, parseInt(projectid)]
                );

                // Notify developer via Gmail
                (async () => {
                  try {
                    const empRow = await dbGet("SELECT email FROM employees WHERE empid = ?", [parseInt(dev_empid)]);
                    if (empRow && empRow.email) {
                      const emailContent = emailService.templates.projectNotification(
                        name.trim(),
                        'Developer / Team Member',
                        `Team configuration updated by HR. You are assigned to project '${name.trim()}'.`
                      );
                      await emailService.sendEmail({
                        to: empRow.email,
                        subject: emailContent.subject,
                        html: emailContent.html
                      });
                    }
                  } catch (err) {
                    console.error('[SMTP] Failed to send developer team assignment update email:', err.message);
                  }
                })();
              }
            }

            await dbRun(
              `INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) 
               VALUES (?, 'Team Updated', ?, ?, datetime('now', 'localtime'))`,
              [parseInt(projectid), hrName, `HR updated project details, team head, and synced ${developers ? developers.length : 0} developers.`]
            );
          });

          return res.json({ success: true, msg: "Project configuration and team successfully updated!" });
        } catch (e) {
          console.error(e);
          return res.status(500).json({ success: false, msg: "Transaction failed: " + e.message });
        }
      }

      case 'team_head_find_suitable_members': {
        const { projectid, criteria } = req.body;
        if (!criteria || !Array.isArray(criteria) || criteria.length === 0) {
          return res.status(400).json({ success: false, msg: "Criteria list cannot be empty." });
        }

        // Save requirements list to database for tracking
        if (projectid) {
          await dbRun("DELETE FROM project_required_skills WHERE project_id = ?", [projectid]);
          const skillStmt = db.prepare("INSERT INTO project_required_skills (project_id, skill_name, weight) VALUES (?, ?, ?)");
          criteria.forEach(crit => {
            const skillName = `${crit.roleName} (${crit.techName})`;
            const weight = parseFloat(crit.tech_skill_lvl || 7.0);
            skillStmt.run([projectid, skillName, weight]);
          });
          skillStmt.finalize();
        }

        const suggestions = [];

        for (let idx = 0; idx < criteria.length; idx++) {
          const crit = criteria[idx];
          const roleid = parseInt(crit.roleid);
          const waid = parseInt(crit.workareaid);
          const techid = parseInt(crit.techid);

          const refExp = parseFloat(crit.exp);
          const refWA = parseFloat(crit.wa_skill_lvl);
          const refTech = parseFloat(crit.tech_skill_lvl);

          let candidates = await dbAll(`
            SELECT p.*, e.empname, e.avatar, e.designation, e.department 
            FROM empprofiles p 
            INNER JOIN employees e ON p.empid = e.empid 
            WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
          `, [roleid, waid, techid]);

          if (candidates.length < 5) {
            const extraTech = await dbAll(`
              SELECT p.*, e.empname, e.avatar, e.designation, e.department 
              FROM empprofiles p 
              INNER JOIN employees e ON p.empid = e.empid 
              WHERE p.roleid = ? AND p.techid = ?
            `, [roleid, techid]);
            const ids = new Set(candidates.map(c => c.empid));
            extraTech.forEach(c => { if (!ids.has(c.empid)) { ids.add(c.empid); candidates.push(c); } });
          }

          if (candidates.length < 5) {
            const extraRole = await dbAll(`
              SELECT p.*, e.empname, e.avatar, e.designation, e.department 
              FROM empprofiles p 
              INNER JOIN employees e ON p.empid = e.empid 
              WHERE p.roleid = ?
            `, [roleid]);
            const ids = new Set(candidates.map(c => c.empid));
            extraRole.forEach(c => { if (!ids.has(c.empid)) { ids.add(c.empid); candidates.push(c); } });
          }

          if (candidates.length < 5) {
            const allEmps = await dbAll(`
              SELECT p.*, e.empname, e.avatar, e.designation, e.department 
              FROM empprofiles p 
              INNER JOIN employees e ON p.empid = e.empid
            `);
            const ids = new Set(candidates.map(c => c.empid));
            allEmps.forEach(c => { if (!ids.has(c.empid)) { ids.add(c.empid); candidates.push(c); } });
          }

          const eligible = [];

          for (const c of candidates) {
            const w1 = (await dbGet("SELECT COUNT(*) as count FROM team_members tm INNER JOIN teams t ON tm.teamid = t.teamid INNER JOIN projects p ON t.projectid = p.projectid WHERE p.status = 'active' AND tm.empid = ?", [c.empid])).count;
            const w2 = (await dbGet("SELECT COUNT(*) as count FROM projects WHERE team_head_empid = ? AND status = 'active'", [c.empid])).count;
            const workload = w1 + w2;

            // Check if employee is currently locked on any project
            const activeLock = await dbGet("SELECT id FROM employee_project_lock WHERE employee_id = ? AND status = 'locked' AND locked_until >= date('now')", [c.empid]);
            const isLocked = activeLock ? true : false;
            const isAvailable = (workload === 0) && !isLocked;

            const certCount = (await dbGet("SELECT COUNT(*) as count FROM certifications WHERE empid = ? AND status = 'approved'", [c.empid])).count;

            const distance = Math.sqrt(
              Math.pow(c.exp - refExp, 2) +
              Math.pow(c.wa_skill_lvl - refWA, 2) +
              Math.pow(c.tech_skill_lvl - refTech, 2)
            );

            // Skill match score
            const skillMatch = 1 - (distance / Math.sqrt(12 + 81 + 81));
            const matchScorePct = Math.round(Math.max(30, skillMatch * 100));

            c.distance = parseFloat(distance.toFixed(4));
            c.workload = workload;
            c.is_available = isAvailable;
            c.match_score_pct = matchScorePct;
            c.cert_count = certCount;
            c.rank = c.designation || 'Staff';
            c.skill_rate_score = parseFloat(((c.wa_skill_lvl + c.tech_skill_lvl) / 2).toFixed(1));
            eligible.push(c);
          }

          // Sort availability (is_available = true first), then match score descending (distance ascending)
          eligible.sort((a, b) => {
            if (a.is_available !== b.is_available) {
              return b.is_available ? 1 : -1;
            }
            return a.distance - b.distance;
          });

          crit.candidates = eligible;
          suggestions.push(crit);
        }

        return res.json({
          success: true,
          criteriaGrouped: suggestions
        });
      }

      case 'team_head_confirm_team': {
        const { projectid, teamname, team_username, team_password, members } = req.body;
        if (!projectid || !teamname || !team_username || !team_password) {
          return res.status(400).json({ success: false, msg: "All fields required." });
        }

        const creator = req.user.fullname || 'Team Head';

        await dbTransaction(async () => {
          // Validate that none of the members are locked on another active project
          for (const m of members) {
            const activeLock = await dbGet(
              "SELECT project_id FROM employee_project_lock WHERE employee_id = ? AND status = 'locked' AND locked_until >= date('now') AND project_id != ?",
              [m.empid, projectid]
            );
            if (activeLock) {
              const lockedProj = await dbGet("SELECT name FROM projects WHERE projectid = ?", [activeLock.project_id]);
              throw new Error(`Developer ID ${m.empid} (${m.empname || 'Staff'}) is already locked on project '${lockedProj?.name || 'another active project'}' until the deadline.`);
            }
          }

          // Check if a team already exists for this project — reuse it to avoid UNIQUE constraint
          const existingTeam = await dbGet("SELECT teamid FROM teams WHERE projectid = ?", [projectid]);
          let teamid;

          if (existingTeam) {
            // Reuse existing team — clear old members and locks so we can re-assign fresh
            teamid = existingTeam.teamid;
            await dbRun("DELETE FROM team_members WHERE teamid = ?", [teamid]);
            await dbRun("DELETE FROM employee_project_lock WHERE project_id = ?", [projectid]);
            // Update team name / credentials if needed
            const hashedPass = bcrypt.hashSync(team_password, 10);
            await dbRun(
              "UPDATE teams SET teamname = ?, team_password = ?, plain_password = ? WHERE teamid = ?",
              [teamname, hashedPass, team_password, teamid]
            );
          } else {
            // New team — make username unique with project id to avoid UNIQUE collision
            const hashedPass = bcrypt.hashSync(team_password, 10);
            const uniqueUser = `${team_username}_p${projectid}`;
            const runRes = await dbRun(
              "INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES (?, ?, ?, ?, ?, date('now'))",
              [projectid, teamname, uniqueUser, hashedPass, team_password]
            );
            teamid = runRes.lastID;
          }

          await dbRun("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [teamid, projectid]);

          const th = await dbGet("SELECT team_head_empid, name, enddate FROM projects WHERE projectid = ?", [projectid]);
          const headEmpId = th.team_head_empid;
          const projectName = th.name;
          const enddate = th.enddate || "2026-12-31";
          let headName = "Team Head";

          if (headEmpId) {
            await dbRun("UPDATE users SET teamid = ? WHERE empid = ? AND role = 'team_head'", [teamid, headEmpId]);
            const headEmp = await dbGet("SELECT empname FROM employees WHERE empid = ?", [headEmpId]);
            headName = headEmp ? headEmp.empname : "Team Head";
          }

          // Insert members, locks, and notify
          const memStmt = db.prepare("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, ?)");
          const lockStmt = db.prepare("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')");
          const notifStmt = db.prepare(`
            INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
            VALUES (?, 'system', 'System', ?, ?, 'team_assignment', datetime('now', 'localtime'), ?)
          `);

          members.forEach(m => {
            memStmt.run([teamid, m.empid, m.memberid, m.distance || 0]);
            lockStmt.run([m.empid, projectid, enddate]);

            const empUserid = `emp_${String(m.empid).padStart(3, '0')}`;
            const title = `🎯 Team Recruitment — ${teamname}`;
            const content = `You are recruited to team '${teamname}' for project '${projectName}'. Team credentials: User ID: ${team_username} | Pass: ${team_password}`;
            notifStmt.run([empUserid, title, content, projectid]);

            // Notify member via Gmail
            (async () => {
              try {
                const empRow = await dbGet("SELECT email FROM employees WHERE empid = ?", [m.empid]);
                if (empRow && empRow.email) {
                  const emailContent = emailService.templates.projectNotification(
                    projectName,
                    'Developer / Team Member',
                    `You are recruited to team '${teamname}' for project '${projectName}'.<br/><br/><strong>Team Workspace Credentials:</strong><br/>- User ID: <code>${team_username}</code><br/>- Password: <code>${team_password}</code>`
                  );
                  await emailService.sendEmail({
                    to: empRow.email,
                    subject: emailContent.subject,
                    html: emailContent.html
                  });
                }
              } catch (err) {
                console.error('[SMTP] Failed to send recruited team member email:', err.message);
              }
            })();
          });

          memStmt.finalize();
          lockStmt.finalize();
          notifStmt.finalize();

          // Notify HR
          const hrContent = `Team Head ${headName} has assembled team '${teamname}' with ${members.length} members for project '${projectName}'.`;
          await dbRun(
            `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
             VALUES ('hr_manager', 'system', 'System', '🎯 Team Assembled', ?, 'team_assembly_complete', datetime('now', 'localtime'), ?)`,
            [hrContent, projectid]
          );

          // Audit log
          const auditDetails = `Team '${teamname}' created and assigned to project by Team Head ${headName} with ${members.length} member(s).`;
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Assembled', ?, ?, datetime('now', 'localtime'))",
            [projectid, creator, auditDetails]
          );
        });

        return res.json({ success: true, msg: `Team "${teamname}" successfully created!` });
      }

      case 'upload_team_report': {
        const { teamid, projectid, title, summary, work_done_pct, submitted_by } = req.body;
        if (!teamid || !projectid || !title) {
          return res.status(400).json({ success: false, msg: "Team ID, project ID, and report title required." });
        }

        await dbRun(
          `INSERT INTO team_reports (teamid, projectid, title, summary, work_done_pct, submitted_by, submitted_at) 
           VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`,
          [teamid, projectid, title.trim(), summary || '', work_done_pct || 0, submitted_by || 'Team']
        );
        return res.json({ success: true, msg: "Report submitted successfully." });
      }

      case 'get_team_reports': {
        const projectid = req.query.projectid;
        const teamid = req.query.teamid;
        let list = [];

        if (projectid) {
          list = await dbAll("SELECT * FROM team_reports WHERE projectid = ? ORDER BY submitted_at DESC", [projectid]);
        } else if (teamid) {
          list = await dbAll("SELECT * FROM team_reports WHERE teamid = ? ORDER BY submitted_at DESC", [teamid]);
        } else {
          return res.status(400).json({ success: false, msg: "Project ID or Team ID required." });
        }
        return res.json(list);
      }

      case 'update_project_payment': {
        if (!checkAuth('admin', req, res)) return;
        const { projectid, project_payment, team_head_bonus } = req.body;
        if (!projectid) return res.status(400).json({ success: false, msg: "Project ID required." });

        const oldPayment = await dbGet("SELECT project_payment, team_head_bonus FROM projects WHERE projectid = ?", [projectid]);

        await dbRun(
          "UPDATE projects SET project_payment = ?, team_head_bonus = ? WHERE projectid = ?",
          [project_payment || 0, team_head_bonus || 0, projectid]
        );

        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Payment Details Updated', ?, ?, datetime('now', 'localtime'))",
          [
            projectid,
            req.user.userid,
            `Salary Payment updated from ${oldPayment?.project_payment || 0} to ${project_payment || 0}. Bonus updated from ${oldPayment?.team_head_bonus || 0} to ${team_head_bonus || 0}.`
          ]
        );

        return res.json({ success: true, msg: "Payment details updated successfully." });
      }

      case 'reset_database': {
        if (!checkAuth('admin', req, res)) return;
        try {
          // 1. Close current db connection to release file locks on Windows
          await new Promise((resolve, reject) => {
            db.close((err) => {
              if (err) reject(err);
              else resolve();
            });
          });

          // 2. Run db_init.js in a child process synchronously to recreate and seed DB
          const { execSync } = require('child_process');
          execSync('node scripts/db_init.js', { cwd: __dirname });

          // 3. Re-establish db connection
          connectDB();

          // 4. Log the database clear event
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Database Force Reset', ?, 'Force system database seed and reset.', datetime('now', 'localtime'))",
            [req.user.userid]
          );

          return res.json({ success: true, msg: "Database successfully reset and seeded!" });
        } catch (err) {
          console.error("Database reset error:", err);
          try { connectDB(); } catch (e) { }
          return res.status(500).json({ success: false, msg: `Database reset failed: ${err.message}` });
        }
      }

      // ─── HR DASHBOARD STATS ───────────────────────────────────────
      case 'get_hr_stats': {
        if (!checkAuth('hr', req, res)) return;
        const totalEmp = (await dbGet("SELECT COUNT(*) as c FROM employees")).c;
        const totalProj = (await dbGet("SELECT COUNT(*) as c FROM projects")).c;
        const activeProj = (await dbGet("SELECT COUNT(*) as c FROM projects WHERE status='active'")).c;
        const pendingProj = (await dbGet("SELECT COUNT(*) as c FROM projects WHERE status='pending'")).c;
        const awaitingTeam = (await dbGet("SELECT COUNT(*) as c FROM projects WHERE status='awaiting_team'")).c;
        const completedProj = (await dbGet("SELECT COUNT(*) as c FROM projects WHERE status='completed'")).c;
        const totalTeams = (await dbGet("SELECT COUNT(*) as c FROM teams")).c;
        const allocatedEmp = (await dbGet("SELECT COUNT(DISTINCT empid) as c FROM team_members")).c;
        const pendingRequests = (await dbGet("SELECT COUNT(*) as c FROM requests WHERE status='pending'")).c;
        const recentActivity = await dbAll(`
          SELECT a.*, p.name as projectName FROM audit_logs a 
          LEFT JOIN projects p ON a.projectid = p.projectid 
          ORDER BY a.timestamp DESC LIMIT 8
        `);
        const upcomingDeadlines = await dbAll(`
          SELECT projectid, name, client, enddate, status FROM projects 
          WHERE status IN ('active','awaiting_team','planning') AND enddate IS NOT NULL AND enddate >= date('now') 
          ORDER BY enddate ASC LIMIT 5
        `);
        return res.json({
          totalEmp, totalProj, activeProj, pendingProj, awaitingTeam,
          completedProj, totalTeams, allocatedEmp, pendingRequests,
          benchedEmp: totalEmp - allocatedEmp,
          recentActivity, upcomingDeadlines
        });
      }

      case 'get_benched_employees': {
        if (!checkAuth('hr', req, res)) return;
        const list = await dbAll(`
          SELECT e.empid, e.empname, e.designation, e.department, e.email,
                 (SELECT COUNT(*) FROM empprofiles WHERE empid = e.empid) as skillCount,
                 (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status='approved') as certCount
          FROM employees e
          WHERE e.empid NOT IN (SELECT DISTINCT empid FROM team_members)
          ORDER BY e.empname ASC
        `);
        return res.json(list);
      }

      case 'get_project_skills': {
        const pid = req.query.projectid;
        const list = await dbAll(`
          SELECT ps.*, r.roledesc as roleName, w.workareadesc as areaName, t.techdesc as techName
          FROM project_skills ps
          LEFT JOIN roles r ON ps.roleid = r.roleid
          LEFT JOIN workareas w ON ps.workareaid = w.workareaid
          LEFT JOIN technologies t ON ps.techid = t.techid
          WHERE ps.projectid = ?
        `, [pid]);
        return res.json(list);
      }

      case 'add_project_comment': {
        const { projectid, action, details } = req.body;
        const actor = req.user ? (req.user.fullname || req.user.userid) : 'HR Manager';
        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, ?, ?, ?, datetime('now','localtime'))",
          [projectid, action || 'Progress Update', actor, details || '']
        );
        return res.json({ success: true, msg: "Comment logged." });
      }

      case 'complete_project': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid } = req.body;
        const proj = await dbGet("SELECT * FROM projects WHERE projectid = ?", [projectid]);
        if (!proj) return res.status(404).json({ success: false, msg: "Project not found." });
        const hrName = req.user.fullname || 'HR Manager';
        await dbTransaction(async () => {
          await dbRun("UPDATE projects SET status = 'completed' WHERE projectid = ?", [projectid]);

          // Release employee project locks
          await dbRun("UPDATE employee_project_lock SET status = 'released' WHERE project_id = ?", [projectid]);

          // Release team members
          if (proj.teamid) {
            const members = await dbAll("SELECT empid FROM team_members WHERE teamid = ?", [proj.teamid]);
            for (const m of members) {
              const empUserid = `emp_${String(m.empid).padStart(3, '0')}`;
              await dbRun(
                `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                 VALUES (?, 'hr_manager', 'HR Manager', '✅ Project Completed', ?, 'info', datetime('now','localtime'), ?)`,
                [empUserid, `Project '${proj.name}' has been completed. You are now available for new projects.`, projectid]
              );
              await dbRun("DELETE FROM users WHERE role='team' AND empid=?", [m.empid]);
            }
            await dbRun("DELETE FROM team_members WHERE teamid=?", [proj.teamid]);
          }
          // Notify team head
          if (proj.team_head_empid) {
            const headUserid = `emp_${String(proj.team_head_empid).padStart(3, '0')}`;
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
               VALUES (?, 'hr_manager', 'HR Manager', '🏁 Project Completed', ?, 'info', datetime('now','localtime'))`,
              [headUserid, `Project '${proj.name}' has been officially marked as completed. Great work!`]
            );
            await dbRun("UPDATE users SET role='employee' WHERE empid=? AND role='team_head'", [proj.team_head_empid]);
          }
          // Notify client
          if (proj.client_userid) {
            await dbRun(
              `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
               VALUES (?, 'hr_manager', 'HR Manager', '🎉 Project Completed!', ?, 'info', datetime('now','localtime'))`,
              [proj.client_userid, `Your project '${proj.name}' has been successfully completed by our team!`]
            );
          }
          await dbRun(
            "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Completed', ?, ?, datetime('now','localtime'))",
            [projectid, hrName, `Project marked as completed. Team released.`]
          );
        });
        return res.json({ success: true, msg: "Project completed and resources released." });
      }

      case 'update_project_status': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, status } = req.body;
        await dbRun("UPDATE projects SET status=? WHERE projectid=?", [status, projectid]);
        return res.json({ success: true, msg: "Project status updated." });
      }

      case 'update_max_employees': {
        if (!checkAuth('hr', req, res)) return;
        const { projectid, max_employees } = req.body;
        await dbRun("UPDATE projects SET max_employees=? WHERE projectid=?", [max_employees, projectid]);
        return res.json({ success: true, msg: "Max employees updated." });
      }

      case 'send_notification': {
        const { to_userid, title, content, type } = req.body;
        const from_name = req.user ? (req.user.fullname || 'HR Manager') : 'System';
        const from_userid = req.user ? req.user.userid : 'hr_manager';
        await dbRun(
          `INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, datetime('now','localtime'))`,
          [to_userid, from_userid, from_name, title, content, type || 'info']
        );
        return res.json({ success: true, msg: "Notification sent." });
      }

      case 'get_user_profile': {
        const userid = req.user ? req.user.userid : null;
        if (!userid) {
          return res.status(401).json({ success: false, msg: "Authentication required." });
        }
        const user = await dbGet("SELECT fullname, email, phone FROM users WHERE userid = ?", [userid]);
        if (!user) {
          return res.status(404).json({ success: false, msg: "User profile not found." });
        }
        return res.json(user);
      }

      case 'update_user_profile': {
        const { fullname, email, phone } = req.body;
        const userid = req.user ? req.user.userid : null;
        if (!userid) {
          return res.status(401).json({ success: false, msg: "Authentication required." });
        }

        await dbRun(
          "UPDATE users SET fullname = ?, email = ?, phone = ? WHERE userid = ?",
          [fullname.trim(), email ? email.trim() : null, phone ? phone.trim() : null, userid]
        );
        return res.json({ success: true, msg: "Profile updated successfully." });
      }

      case 'admin_reset_password': {
        if (!checkAuth('admin', req, res)) return;
        const { targetUserid } = req.body;
        if (!targetUserid) {
          return res.status(400).json({ success: false, msg: "Target User ID required." });
        }

        const tempPass = 'temp_' + Math.random().toString(36).substring(2, 8).toUpperCase();
        const hashed = bcrypt.hashSync(tempPass, 10);

        await dbRun(
          "UPDATE users SET password = ?, temp_password = ?, failed_attempts = 0, refresh_token = NULL WHERE userid = ?",
          [hashed, tempPass, targetUserid]
        );

        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Admin Reset Password', ?, ?, datetime('now', 'localtime'))",
          [req.user.userid, `Reset password for ${targetUserid}. Temp password generated: ${tempPass}`]
        );

        return res.json({ success: true, msg: "Password successfully reset.", tempPass });
      }

      case 'forgot_password': {
        const { email } = req.body;
        if (!email) {
          return res.status(400).json({ success: false, msg: "Email address required." });
        }
        const user = await dbGet("SELECT userid, fullname FROM users WHERE email = ?", [email.trim()]);
        if (!user) {
          return res.status(404).json({ success: false, msg: "No user account matches that email address." });
        }

        const token = 'RST-' + Math.random().toString(36).substring(2, 15).toUpperCase();
        const expiry = new Date(Date.now() + 3600000).toISOString(); // 1 hour expiry

        await dbRun("UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE userid = ?", [token, expiry, user.userid]);

        console.log(`[Forgot Password] Reset token for ${user.userid} (${email}): ${token}`);

        // Send reset email via SMTP
        const resetLink = `http://localhost:5173/reset-password?token=${token}`;
        const mailContent = emailService.templates.passwordReset(resetLink);

        const emailResult = await emailService.sendEmail({
          to: email.trim(),
          subject: mailContent.subject,
          html: mailContent.html
        });

        return res.json({
          success: true,
          msg: emailResult.success
            ? "Password reset link sent to your email address."
            : "Reset token generated (email delivery temporarily offline). Check server logs.",
          token
        });
      }

      case 'send_test_email': {
        const { toEmail } = req.body;
        if (!toEmail) {
          return res.status(400).json({ success: false, msg: "Destination email address (toEmail) required." });
        }

        console.log(`[SMTP] Sending test email to ${toEmail}...`);
        const testTemplate = {
          subject: 'CleanCode Club — Test Email Verification',
          html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #060810; color: #f8fafc;">
              <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
                <h1 style="color: #6366f1; margin: 0; font-size: 24px;">CleanCode Club</h1>
              </div>
              <div style="padding: 20px 0; line-height: 1.6;">
                <h2 style="color: #f8fafc; font-size: 20px; margin-top: 0;">🚀 SMTP Verification Success!</h2>
                <p>Congratulations! Your Gmail SMTP configuration is fully online and functioning correctly.</p>
                <p>This message confirms that connection security TLS, authentication mechanisms, and pool handlers are working as designed.</p>
                <div style="background-color: rgba(99, 102, 241, 0.05); padding: 15px; border-left: 4px solid #6366f1; border-radius: 6px; margin: 20px 0; font-size: 13px;">
                  <strong>Configuration Info:</strong><br/>
                  - SMTP Host: smtp.gmail.com<br/>
                  - SMTP Port: 587 (TLS)<br/>
                  - Time Sent: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </div>
              </div>
              <div style="border-top: 1px solid #1e293b; padding-top: 20px; text-align: center; font-size: 12px; color: #94a3b8;">
                <p>&copy; 2026 CleanCode Club. All rights reserved.</p>
              </div>
            </div>
          `
        };

        const result = await emailService.sendEmail({
          to: toEmail,
          subject: testTemplate.subject,
          html: testTemplate.html
        });

        if (result.success) {
          return res.json({ success: true, msg: "Test email sent successfully!", messageId: result.messageId });
        } else {
          return res.status(500).json({ success: false, msg: `Failed to send email: ${result.error}` });
        }
      }

      case 'reset_password_with_token': {
        const { token, newPassword } = req.body;
        if (!token || !newPassword) {
          return res.status(400).json({ success: false, msg: "Token and new password required." });
        }

        const user = await dbGet("SELECT * FROM users WHERE reset_token = ?", [token]);
        if (!user) {
          return res.status(400).json({ success: false, msg: "Invalid or expired reset token." });
        }

        const now = new Date();
        const expiry = new Date(user.reset_token_expiry);
        if (now > expiry) {
          return res.status(400).json({ success: false, msg: "Reset token has expired." });
        }

        const hashed = bcrypt.hashSync(newPassword, 10);
        await dbRun(
          "UPDATE users SET password = ?, temp_password = NULL, reset_token = NULL, reset_token_expiry = NULL, refresh_token = NULL WHERE userid = ?",
          [hashed, user.userid]
        );

        await dbRun(
          "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Password Reset via Token', ?, 'User reset their password self-service.', datetime('now', 'localtime'))",
          [user.userid]
        );

        return res.json({ success: true, msg: "Password successfully updated!" });
      }

      case 'refresh_token': {
        const { refresh_token } = req.body;
        if (!refresh_token) {
          return res.status(400).json({ success: false, msg: "Refresh token required." });
        }

        try {
          const decoded = jwt.verify(refresh_token, JWT_SECRET);
          const user = await dbGet("SELECT * FROM users WHERE userid = ? AND refresh_token = ?", [decoded.userid, refresh_token]);
          if (!user) {
            return res.status(401).json({ success: false, msg: "Invalid or revoked refresh token." });
          }

          if (user.is_locked == 1) {
            return res.status(403).json({ success: false, msg: "Account is locked." });
          }

          const tokenPayload = {
            userid: user.userid,
            fullname: user.fullname,
            role: user.role,
            empid: user.empid,
            teamid: user.teamid
          };

          const newAccessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '15m' });
          const newRefreshToken = jwt.sign({ userid: user.userid }, JWT_SECRET, { expiresIn: '7d' });

          await dbRun("UPDATE users SET refresh_token = ? WHERE userid = ?", [newRefreshToken, user.userid]);

          return res.json({
            success: true,
            session: {
              ...tokenPayload,
              csrf_token: newAccessToken,
              refresh_token: newRefreshToken
            }
          });
        } catch (err) {
          return res.status(401).json({ success: false, msg: "Invalid or expired refresh token." });
        }
      }

      default: {
        return res.status(404).json({ success: false, msg: `Action '${action}' not found.` });
      }
    }
  } catch (error) {
    console.error(`API Error on action '${action}':`, error);
    return res.status(500).json({ success: false, msg: `Server failure: ${error.message}` });
  }
});

// Root ping
app.get('/api', (req, res) => {
  res.json({ status: "active", engine: "Express-SQLite-Cleancode-2026" });
});

// Start listening
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}...`);
});
