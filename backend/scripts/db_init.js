// backend/scripts/db_init.js — Initialize and seed SQLite database
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const dbDir = path.join(__dirname, '../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'database.db');
console.log('Connecting to database at:', dbPath);

// Delete existing DB if it exists to reset
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log('Removed existing database for a clean install.');
}

const db = new sqlite3.Database(dbPath);

// Simple LCG pseudo-random generator for deterministic seeding
class SeededRandom {
  constructor(seed = 42) {
    this.seed = seed;
  }
  next() {
    this.seed = (this.seed * 9301 + 49297) % 233280;
    return this.seed / 233280;
  }
  randRange(min, max) {
    return Math.floor(min + this.next() * (max - min));
  }
  choice(arr) {
    return arr[this.randRange(0, arr.length)];
  }
}

const rng = new SeededRandom(2026); // Fix the seed

db.serialize(() => {
  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON;');

  console.log('Creating tables...');

  // 1. Roles
  db.run(`CREATE TABLE roles (
    roleid INTEGER PRIMARY KEY AUTOINCREMENT,
    roledesc TEXT NOT NULL UNIQUE
  )`);

  // 2. Work Areas
  db.run(`CREATE TABLE workareas (
    workareaid INTEGER PRIMARY KEY AUTOINCREMENT,
    workareadesc TEXT NOT NULL UNIQUE
  )`);

  // 3. Technologies
  db.run(`CREATE TABLE technologies (
    techid INTEGER PRIMARY KEY AUTOINCREMENT,
    techdesc TEXT NOT NULL UNIQUE
  )`);

  // 4. Employees
  db.run(`CREATE TABLE employees (
    empid INTEGER PRIMARY KEY AUTOINCREMENT,
    empname TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    doj TEXT,
    department TEXT,
    designation TEXT,
    avatar TEXT,
    roleid INTEGER,
    FOREIGN KEY (roleid) REFERENCES roles(roleid) ON DELETE SET NULL
  )`);

  // 5. Employee Skill Profiles
  db.run(`CREATE TABLE empprofiles (
    memberid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    roleid INTEGER NOT NULL,
    workareaid INTEGER NOT NULL,
    techid INTEGER NOT NULL,
    wa_skill_lvl REAL NOT NULL,
    tech_skill_lvl REAL NOT NULL,
    exp INTEGER NOT NULL,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (roleid) REFERENCES roles(roleid) ON DELETE CASCADE,
    FOREIGN KEY (workareaid) REFERENCES workareas(workareaid) ON DELETE CASCADE,
    FOREIGN KEY (techid) REFERENCES technologies(techid) ON DELETE CASCADE,
    UNIQUE (empid, roleid, workareaid, techid)
  )`);

  // 6. Certifications
  db.run(`CREATE TABLE certifications (
    certid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    name TEXT NOT NULL,
    issuer TEXT NOT NULL,
    date TEXT NOT NULL,
    url TEXT,
    status TEXT DEFAULT 'pending',
    reviewedAt TEXT,
    reviewedBy TEXT,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE
  )`);

  // 7. Experiences
  db.run(`CREATE TABLE experiences (
    expid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    company TEXT NOT NULL,
    role TEXT NOT NULL,
    from_date TEXT NOT NULL,
    to_date TEXT,
    description TEXT,
    status TEXT DEFAULT 'pending',
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE
  )`);

  // 8. Projects (Circular constraint handled, SQLite allows nullable columns)
  db.run(`CREATE TABLE projects (
    projectid INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    client TEXT NOT NULL,
    client_userid TEXT,
    description TEXT,
    topic TEXT,
    status TEXT DEFAULT 'planning',
    startdate TEXT,
    enddate TEXT,
    hrid TEXT,
    teamid INTEGER,
    team_head_empid INTEGER,
    max_employees INTEGER DEFAULT 10,
    team_head_bonus REAL DEFAULT 0.00,
    project_payment REAL DEFAULT 0.00,
    rejection_notes TEXT,
    client_phone TEXT,
    client_email TEXT,
    client_address TEXT,
    analysis_result TEXT,
    client_rating INTEGER,
    client_review TEXT,
    attachments TEXT,
    createdAt TEXT,
    FOREIGN KEY (team_head_empid) REFERENCES employees(empid) ON DELETE SET NULL,
    FOREIGN KEY (teamid) REFERENCES teams(teamid) ON DELETE SET NULL
  )`);

  // 9. Project Required Skills
  db.run(`CREATE TABLE project_skills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    roleid INTEGER NOT NULL,
    workareaid INTEGER NOT NULL,
    techid INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    exp INTEGER NOT NULL,
    wa_skill_lvl REAL NOT NULL,
    tech_skill_lvl REAL NOT NULL,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE,
    FOREIGN KEY (roleid) REFERENCES roles(roleid) ON DELETE CASCADE,
    FOREIGN KEY (workareaid) REFERENCES workareas(workareaid) ON DELETE CASCADE,
    FOREIGN KEY (techid) REFERENCES technologies(techid) ON DELETE CASCADE
  )`);

  // 10. Teams
  db.run(`CREATE TABLE teams (
    teamid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER,
    team_head_empid INTEGER,
    teamname TEXT NOT NULL,
    team_username TEXT UNIQUE,
    team_password TEXT,
    plain_password TEXT,
    createdAt TEXT,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE SET NULL,
    FOREIGN KEY (team_head_empid) REFERENCES employees(empid) ON DELETE SET NULL
  )`);

  // 11. Team Reports
  db.run(`CREATE TABLE team_reports (
    reportid INTEGER PRIMARY KEY AUTOINCREMENT,
    teamid INTEGER NOT NULL,
    projectid INTEGER NOT NULL,
    title TEXT NOT NULL,
    summary TEXT,
    work_done_pct REAL NOT NULL DEFAULT 0.0,
    submitted_by TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    FOREIGN KEY (teamid) REFERENCES teams(teamid) ON DELETE CASCADE,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 12. Team Members
  db.run(`CREATE TABLE team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teamid INTEGER NOT NULL,
    empid INTEGER NOT NULL,
    memberid INTEGER NOT NULL,
    distance REAL NOT NULL,
    FOREIGN KEY (teamid) REFERENCES teams(teamid) ON DELETE CASCADE,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (memberid) REFERENCES empprofiles(memberid) ON DELETE CASCADE
  )`);

  // 13. Users
  db.run(`CREATE TABLE users (
    userid TEXT PRIMARY KEY,
    password TEXT NOT NULL,
    temp_password TEXT,
    fullname TEXT NOT NULL,
    role TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    empid INTEGER,
    teamid INTEGER,
    is_locked INTEGER DEFAULT 0,
    failed_attempts INTEGER DEFAULT 0,
    refresh_token TEXT,
    reset_token TEXT,
    reset_token_expiry TEXT,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (teamid) REFERENCES teams(teamid) ON DELETE SET NULL
  )`);

  // 14. Messages
  db.run(`CREATE TABLE messages (
    msgid INTEGER PRIMARY KEY AUTOINCREMENT,
    teamid INTEGER NOT NULL,
    from_userid TEXT NOT NULL,
    from_name TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    type TEXT NOT NULL,
    FOREIGN KEY (teamid) REFERENCES teams(teamid) ON DELETE CASCADE,
    FOREIGN KEY (from_userid) REFERENCES users(userid) ON DELETE CASCADE
  )`);

  // 15. Direct Messages
  db.run(`CREATE TABLE direct_messages (
    dmid INTEGER PRIMARY KEY AUTOINCREMENT,
    from_userid TEXT NOT NULL,
    from_name TEXT NOT NULL,
    to_userid TEXT NOT NULL,
    to_name TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    FOREIGN KEY (from_userid) REFERENCES users(userid) ON DELETE CASCADE,
    FOREIGN KEY (to_userid) REFERENCES users(userid) ON DELETE CASCADE
  )`);

  // 16. Notifications
  db.run(`CREATE TABLE notifications (
    notifid INTEGER PRIMARY KEY AUTOINCREMENT,
    to_userid TEXT NOT NULL,
    from_userid TEXT NOT NULL,
    from_name TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    status TEXT DEFAULT 'new',
    projectid INTEGER,
    FOREIGN KEY (to_userid) REFERENCES users(userid) ON DELETE CASCADE,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE SET NULL
  )`);

  // 17. Requests
  db.run(`CREATE TABLE requests (
    reqid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    userid TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    submittedAt TEXT NOT NULL,
    reviewedAt TEXT,
    reviewedBy TEXT,
    notes TEXT,
    data TEXT NOT NULL,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
  )`);

  // 18. Login Logs
  db.run(`CREATE TABLE login_logs (
    logid INTEGER PRIMARY KEY AUTOINCREMENT,
    userid TEXT NOT NULL,
    role TEXT NOT NULL,
    at TEXT NOT NULL
  )`);

  // 19. Audit Logs
  db.run(`CREATE TABLE audit_logs (
    logid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER,
    action TEXT NOT NULL,
    performed_by TEXT NOT NULL,
    details TEXT,
    timestamp TEXT NOT NULL,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 20. Tasks (Includes priority and notes columns)
  db.run(`CREATE TABLE tasks (
    taskid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    teamid INTEGER NOT NULL,
    assigned_to INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    priority TEXT NOT NULL DEFAULT 'medium',
    notes TEXT,
    due_date TEXT,
    createdAt TEXT,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE,
    FOREIGN KEY (teamid) REFERENCES teams(teamid) ON DELETE CASCADE,
    FOREIGN KEY (assigned_to) REFERENCES employees(empid) ON DELETE CASCADE
  )`);

  // 21. Resumes
  db.run(`CREATE TABLE resumes (
    resumeid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    filename TEXT NOT NULL,
    filepath TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    ats_score INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    version INTEGER DEFAULT 1,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE
  )`);

  // 22. Attendance Logs
  db.run(`CREATE TABLE attendance_logs (
    logid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    month TEXT NOT NULL,
    attendance_pct REAL NOT NULL,
    leaves_taken INTEGER DEFAULT 0,
    sick_leaves INTEGER DEFAULT 0,
    training_days INTEGER DEFAULT 0,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE
  )`);

  // 23. Training Programs
  db.run(`CREATE TABLE training_programs (
    courseid INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT,
    duration TEXT,
    assigned_to INTEGER,
    status TEXT DEFAULT 'assigned',
    learning_progress INTEGER DEFAULT 0,
    FOREIGN KEY (assigned_to) REFERENCES employees(empid) ON DELETE CASCADE
  )`);

  // 24. Calendar Events
  db.run(`CREATE TABLE calendar_events (
    eventid INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    description TEXT,
    projectid INTEGER,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE SET NULL
  )`);

  // 25. Communication Broadcasts
  db.run(`CREATE TABLE communication_broadcasts (
    broadcastid INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT NOT NULL,
    sent_by TEXT NOT NULL,
    sent_at TEXT NOT NULL
  )`);

  // 26. Performance Reviews
  db.run(`CREATE TABLE performance_reviews (
    reviewid INTEGER PRIMARY KEY AUTOINCREMENT,
    target_id INTEGER NOT NULL,
    target_type TEXT NOT NULL,
    rating REAL NOT NULL,
    period TEXT NOT NULL,
    feedback TEXT,
    reviewed_by TEXT NOT NULL,
    reviewed_at TEXT NOT NULL
  )`);

  // 27. Timesheets (for M.Tech refactoring)
  db.run(`CREATE TABLE timesheets (
    timesheetid INTEGER PRIMARY KEY AUTOINCREMENT,
    empid INTEGER NOT NULL,
    taskid INTEGER,
    projectid INTEGER NOT NULL,
    hours REAL NOT NULL,
    date TEXT NOT NULL,
    description TEXT,
    status TEXT DEFAULT 'pending',
    approved_by TEXT,
    approved_at TEXT,
    FOREIGN KEY (empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (taskid) REFERENCES tasks(taskid) ON DELETE SET NULL,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 28. System Settings
  db.run(`CREATE TABLE system_settings (
    setting_key TEXT PRIMARY KEY,
    setting_val TEXT NOT NULL,
    description TEXT
  )`);

  // 29. Candidates (Recruitment pipeline)
  db.run(`CREATE TABLE candidates (
    candidateid INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    status TEXT DEFAULT 'Applied',
    skills TEXT,
    experience TEXT,
    resume_path TEXT
  )`);

  // 30. Peer Reviews (360 feedback)
  db.run(`CREATE TABLE peer_reviews (
    reviewid INTEGER PRIMARY KEY AUTOINCREMENT,
    reviewer_empid INTEGER NOT NULL,
    target_empid INTEGER NOT NULL,
    projectid INTEGER NOT NULL,
    rating REAL NOT NULL,
    feedback TEXT,
    submitted_at TEXT NOT NULL,
    FOREIGN KEY (reviewer_empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (target_empid) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 31. Employee Project Lock
  db.run(`CREATE TABLE employee_project_lock (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    project_id INTEGER NOT NULL,
    locked_until TEXT NOT NULL,
    status TEXT DEFAULT 'locked',
    FOREIGN KEY (employee_id) REFERENCES employees(empid) ON DELETE CASCADE,
    FOREIGN KEY (project_id) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 32. Payments & Bonuses History
  db.run(`CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_head_id INTEGER,
    employee_id INTEGER,
    project_id INTEGER,
    amount REAL NOT NULL,
    type TEXT NOT NULL,
    status TEXT DEFAULT 'completed',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (project_id) REFERENCES projects(projectid) ON DELETE SET NULL,
    FOREIGN KEY (team_head_id) REFERENCES employees(empid) ON DELETE SET NULL,
    FOREIGN KEY (employee_id) REFERENCES employees(empid) ON DELETE SET NULL
  )`);

  // 34. Project HR-Team Head Comments
  db.run(`CREATE TABLE project_hr_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 35. Allocation Benchmarks (M.Tech Evaluation)
  db.run(`CREATE TABLE allocation_benchmarks (
    benchmarkid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    strategy TEXT NOT NULL,
    avg_skill_fit REAL NOT NULL,
    load_variance REAL NOT NULL,
    execution_time_ms REAL NOT NULL,
    executed_at TEXT NOT NULL,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 36. Prediction Logs (MAE Evaluation)
  db.run(`CREATE TABLE prediction_logs (
    predid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    total_tasks INTEGER NOT NULL,
    completed_tasks INTEGER NOT NULL,
    predicted_days INTEGER NOT NULL,
    actual_days INTEGER,
    predicted_date TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 37. Project Milestones
  db.run(`CREATE TABLE project_milestones (
    milestoneid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT,
    status TEXT DEFAULT 'pending',
    percentage_weight INTEGER DEFAULT 10,
    completed_at TEXT,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // 36. AI MCDA Match Tuning Optimization Runs
  db.run(`CREATE TABLE ai_mcda_runs (
    runid INTEGER PRIMARY KEY AUTOINCREMENT,
    projectid INTEGER NOT NULL,
    run_timestamp TEXT NOT NULL,
    skill_weight REAL,
    cert_weight REAL,
    penalty_weight REAL,
    best_fit_score REAL,
    allocated_members_count INTEGER,
    FOREIGN KEY (projectid) REFERENCES projects(projectid) ON DELETE CASCADE
  )`);

  // Enable WAL Mode & Concurrency Optimization
  db.run('PRAGMA journal_mode = WAL;');
  db.run('PRAGMA synchronous = NORMAL;');

  console.log('Creating performance indexes...');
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

  console.log('Tables and indexes created. Starting data seeding...');

  // Seeding Roles
  const roles = [
    [1, 'Business Analyst'], [2, 'UI/UX Designer'], [3, 'Frontend Developer'],
    [4, 'Backend Developer'], [5, 'Full Stack Developer'], [6, 'QA Engineer'],
    [7, 'DevOps Engineer'], [8, 'Project Manager'], [9, 'Data Scientist'], [10, 'Mobile Developer']
  ];
  const roleStmt = db.prepare("INSERT INTO roles (roleid, roledesc) VALUES (?, ?)");
  roles.forEach(row => roleStmt.run(row));
  roleStmt.finalize();

  // Seeding Work Areas
  const areas = [
    [1, 'Requirements Analysis'], [2, 'UI/UX Design'], [3, 'Frontend Development'],
    [4, 'Backend Development'], [5, 'Database Design'], [6, 'Testing & QA'],
    [7, 'DevOps & Deployment'], [8, 'Mobile Development'], [9, 'Data Analysis'], [10, 'Project Management']
  ];
  const areaStmt = db.prepare("INSERT INTO workareas (workareaid, workareadesc) VALUES (?, ?)");
  areas.forEach(row => areaStmt.run(row));
  areaStmt.finalize();

  // Seeding Technologies
  const techs = [
    [1, 'Java'], [2, '.NET / C#'], [3, 'Python'], [4, 'JavaScript / TypeScript'],
    [5, 'React.js'], [6, 'Angular'], [7, 'Node.js'], [8, 'PHP / Laravel'],
    [9, 'Flutter / Dart'], [10, 'MySQL / Oracle'], [11, 'MongoDB'],
    [12, 'Docker / Kubernetes'], [13, 'AWS / Azure'], [14, 'TensorFlow / ML']
  ];
  const techStmt = db.prepare("INSERT INTO technologies (techid, techdesc) VALUES (?, ?)");
  techs.forEach(row => techStmt.run(row));
  techStmt.finalize();

  // Seeding Core Employees (1-15)
  const coreEmployees = [
    [1, 'Aditya Sharma', 'aditya@company.com', '9876543201', '2020-01-15', 'Engineering', 'Senior Developer', 'AS', 4],
    [2, 'Priya Nair', 'priya@company.com', '9876543202', '2021-03-10', 'Design', 'UI/UX Lead', 'PN', 2],
    [3, 'Rahul Mehta', 'rahul@company.com', '9876543203', '2019-06-20', 'Engineering', 'Tech Lead', 'RM', 5],
    [4, 'Sneha Patel', 'sneha@company.com', '9876543204', '2022-02-01', 'QA', 'QA Analyst', 'SP', 6],
    [5, 'Vikram Singh', 'vikram@company.com', '9876543205', '2018-09-11', 'Engineering', 'Backend Lead', 'VS', 4],
    [6, 'Ananya Rao', 'ananya@company.com', '9876543206', '2021-11-30', 'Design', 'UI Designer', 'AR', 2],
    [7, 'Kiran Kumar', 'kiran@company.com', '9876543207', '2022-07-22', 'Engineering', 'Frontend Dev', 'KK', 3],
    [8, 'Deepa Menon', 'deepa@company.com', '9876543208', '2023-05-14', 'QA', 'QA Engineer', 'DM', 6],
    [9, 'Suresh Babu', 'suresh@company.com', '9876543209', '2017-04-05', 'Engineering', 'Principal Eng.', 'SB', 4],
    [10, 'Lakshmi Iyer', 'lakshmi@company.com', '9876543210', '2020-12-18', 'Design', 'UX Researcher', 'LI', 2],
    [11, 'Rajesh Gupta', 'rajesh@company.com', '9876543211', '2021-08-25', 'Engineering', 'Full Stack Dev', 'RG', 5],
    [12, 'Meera Pillai', 'meera@company.com', '9876543212', '2022-10-07', 'Analysis', 'Business Analyst', 'MP', 1],
    [13, 'Arjun Das', 'arjun@company.com', '9876543213', '2023-01-19', 'Engineering', 'Junior Dev', 'AD', 3],
    [14, 'Swathi Krishnan', 'swathi@company.com', '9876543214', '2020-03-28', 'DevOps', 'DevOps Engineer', 'SK', 7],
    [15, 'Naveen Reddy', 'naveen@company.com', '9876543215', '2018-07-14', 'Engineering', 'Architect', 'NR', 4]
  ];

  const firstNames = ['Amit', 'Rohan', 'Pooja', 'Divya', 'Sanjay', 'Neha', 'Karan', 'Kavita', 'Anil', 'Sunita', 'Ajay', 'Aarti', 'Vicky', 'Ritu', 'Manish', 'Shruti', 'Vijay', 'Preeti', 'Harish', 'Shalini', 'Vivek', 'Jyoti', 'Sonal', 'Nitin', 'Tanvi', 'Ashok', 'Rupa', 'Sunil', 'Vinay', 'Anjali', 'Abhay', 'Geeta', 'Deepak', 'Varun', 'Alok', 'Richa', 'Gaurav', 'Sweta', 'Prem', 'Shikha', 'Yash', 'Mansi', 'Raj', 'Shivani', 'Aman', 'Rashmi', 'Kunal', 'Pragya', 'Sameer', 'Pallavi', 'Tarun', 'Renu', 'Nikhil', 'Monika', 'Rohit', 'Snehal', 'Akash', 'Shweta', 'Dev', 'Nidhi', 'Atul', 'Mohit', 'Preeta', 'Siddharth', 'Payal', 'Sachin', 'Priyanka', 'Ganesh', 'Kavya', 'Rakesh', 'Megha', 'Suresh', 'Vidya', 'Arvind', 'Divya', 'Prasad', 'Sushma', 'Sridhar', 'Hema', 'Karthik', 'Saraswathi', 'Venkatesh', 'Padma', 'Madhav', 'Radha', 'Raghav', 'Uma', 'Krishna', 'Lakshmi', 'Hari', 'Sita', 'Bala', 'Rani', 'Murugan', 'Kala', 'Sekar', 'Usha', 'Ramesh', 'Geetha', 'Suresh'];
  const lastNames = ['Sharma', 'Nair', 'Mehta', 'Patel', 'Singh', 'Rao', 'Kumar', 'Menon', 'Babu', 'Iyer', 'Gupta', 'Pillai', 'Das', 'Krishnan', 'Reddy', 'Joshi', 'Verma', 'Saxena', 'Kapoor', 'Malhotra', 'Bhatia', 'Sen', 'Bose', 'Chatterjee', 'Banerjee', 'Mukherjee', 'Roy', 'Datta', 'Ghose', 'Dasgupta', 'Choudhury', 'Goel', 'Bansal', 'Mittal', 'Garg', 'Singhal', 'Agrawal', 'Jain', 'Shah', 'Vyas', 'Bhatt', 'Trivedi', 'Dave', 'Pandya', 'Kulkarni', 'Deshpande', 'Patil', 'Deshmukh', 'Shinde', 'More', 'Pawar', 'Sawant', 'Gokhale', 'Apte', 'Ranade', 'Bhat', 'Shenoy', 'Prabhu', 'Pai', 'Kamath', 'Nayak'];
  const departments = ['Engineering', 'Design', 'QA', 'DevOps', 'Analysis', 'Management', 'Data Science'];
  const designations = {
    1: ['Business Analyst', 'Senior Business Analyst', 'Requirements Specialist', 'Lead BA'],
    2: ['UI/UX Designer', 'Senior UX Designer', 'Visual Designer', 'UX Researcher'],
    3: ['Frontend Developer', 'React Specialist', 'Angular Developer', 'Senior UI Engineer'],
    4: ['Backend Developer', 'Java Engineer', 'Python Developer', 'Database Developer'],
    5: ['Full Stack Developer', 'Senior Full Stack Engineer', 'Tech Lead', 'Solutions Architect'],
    6: ['QA Analyst', 'Automation Engineer', 'Test Lead', 'Quality Engineer'],
    7: ['DevOps Engineer', 'Cloud Engineer', 'Site Reliability Engineer', 'Platform Specialist'],
    8: ['Project Manager', 'Scrum Master', 'Delivery Manager', 'Project Coordinator'],
    9: ['Data Scientist', 'ML Engineer', 'Data Analyst', 'BI Developer'],
    10: ['Mobile Developer', 'Android Developer', 'iOS Engineer', 'Flutter Specialist']
  };

  const employees = [...coreEmployees];

  // Generate 100 random employees deterministically using seed
  for (let i = 16; i <= 115; i++) {
    const fn = rng.choice(firstNames);
    const ln = rng.choice(lastNames);
    const name = `${fn} ${ln}`;
    const email = `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@company.com`;
    const phone = '98' + String(rng.randRange(10000000, 99999999));
    
    // Random DOJ between 2018 and 2025
    const startTimestamp = new Date('2018-01-01').getTime();
    const endTimestamp = new Date('2025-06-30').getTime();
    const randomTimestamp = rng.randRange(startTimestamp, endTimestamp);
    const doj = new Date(randomTimestamp).toISOString().split('T')[0];

    const roleId = rng.randRange(1, 11); // 1 to 10
    const dept = rng.choice(departments);
    const desigList = designations[roleId];
    const desig = rng.choice(desigList);
    const avatar = fn[0] + ln[0];

    employees.push([i, name, email, phone, doj, dept, desig, avatar, roleId]);
  }

  const empStmt = db.prepare("INSERT INTO employees (empid, empname, email, phone, doj, department, designation, avatar, roleid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  employees.forEach(row => empStmt.run(row));
  empStmt.finalize();

  // Employee Skill Profiles Seeding
  const coreProfiles = [
    [1, 1, 4, 4, 1, 8.5, 9.0, 6],
    [2, 1, 4, 4, 7, 8.0, 7.5, 6],
    [3, 2, 2, 2, 5, 9.0, 8.5, 4],
    [4, 3, 5, 3, 4, 8.5, 9.0, 8],
    [5, 3, 5, 4, 1, 9.0, 9.5, 8],
    [6, 4, 6, 6, 4, 8.5, 7.0, 3],
    [7, 5, 4, 4, 1, 9.0, 9.0, 9],
    [8, 5, 4, 7, 12, 7.5, 8.5, 9],
    [9, 6, 2, 2, 5, 8.0, 8.0, 3],
    [10, 7, 3, 3, 5, 7.5, 8.5, 2],
    [11, 8, 6, 6, 3, 8.0, 7.5, 2],
    [12, 9, 4, 4, 1, 9.5, 9.5, 12],
    [13, 10, 2, 2, 6, 8.5, 8.0, 5],
    [14, 11, 5, 3, 5, 8.0, 8.5, 4],
    [15, 11, 5, 4, 7, 7.5, 8.0, 4],
    [16, 12, 1, 1, 4, 8.5, 6.5, 3],
    [17, 13, 3, 3, 5, 7.0, 7.5, 2],
    [18, 14, 7, 7, 12, 9.0, 9.5, 7],
    [19, 15, 4, 4, 1, 9.5, 9.0, 13],
    [20, 15, 4, 5, 10, 9.0, 9.0, 13]
  ];

  const profiles = [...coreProfiles];
  let profileId = 21;

  const roleWorkAreas = {
    1: [1, 10], 2: [2], 3: [3], 4: [4, 5], 5: [3, 4, 5], 6: [6], 7: [7], 8: [10], 9: [9], 10: [8]
  };
  const roleTechs = {
    1: [4, 10], 2: [4, 5], 3: [4, 5, 6], 4: [1, 2, 3, 7, 8, 10, 11], 5: [4, 5, 6, 7, 8, 10, 11], 6: [1, 3, 4], 7: [12, 13], 8: [4, 10], 9: [3, 10, 14], 10: [9]
  };

  // Generate profiles for employee IDs 16 to 115
  for (let i = 16; i <= 115; i++) {
    const empRole = employees[i-1][8]; // roleid
    const numProfiles = rng.randRange(1, 4);
    const usedCombos = new Set();

    for (let p = 0; p < numProfiles; p++) {
      const pRole = p === 0 ? empRole : rng.randRange(1, 11);
      const waList = roleWorkAreas[pRole] || [1];
      const pWA = rng.choice(waList);
      const techList = roleTechs[pRole] || [4];
      const pTech = rng.choice(techList);

      const comboKey = `${pRole}-${pWA}-${pTech}`;
      if (usedCombos.has(comboKey)) {
        continue;
      }
      usedCombos.add(comboKey);

      const waLvl = (rng.randRange(50, 99) / 10).toFixed(1);
      const techLvl = (rng.randRange(50, 99) / 10).toFixed(1);
      const expYears = rng.randRange(1, 16);

      profiles.push([profileId++, i, pRole, pWA, pTech, parseFloat(waLvl), parseFloat(techLvl), expYears]);
    }
  }

  const profStmt = db.prepare("INSERT INTO empprofiles (memberid, empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  profiles.forEach(row => profStmt.run(row));
  profStmt.finalize();

  // Core Users with hashed passwords
  // Original passwords: admin@123456, hr@123456, client@12345
  const users = [
    ['admin', bcrypt.hashSync('admin@123456', 10), 'admin@123456', 'System Administrator', 'admin', null, null],
    ['hr_manager', bcrypt.hashSync('abc@123', 10), 'abc@123', 'Kavya Menon (HR Head)', 'hr', null, null],
    ['client_acme', bcrypt.hashSync('client@12345', 10), 'client@12345', 'Acme Corp (Client)', 'client', null, null],
    ['client_globex', bcrypt.hashSync('client@12345', 10), 'client@12345', 'Globex Corp (Client)', 'client', null, null]
  ];

  // Add Employee users
  for (let i = 1; i <= 115; i++) {
    const empNum = String(i).padStart(3, '0');
    const empName = employees[i-1][1];
    users.push([`emp_${empNum}`, bcrypt.hashSync('abc@123', 10), 'abc@123', empName, 'employee', i, null]);
  }

  const userStmt = db.prepare("INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, ?, ?, ?)");
  users.forEach(row => userStmt.run(row));
  userStmt.finalize();

  // Seeding Projects
  db.run(`INSERT INTO projects (projectid, name, client, client_userid, description, topic, status, startdate, enddate, hrid, teamid, createdAt) VALUES 
    (1, 'E-Commerce Platform Rebuild', 'ShopNow Pvt Ltd', 'client_acme', 'Complete rebuild of legacy e-commerce platform with modern microservices architecture, React frontend, and Node.js backend.', 'E-Commerce / Retail Technology', 'active', '2026-01-10', '2026-12-31', 'hr_manager', null, '2025-12-15'),
    (2, 'Banking Mobile App', 'FinServe Bank', 'client_globex', 'Cross-platform mobile banking app with Flutter, real-time transaction tracking, biometric login, and push notifications.', 'FinTech / Mobile Banking', 'planning', '2026-03-01', '2026-11-30', 'hr_manager', null, '2026-01-05')`);

  // Seeding Required Skills
  const projSkills = [
    [1, 1, 5, 3, 5, 2, 4, 8.0, 8.0],
    [2, 1, 4, 4, 7, 2, 5, 8.5, 8.5],
    [3, 1, 6, 6, 4, 1, 2, 7.5, 7.0],
    [4, 2, 10, 8, 9, 2, 3, 8.0, 8.5],
    [5, 2, 4, 4, 1, 1, 5, 8.5, 9.0]
  ];
  const projSkillsStmt = db.prepare("INSERT INTO project_skills (id, projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  projSkills.forEach(row => projSkillsStmt.run(row));
  projSkillsStmt.finalize();

  // Seeding Teams
  const teamPass = bcrypt.hashSync('alpha@2026', 10);
  db.run(`INSERT INTO teams (teamid, projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES 
    (1, 1, 'Team Alpha', 'team_alpha', '${teamPass}', 'alpha@2026', '2025-12-20')`, function(err) {
      if (err) return console.error(err.message);
      // Link projects to teams
      db.run(`UPDATE projects SET teamid = 1 WHERE projectid = 1`);
  });

  // Seeding Team Members
  const teamMembers = [
    [1, 1, 3, 4, 0.6000],
    [2, 1, 11, 14, 0.7000],
    [3, 1, 1, 1, 0.7100],
    [4, 1, 5, 7, 0.5000],
    [5, 1, 4, 6, 1.1000]
  ];
  const teamMemStmt = db.prepare("INSERT INTO team_members (id, teamid, empid, memberid, distance) VALUES (?, ?, ?, ?, ?)");
  teamMembers.forEach(row => teamMemStmt.run(row));
  teamMemStmt.finalize();

  // Team login accounts
  const teamLogins = [
    ['team_alpha', bcrypt.hashSync('alpha@2026', 10), 'alpha@2026', 'Team Alpha', 'team', null, 1],
    ['team_alpha_001', bcrypt.hashSync('alpha@2026', 10), 'alpha@2026', 'Rahul Mehta', 'team', 3, 1],
    ['team_alpha_002', bcrypt.hashSync('alpha@2026', 10), 'alpha@2026', 'Rajesh Gupta', 'team', 11, 1],
    ['team_alpha_003', bcrypt.hashSync('alpha@2026', 10), 'alpha@2026', 'Aditya Sharma', 'team', 1, 1],
    ['team_alpha_004', bcrypt.hashSync('alpha@2026', 10), 'alpha@2026', 'Vikram Singh', 'team', 5, 1],
    ['team_alpha_005', bcrypt.hashSync('alpha@2026', 10), 'alpha@2026', 'Sneha Patel', 'team', 4, 1],
    ['team_head_alpha', bcrypt.hashSync('abc@123', 10), 'abc@123', 'Rahul Mehta (Team Head)', 'team_head', 3, 1]
  ];
  const teamLoginsStmt = db.prepare("INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, ?, ?, ?)");
  teamLogins.forEach(row => teamLoginsStmt.run(row));
  teamLoginsStmt.finalize();

  // Seeding Certifications
  const coreCerts = [
    [1, 1, 'AWS Certified Developer', 'Amazon', '2023-06-15', 'https://aws.amazon.com', 'approved', '2023-06-20 09:00:00', 'hr_manager'],
    [2, 3, 'Oracle Java Certified', 'Oracle', '2022-03-10', 'https://oracle.com', 'approved', '2022-03-15 10:00:00', 'hr_manager'],
    [3, 5, 'Certified Kubernetes Admin', 'CNCF', '2023-09-01', 'https://cncf.io', 'approved', '2023-09-05 11:00:00', 'hr_manager'],
    [4, 14, 'Docker Certified Associate', 'Docker', '2023-11-20', 'https://docker.com', 'approved', '2023-11-25 14:00:00', 'hr_manager']
  ];

  const certTemplates = [
    ['AWS Certified Solutions Architect', 'Amazon', 'https://aws.amazon.com'],
    ['AWS Certified Developer - Associate', 'Amazon', 'https://aws.amazon.com'],
    ['Google Cloud Associate Cloud Engineer', 'Google', 'https://cloud.google.com'],
    ['Google Cloud Professional Architect', 'Google', 'https://cloud.google.com'],
    ['Microsoft Certified: Azure Fundamentals', 'Microsoft', 'https://azure.microsoft.com'],
    ['Microsoft Certified: Azure Developer Associate', 'Microsoft', 'https://azure.microsoft.com'],
    ['Oracle Certified Associate, Java SE 8', 'Oracle', 'https://oracle.com'],
    ['Oracle Certified Professional, Java SE 11', 'Oracle', 'https://oracle.com'],
    ['Meta Front-End Developer Certificate', 'Meta', 'https://meta.com'],
    ['Meta Back-End Developer Certificate', 'Meta', 'https://meta.com'],
    ['Certified Kubernetes Administrator (CKA)', 'CNCF', 'https://cncf.io'],
    ['Certified Kubernetes Application Developer (CKAD)', 'CNCF', 'https://cncf.io'],
    ['Docker Certified Associate (DCA)', 'Docker', 'https://docker.com'],
    ['Project Management Professional (PMP)', 'PMI', 'https://pmi.org'],
    ['Certified ScrumMaster (CSM)', 'Scrum.org', 'https://scrum.org'],
    ['MongoDB Certified Developer Associate', 'MongoDB', 'https://mongodb.com'],
    ['ISTQB Certified Tester', 'ISTQB', 'https://istqb.org'],
    ['TensorFlow Developer Certificate', 'Google', 'https://tensorflow.org'],
    ['Python Institute PCAP', 'Python Institute', 'https://python.org'],
    ['HashiCorp Certified: Terraform Associate', 'HashiCorp', 'https://hashicorp.com']
  ];

  const certs = [...coreCerts];
  let certId = 5;

  for (let i = 16; i <= 115; i++) {
    const numCerts = rng.randRange(2, 5);
    const chosenIndices = [];
    while (chosenIndices.length < numCerts) {
      const idx = rng.randRange(0, certTemplates.length);
      if (!chosenIndices.includes(idx)) chosenIndices.push(idx);
    }

    chosenIndices.forEach(idx => {
      const tpl = certTemplates[idx];
      const cName = tpl[0];
      const cIssuer = tpl[1];
      const cUrl = tpl[2];
      
      const startTimestamp = new Date('2020-01-01').getTime();
      const endTimestamp = new Date('2025-06-30').getTime();
      const randomTimestamp = rng.randRange(startTimestamp, endTimestamp);
      const cDate = new Date(randomTimestamp).toISOString().split('T')[0];

      const isApproved = rng.randRange(1, 11) <= 8;
      const status = isApproved ? 'approved' : 'pending';
      
      const delayDays = rng.randRange(2, 11);
      const reviewTimestamp = randomTimestamp + (delayDays * 24 * 60 * 60 * 1000);
      const reviewedAt = isApproved ? new Date(reviewTimestamp).toISOString().replace('T', ' ').substring(0, 19) : null;
      const reviewedBy = isApproved ? 'hr_manager' : null;

      certs.push([certId++, i, cName, cIssuer, cDate, cUrl, status, reviewedAt, reviewedBy]);
    });
  }

  const certStmt = db.prepare("INSERT INTO certifications (certid, empid, name, issuer, date, url, status, reviewedAt, reviewedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  certs.forEach(row => certStmt.run(row));
  certStmt.finalize();

  // Seeding Experiences
  const exps = [
    [1, 1, 'Infosys Ltd', 'Software Developer', '2018-01', '2020-01', 'Java backend development for banking systems', 'approved'],
    [2, 3, 'Wipro', 'Tech Lead', '2016-06', '2019-06', 'Led team of 8 developers on e-commerce platform', 'approved'],
    [3, 5, 'TCS', 'Senior Developer', '2015-04', '2018-09', 'Microservices architecture for telecom client', 'approved'],
    [4, 9, 'HCL Technologies', 'Principal Engineer', '2012-04', '2017-04', 'Full-stack enterprise application development', 'approved']
  ];
  const expStmt = db.prepare("INSERT INTO experiences (expid, empid, company, role, from_date, to_date, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  exps.forEach(row => expStmt.run(row));
  expStmt.finalize();

  // Seeding Messages
  const messages = [
    [1, 1, 'team_alpha_001', 'Rahul Mehta', 'Good morning team! Ready to kick off Sprint 3 today?', '2026-06-25 09:00:00', 'team'],
    [2, 1, 'team_alpha_003', 'Aditya Sharma', 'Morning Rahul! Yes, backend APIs for cart module are ready for testing.', '2026-06-25 09:05:00', 'team'],
    [3, 1, 'team_alpha_005', 'Sneha Patel', 'Great! I will start writing test cases for the cart module today.', '2026-06-25 09:10:00', 'team'],
    [4, 1, 'team_alpha_002', 'Rajesh Gupta', 'The React components for product listing are merged to main. Please review.', '2026-06-25 10:30:00', 'team'],
    [5, 1, 'team_alpha_004', 'Vikram Singh', 'CI/CD pipeline updated. New build deploys to staging in 10 mins.', '2026-06-25 11:00:00', 'team']
  ];
  const msgStmt = db.prepare("INSERT INTO messages (msgid, teamid, from_userid, from_name, content, timestamp, type) VALUES (?, ?, ?, ?, ?, ?, ?)");
  messages.forEach(row => msgStmt.run(row));
  msgStmt.finalize();

  // Seeding Direct Messages
  const dms = [
    [1, 'team_alpha_001', 'Rahul Mehta', 'hr_manager', 'Kavya Menon (HR Head)', 'Hi Kavya, can we discuss the project timeline extension?', '2026-06-24 14:00:00', 1],
    [2, 'hr_manager', 'Kavya Menon (HR Head)', 'team_alpha_001', 'Rahul Mehta', 'Sure Rahul! Let us schedule a call tomorrow at 10 AM.', '2026-06-24 14:30:00', 1]
  ];
  const dmStmt = db.prepare("INSERT INTO direct_messages (dmid, from_userid, from_name, to_userid, to_name, content, timestamp, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  dms.forEach(row => dmStmt.run(row));
  dmStmt.finalize();

  // Seeding Notifications
  const notifs = [
    [1, 'emp_003', 'hr_manager', 'Kavya Menon (HR Head)', '🎯 Team Assignment', 'You have been selected for Project: E-Commerce Platform Rebuild. Your team login: team_alpha_001 / alpha@2026', 'team_assignment', '2025-12-20 10:00:00', 0],
    [2, 'emp_011', 'hr_manager', 'Kavya Menon (HR Head)', '🎯 Team Assignment', 'You have been selected for Project: E-Commerce Platform Rebuild. Your team login: team_alpha_002 / alpha@2026', 'team_assignment', '2025-12-20 10:00:00', 1],
    [3, 'emp_001', 'hr_manager', 'Kavya Menon (HR Head)', '🎯 Team Assignment', 'You have been selected for Project: E-Commerce Platform Rebuild. Your team login: team_alpha_003 / alpha@2026', 'team_assignment', '2025-12-20 10:00:00', 1],
    [4, 'emp_005', 'hr_manager', 'Kavya Menon (HR Head)', '🎯 Team Assignment', 'You have been selected for Project: E-Commerce Platform Rebuild. Your team login: team_alpha_004 / alpha@2026', 'team_assignment', '2025-12-20 10:00:00', 0],
    [5, 'emp_004', 'hr_manager', 'Kavya Menon (HR Head)', '🎯 Team Assignment', 'You have been selected for Project: E-Commerce Platform Rebuild. Your team login: team_alpha_005 / alpha@2026', 'team_assignment', '2025-12-20 10:00:00', 0],
    [6, 'emp_001', 'hr_manager', 'Kavya Menon (HR Head)', '✅ Certification Approved', 'Your certification "AWS Certified Developer" has been approved and added to your profile.', 'approval', '2023-06-20 09:00:00', 1],
    [7, 'admin', 'hr_manager', 'Kavya Menon (HR Head)', '📋 New Project Created', 'Project "Banking Mobile App" has been created and is in planning phase.', 'info', '2026-01-05 11:00:00', 0]
  ];
  const notifStmt = db.prepare("INSERT INTO notifications (notifid, to_userid, from_userid, from_name, title, content, type, timestamp, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  notifs.forEach(row => notifStmt.run(row));
  notifStmt.finalize();

  // Seeding Requests
  const reqs = [
    [1, 7, 'emp_007', 'certification', 'pending', '2026-06-25 08:00:00', null, null, '', '{"name":"React Developer Certification","issuer":"Meta","date":"2026-06-20","url":"https://meta.com/cert"}'],
    [2, 2, 'emp_002', 'experience', 'pending', '2026-06-24 15:00:00', null, null, '', '{"company":"DesignStudio","role":"Senior Designer","from":"2019-01","to":"2021-03","description":"Led UX redesign for fintech startup"}'],
    [3, 1, 'emp_001', 'profile', 'approved', '2026-06-10 10:00:00', '2026-06-11 09:00:00', 'hr_manager', 'Looks good!', '{"phone":"9999999999","designation":"Lead Backend Engineer"}']
  ];
  const reqStmt = db.prepare("INSERT INTO requests (reqid, empid, userid, type, status, submittedAt, reviewedAt, reviewedBy, notes, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  reqs.forEach(row => reqStmt.run(row));
  reqStmt.finalize();

  // Seeding Tasks (includes priority and notes)
  const tasks = [
    [1, 1, 1, 3, 'Design database schema', 'Design relational database schema and review indexing strategies.', 'completed', 'medium', null, '2026-02-15', '2026-01-20 09:00:00'],
    [2, 1, 1, 11, 'Build Frontend React components', 'Develop key landing pages, auth widgets, and dashboard components.', 'in_progress', 'high', null, '2026-06-30', '2026-01-22 10:00:00'],
    [3, 1, 1, 5, 'Set up CI/CD pipeline', 'Configure GitHub Actions and target deployment environment.', 'pending', 'low', null, '2026-07-15', '2026-01-23 11:00:00'],
    [4, 1, 1, 4, 'Write integration tests', 'Write Cypress and Jest test cases for login and profile settings.', 'pending', 'medium', null, '2026-07-20', '2026-01-24 14:00:00']
  ];
  const taskStmt = db.prepare("INSERT INTO tasks (taskid, projectid, teamid, assigned_to, title, description, status, priority, notes, due_date, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  tasks.forEach(row => taskStmt.run(row));
  taskStmt.finalize();

  // Seeding Resumes
  const resumes = [
    [1, 1, 'aditya_sharma_resume.pdf', '/uploads/resumes/aditya_sharma_resume.pdf', '2026-01-10 10:00:00', 85, 'approved', 1],
    [2, 2, 'priya_nair_resume.pdf', '/uploads/resumes/priya_nair_resume.pdf', '2026-02-12 11:30:00', 78, 'approved', 1],
    [3, 3, 'rahul_mehta_resume.pdf', '/uploads/resumes/rahul_mehta_resume.pdf', '2026-01-05 09:15:00', 92, 'approved', 1],
    [4, 4, 'sneha_patel_resume.pdf', '/uploads/resumes/sneha_patel_resume.pdf', '2026-03-20 14:00:00', 64, 'approved', 1],
    [5, 5, 'vikram_singh_resume.pdf', '/uploads/resumes/vikram_singh_resume.pdf', '2026-01-15 15:45:00', 89, 'approved', 1]
  ];
  const resumeStmt = db.prepare("INSERT INTO resumes (resumeid, empid, filename, filepath, uploaded_at, ats_score, status, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  resumes.forEach(row => resumeStmt.run(row));
  resumeStmt.finalize();

  // Seeding Attendance Logs
  const attendanceLogs = [];
  let attId = 1;
  const months = ['2026-04', '2026-05', '2026-06'];
  for (let i = 1; i <= 15; i++) {
    months.forEach(m => {
      const attPct = (90 + rng.next() * 10).toFixed(1);
      const leaves = rng.randRange(0, 4);
      const sick = rng.randRange(0, Math.max(1, leaves));
      const tr = rng.randRange(0, 3);
      attendanceLogs.push([attId++, i, m, parseFloat(attPct), leaves, sick, tr]);
    } );
  }
  const attStmt = db.prepare("INSERT INTO attendance_logs (logid, empid, month, attendance_pct, leaves_taken, sick_leaves, training_days) VALUES (?, ?, ?, ?, ?, ?, ?)");
  attendanceLogs.forEach(row => attStmt.run(row));
  attStmt.finalize();

  // Seeding Training Programs
  const trainings = [
    [1, 'AWS Certified Solutions Architect', 'Cloud Architecture Training', 'Cloud', '40 hours', 1, 'in_progress', 45],
    [2, 'React & Redux State Best Practices', 'Advanced UI development techniques', 'Web Development', '20 hours', 7, 'completed', 100],
    [3, 'Securing Node.js REST APIs', 'Vulnerabilities and security mitigations', 'Security', '16 hours', 5, 'assigned', 0],
    [4, 'Generative AI Foundations & LLMs', 'Using OpenAI API and TensorFlow', 'AI Skills', '30 hours', 3, 'in_progress', 75],
    [5, 'Database Tuning & Indexing', 'MySQL and PostgreSQL query tuning', 'Database', '12 hours', 11, 'completed', 100],
    [6, 'Docker & Kubernetes in Production', 'Container orchestration bootcamp', 'DevOps', '32 hours', 13, 'in_progress', 20]
  ];
  const trainStmt = db.prepare("INSERT INTO training_programs (courseid, title, description, category, duration, assigned_to, status, learning_progress) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  trainings.forEach(row => trainStmt.run(row));
  trainStmt.finalize();

  // Seeding Calendar Events
  const calendarEvents = [
    [1, 'E-Commerce Platform Rebuild Sprint Review', 'meeting', '2026-07-10 10:00:00', '2026-07-10 11:30:00', 'Sprint demo of frontend features', 1],
    [2, 'DevOps Pipeline Launch Deadline', 'deadline', '2026-07-15 18:00:00', null, 'Final code merge due', 1],
    [3, 'Rahul Mehta Annual Performance Review', 'review', '2026-07-20 14:00:00', '2026-07-20 15:00:00', 'One-on-one review session', null],
    [4, 'Advanced Kubernetes Bootcamp', 'training', '2026-07-12 09:00:00', '2026-07-14 17:00:00', 'Hands-on orchestration bootcamp', null],
    [5, 'Suresh Babu Annual Leave', 'leave', '2026-07-25 00:00:00', '2026-07-29 23:59:59', 'Vacation approved', null]
  ];
  const calStmt = db.prepare("INSERT INTO calendar_events (eventid, title, type, start_date, end_date, description, projectid) VALUES (?, ?, ?, ?, ?, ?, ?)");
  calendarEvents.forEach(row => calStmt.run(row));
  calStmt.finalize();

  // Seeding Broadcasts
  const broadcasts = [
    [1, 'Q3 Client Requirements & Scoping Strategy', 'Broadcast to all managers detailing requirements guidelines.', 'broadcast', 'hr_manager', '2026-07-01 10:00:00'],
    [2, 'Mandatory AWS Cloud Certification Incentives', 'Register for courses and claim certificate vouchers.', 'broadcast', 'admin', '2026-07-05 14:00:00'],
    [3, 'Sprint Planning Meeting Invitation', 'Join sprint layout planning on Teams workspace.', 'invitation', 'hr_manager', '2026-07-07 09:30:00']
  ];
  const bcastStmt = db.prepare("INSERT INTO communication_broadcasts (broadcastid, title, content, type, sent_by, sent_at) VALUES (?, ?, ?, ?, ?, ?)");
  broadcasts.forEach(row => bcastStmt.run(row));
  bcastStmt.finalize();

  // Seeding Performance Reviews
  const reviews = [
    [1, 1, 'employee', 8.5, '2026-Q2', 'Demonstrates high skills in cloud architectures and React layouts.', 'hr_manager', '2026-07-01 09:00:00'],
    [2, 3, 'teamhead', 9.0, '2026-Q2', 'Strong leadership skills matching. Kept sprint schedule on track.', 'hr_manager', '2026-07-01 10:00:00'],
    [3, 5, 'employee', 8.9, '2026-Q2', 'Exceptional database designs and docker configuration builds.', 'hr_manager', '2026-07-01 11:00:00'],
    [4, 11, 'employee', 7.8, '2026-Q2', 'Delivered sprint items on time. Can improve QA reviews.', 'hr_manager', '2026-07-02 09:00:00']
  ];
  const reviewStmt = db.prepare("INSERT INTO performance_reviews (reviewid, target_id, target_type, rating, period, feedback, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  reviews.forEach(row => reviewStmt.run(row));
  reviewStmt.finalize();

  // Seeding Timesheets (for M.Tech refactoring)
  const timesheets = [
    [1, 1, 1, 1, 8.0, '2026-07-10', 'Frontend component designs', 'approved', 'hr_manager', '2026-07-11 10:00:00'],
    [2, 7, 2, 1, 6.5, '2026-07-11', 'CSS styling and layout integration', 'pending', null, null],
    [3, 13, 3, 1, 7.5, '2026-07-12', 'Database tuning and index setups', 'pending', null, null]
  ];
  const tsheetStmt = db.prepare("INSERT INTO timesheets (timesheetid, empid, taskid, projectid, hours, date, description, status, approved_by, approved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  timesheets.forEach(row => tsheetStmt.run(row));
  tsheetStmt.finalize();

  // Seeding System Settings (for M.Tech enterprise integration)
  const systemSettings = [
    ['session_timeout_mins', '15', 'User session inactivity expiration threshold'],
    ['max_failed_attempts', '5', 'Account lock lockout threshold limit'],
    ['token_duration_hours', '24', 'JSON Web Token refresh key lifespan'],
    ['maintenance_mode', 'false', 'Flag to toggle global maintenance layout'],
    ['weight_skill_overlap', '0.4', 'Weight for Jaccard tech overlap similarity score'],
    ['weight_certification', '0.2', 'Weight for approved professional credentials count'],
    ['weight_rank', '0.2', 'Weight for designation/seniority level rank mapping'],
    ['weight_performance', '0.2', 'Weight for rolling performance review scorecard average'],
    ['availability_penalty', '40', 'Penalty deducted for double-booking or busy allocations']
  ];
  const settingsStmt = db.prepare("INSERT INTO system_settings (setting_key, setting_val, description) VALUES (?, ?, ?)");
  systemSettings.forEach(row => settingsStmt.run(row));
  settingsStmt.finalize();

  // Seeding Candidates (Recruitment pipeline)
  const candidates = [
    [1, 'Rohan Kapoor', 'rohan@gmail.com', '9898989801', 'Applied', 'React, Node, SQLite', '3 years', '/uploads/cv/rohan.pdf'],
    [2, 'Simran Jeet', 'simran@gmail.com', '9898989802', 'Reviewing', 'Flutter, Python, AWS', '4 years', '/uploads/cv/simran.pdf'],
    [3, 'Varun Dhawan', 'varun@gmail.com', '9898989803', 'Interviewing', 'DevOps, Docker, CI/CD', '6 years', '/uploads/cv/varun.pdf'],
    [4, 'Alia Bhatt', 'alia@gmail.com', '9898989804', 'Offered', 'UX Design, Figma, Adobe XD', '5 years', '/uploads/cv/alia.pdf']
  ];
  const candidateStmt = db.prepare("INSERT INTO candidates (candidateid, name, email, phone, status, skills, experience, resume_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  candidates.forEach(row => candidateStmt.run(row));
  candidateStmt.finalize();

  // Seeding Peer Reviews (360 feedback)
  const peerReviews = [
    [1, 7, 1, 1, 9.0, 'Aditya is a highly detail-oriented frontend developer. Great work on React component modules.', '2026-07-11 12:00:00'],
    [2, 13, 7, 1, 8.5, 'Kiran delivered the layout styles on time. Coordinates well with team heads.', '2026-07-12 14:30:00']
  ];
  const peerStmt = db.prepare("INSERT INTO peer_reviews (reviewid, reviewer_empid, target_empid, projectid, rating, feedback, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  peerReviews.forEach(row => peerStmt.run(row));
  peerStmt.finalize();

  // Seeding Payments/Bonuses
  const samplePayments = [
    [1, 3, null, 1, 15000.00, 'bonus', 'completed'],
    [2, 3, null, 2, 0.00, 'bonus', 'pending'],
    [3, null, 1, 1, 8000.00, 'salary', 'completed'],
    [4, null, 11, 1, 7500.00, 'salary', 'completed']
  ];
  const payStmt = db.prepare("INSERT INTO payments (id, team_head_id, employee_id, project_id, amount, type, status) VALUES (?, ?, ?, ?, ?, ?, ?)");
  samplePayments.forEach(row => payStmt.run(row));
  payStmt.finalize();

  // Seeding Project Milestones
  const sampleMilestones = [
    [1, 1, 'Architecture Design & Setup', 'Initialize setup and database layout', '2026-07-20', 'completed', 20, '2026-07-12'],
    [2, 1, 'MCDA Search Logic Implementation', 'AI profile recommendations engine', '2026-07-28', 'in_progress', 30, null],
    [3, 1, 'Security Sentinel Firewalls', 'Engage intrusion detection shield', '2026-08-15', 'pending', 50, null],
    [4, 2, 'Design System Alignment', 'V2 styles integration with widgets', '2026-07-22', 'completed', 40, '2026-07-11']
  ];
  const milestoneStmt = db.prepare("INSERT INTO project_milestones (milestoneid, projectid, title, description, due_date, status, percentage_weight, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  sampleMilestones.forEach(row => milestoneStmt.run(row));
  milestoneStmt.finalize();

  // Seeding AI MCDA Runs
  const sampleMcdaRuns = [
    [1, 1, '2026-07-12 10:45:00', 40.0, 30.0, 30.0, 94.2, 5],
    [2, 1, '2026-07-13 14:12:30', 50.0, 20.0, 30.0, 91.5, 4],
    [3, 2, '2026-07-12 11:30:15', 40.0, 30.0, 30.0, 88.7, 3]
  ];
  const mcdaStmt = db.prepare("INSERT INTO ai_mcda_runs (runid, projectid, run_timestamp, skill_weight, cert_weight, penalty_weight, best_fit_score, allocated_members_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  sampleMcdaRuns.forEach(row => mcdaStmt.run(row));
  mcdaStmt.finalize();

  db.run("SELECT 1", () => {
    db.close((err) => {
      if (err) console.error("Error closing database:", err.message);
      else console.log("Database connection closed safely.");
    });
  });
});
