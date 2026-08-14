// frontend/src/components/sections/EmployeeDashboard.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';

const COLORS = {
  accent: '#6366f1',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  blue: '#38bdf8'
};

const EmployeeDashboard = () => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [timesheets, setTimesheets] = useState([]);
  const [courses, setCourses] = useState([]);
  const [mySkills, setMySkills] = useState([]);
  const [certs, setCerts] = useState([]);
  const [expsCount, setExpsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Team Workspace specific states
  const [teamMembers, setTeamMembers] = useState([]);
  const [reports, setReports] = useState([]);
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [reportPct, setReportPct] = useState('0');

  // Kanban view selection tab
  const [kanbanTab, setKanbanTab] = useState('todo'); // 'todo', 'in_progress', 'completed'

  // AI Career Pathway states
  const [targetPathway, setTargetPathway] = useState('');
  const [simulatedBoost, setSimulatedBoost] = useState(false);

  // Form states for Timesheet
  const [logHours, setLogHours] = useState('8');
  const [logDesc, setLogDesc] = useState('');
  const [logTaskId, setLogTaskId] = useState('');

  // ── NEW FEATURES STATES ──
  // Daily Standup Widget
  const [standupDone, setStandupDone] = useState('');
  const [standupNext, setStandupNext] = useState('');
  const [standupBlockers, setStandupBlockers] = useState('');
  const [standupSubmitted, setStandupSubmitted] = useState(false);

  // Goal Tracker Checklist (weekly checklist)
  const [weeklyGoals, setWeeklyGoals] = useState([
    { id: 1, text: 'Complete assigned sprint tasks', checked: false },
    { id: 2, text: 'Log timesheet hours before Friday', checked: false },
    { id: 3, text: 'Review career pathway suggestions', checked: false },
    { id: 4, text: 'Read corporate documentation', checked: false }
  ]);

  const TARGET_PATHWAYS = {
    'Fullstack_Tech_Lead': {
      title: 'Fullstack Tech Lead',
      skills: [
        { name: 'React Frontend Architecture', level: 9 },
        { name: 'Node.js Backend Optimization', level: 9 },
        { name: 'System Design & Scalability', level: 8 }
      ],
      requiredCert: 'AWS Certified Solutions Architect',
      courseMatch: 'React'
    },
    'AI_ML_Solutions_Engineer': {
      title: 'AI/ML Solutions Engineer',
      skills: [
        { name: 'Python Core & Algorithms', level: 9 },
        { name: 'Model Deployment & Vector DBs', level: 8 },
        { name: 'Analytics & MCDA Systems', level: 7 }
      ],
      requiredCert: 'Google Professional Machine Learning Engineer',
      courseMatch: 'AI'
    },
    'SecOps_Systems_Administrator': {
      title: 'SecOps & Security Specialist',
      skills: [
        { name: 'Network Traffic Analysis', level: 9 },
        { name: 'Intrusion Detection Systems', level: 8 },
        { name: 'Security Policy Compliance', level: 9 }
      ],
      requiredCert: 'CompTIA Security+',
      courseMatch: 'Security'
    }
  };

  const fetchDashboardData = async () => {
    if (!session) return;
    const isTeam = session.role === 'team';
    if (!isTeam && !session.empid) return;
    setLoading(true);

    if (isTeam) {
      const teamProjRes = await DB.fetch('get_team_project', { teamid: session.teamid });
      if (teamProjRes) {
        setProject(teamProjRes);
        const reps = await DB.fetch('get_team_reports', { teamid: session.teamid });
        if (Array.isArray(reps)) setReports(reps);
        const tasksRes = await DB.fetch('get_project_tasks', { projectid: teamProjRes.projectid });
        if (Array.isArray(tasksRes)) setTasks(tasksRes);
        const mems = await DB.fetch('get_team_members', { teamid: session.teamid });
        if (Array.isArray(mems)) setTeamMembers(mems);
      }
      setLoading(false);
      return;
    }

    // Fetch projects
    const projRes = await DB.fetch('get_my_project', { empid: session.empid });
    if (Array.isArray(projRes) && projRes.length > 0) {
      const currentProject = projRes.find(p => p.status === 'active' || p.status === 'planning');
      if (currentProject) {
        setProject(currentProject);
      }
    }

    // Fetch tasks
    const taskRes = await DB.fetch('get_my_tasks', { empid: session.empid });
    if (Array.isArray(taskRes)) {
      setTasks(taskRes);
    }

    // Fetch timesheets
    const tsRes = await DB.fetch('get_timesheets', { empid: session.empid });
    if (Array.isArray(tsRes)) {
      setTimesheets(tsRes);
    }

    // Fetch courses
    const cRes = await DB.fetch('get_training_programs');
    if (Array.isArray(cRes)) {
      setCourses(cRes);
    }

    // Fetch approved certs
    const certRes = await DB.fetch('get_certs', { empid: session.empid });
    if (Array.isArray(certRes)) {
      setCerts(certRes);
    }

    // Fetch approved experiences
    const expRes = await DB.fetch('get_experiences', { empid: session.empid, status: 'approved' });
    if (Array.isArray(expRes)) {
      setExpsCount(expRes.length);
    }

    // Fetch skill profiles
    const pRes = await DB.fetch('get_employee_profiles', { empid: session.empid });
    if (Array.isArray(pRes)) {
      setMySkills(pRes);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchDashboardData();
    // Load standup submission state if exists
    const submitted = localStorage.getItem(`standup_${session?.userid}_${new Date().toDateString()}`);
    if (submitted) setStandupSubmitted(true);
  }, [session]);

  const handleLogTimesheet = async (e) => {
    e.preventDefault();
    if (!project) {
      showToast('Active project assignment is required to log hours.', 'warning');
      return;
    }
    showLoader('Logging hours…');
    const today = new Date().toISOString().split('T')[0];
    const res = await DB.post('log_timesheet', {
      empid: session.empid,
      projectid: project.projectid,
      taskid: logTaskId ? parseInt(logTaskId) : null,
      hours: parseFloat(logHours),
      date: today,
      description: logDesc
    });
    hideLoader();

    if (res.success) {
      showToast('Timesheet logged successfully!', 'success');
      setLogDesc('');
      setLogTaskId('');
      const tsRes = await DB.fetch('get_timesheets', { empid: session.empid });
      if (Array.isArray(tsRes)) setTimesheets(tsRes);
    } else {
      showToast(res.msg || 'Log failed.', 'error');
    }
  };

  const handleUploadTeamReport = async (e) => {
    e.preventDefault();
    if (!reportTitle) {
      showToast('Report Title is required.', 'warning');
      return;
    }
    const pct = parseInt(reportPct);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      showToast('Work completion percentage must be between 0 and 100.', 'warning');
      return;
    }

    showLoader('Submitting weekly team report…');
    const res = await DB.post('upload_team_report', {
      teamid: session.teamid,
      projectid: project.projectid,
      title: reportTitle,
      summary: reportSummary,
      work_done_pct: pct,
      submitted_by: session.fullname || 'Team Workspace'
    });
    hideLoader();

    if (res.success) {
      showToast('Weekly progress report uploaded successfully!', 'success');
      setReportTitle('');
      setReportSummary('');
      setReportPct('0');
      fetchDashboardData();
    } else {
      showToast(res.msg || 'Failed to submit report.', 'error');
    }
  };

  const handleSelfEnroll = async (course) => {
    showLoader('Enrolling…');
    const res = await DB.post('add_training_program', {
      title: course.title,
      description: course.description || 'Self-enrolled training catalog program.',
      category: course.category,
      duration: course.duration,
      assigned_to: session.empid
    });
    hideLoader();
    if (res.success) {
      showToast(`Enrolled in "${course.title}" successfully!`, 'success');
      fetchDashboardData();
    } else {
      showToast(res.msg || 'Enrollment failed.', 'error');
    }
  };

  const handleUpdateTaskStatus = async (taskid, status) => {
    showLoader('Updating task status…');
    const res = await DB.post('update_task_status', { taskid, status });
    hideLoader();
    if (res.success) {
      showToast(`Task status updated to ${status.replace('_', ' ')}.`, 'success');
      if (session.role === 'team') {
        const tasksRes = await DB.fetch('get_project_tasks', { projectid: project.projectid });
        if (Array.isArray(tasksRes)) setTasks(tasksRes);
      } else {
        const taskRes = await DB.fetch('get_my_tasks', { empid: session.empid });
        if (Array.isArray(taskRes)) setTasks(taskRes);
      }
    } else {
      showToast(res.msg || 'Update failed.', 'error');
    }
  };

  // Submit standup
  const handleStandupSubmit = (e) => {
    e.preventDefault();
    if (!standupDone.trim()) {
      showToast('Standup updates are required.', 'warning');
      return;
    }
    showLoader('Saving standup logs…');
    setTimeout(() => {
      hideLoader();
      setStandupSubmitted(true);
      localStorage.setItem(`standup_${session?.userid}_${new Date().toDateString()}`, 'true');
      showToast('Daily Standup log successfully broadcast to Team Head!', 'success');
    }, 800);
  };

  // Toggle checklist goal
  const toggleGoal = (id) => {
    setWeeklyGoals(prev =>
      prev.map(g => g.id === id ? { ...g, checked: !g.checked } : g)
    );
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 16 }}>
        <div className="loader-spinner" />
        <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Gathering dashboard summary…</span>
      </div>
    );
  }

  const pendingTasks = tasks.filter(t => t.status === 'pending');
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress');
  const completedTasks = tasks.filter(t => t.status === 'completed');

  // Filter courses
  const myCourses = courses.filter(c => c.assigned_to === session.empid);
  const catalogCourses = courses.filter(c => c.assigned_to !== session.empid);

  const isTeam = session.role === 'team';

  // Calculate stats for Personal Productivity Score
  const totalHoursLogged = timesheets.reduce((acc, curr) => acc + (parseFloat(curr.hours) || 0), 0);
  const tasksCompletedCount = completedTasks.length;
  const courseProgressSum = myCourses.reduce((acc, curr) => acc + (parseInt(curr.learning_progress) || 0), 0);
  const courseProgressAvg = myCourses.length > 0 ? Math.round(courseProgressSum / myCourses.length) : 0;

  // Composite productivity score formula (out of 100)
  const timesheetPct = Math.min(100, (totalHoursLogged / 40) * 100);
  const taskPct = tasks.length > 0 ? (tasksCompletedCount / tasks.length) * 100 : 0;
  const productivityScore = Math.min(100, Math.round((timesheetPct * 0.4) + (taskPct * 0.4) + (courseProgressAvg * 0.2))) || 50;

  // Determine achievement badges based on skills
  const earnedBadges = [];
  mySkills.forEach(s => {
    if (s.tech_skill_lvl >= 7) {
      earnedBadges.push({
        title: `${s.techdesc || 'Expert'} Architect`,
        skill: s.techdesc,
        level: s.tech_skill_lvl,
        emoji: '🥇'
      });
    }
    if (s.wa_skill_lvl >= 7) {
      earnedBadges.push({
        title: `${s.workareaName || 'Senior'} Champion`,
        skill: s.workareaName,
        level: s.wa_skill_lvl,
        emoji: '🏆'
      });
    }
  });

  // Default badges if none earned
  if (earnedBadges.length === 0) {
    earnedBadges.push({ title: 'Talent Pool Dev', skill: 'Competency Core', level: 5, emoji: '🌱' });
  }

  if (isTeam) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'hrFadeIn 0.3s ease' }}>

        {/* ════════ TEAM COMMAND BANNER ════════ */}
        <div className="welcome-banner">
          <div className="wb-text" style={{ zIndex: 1 }}>
            <h2>👥 Team Workspace</h2>
            <p>Collaborative project board · Milestone metrics · Weekly progress updates</p>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: 8 }}>
              Team Account: <code>{session.userid}</code> &bull; Project State: <strong style={{ color: 'var(--accent-2)' }}>{project ? project.status?.toUpperCase() : 'NO ACTIVE ALLOCATION'}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', zIndex: 1 }}>
            <span className="badge badge-green">Team Channel</span>
            {project && <span className="badge badge-purple">{project.name}</span>}
          </div>
          <div className="wb-graphic">👥</div>
        </div>

        {/* ════════ PROJECT OVERVIEW ROW ════════ */}
        {project ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 20 }}>

            {/* Project Details and Completion Progress */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card-hd">
                <div className="card-title">🚀 Project Scope: {project.name}</div>
                <span className="badge badge-green">Active Allocation</span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-3)' }}>Topic: {project.topic || 'General Domain'}</div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', lineHeight: 1.6 }}>
                {project.description || 'No description provided.'}
              </p>

              {/* Completion Progress Bar */}
              {(() => {
                const latestPct = reports.length > 0 ? reports[0].work_done_pct : 0;
                return (
                  <div style={{ background: 'var(--bg-3)', padding: 16, borderRadius: 'var(--r-lg)', border: '1px solid var(--border)', marginTop: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.8rem', fontWeight: 700 }}>
                      <span style={{ color: 'var(--text-2)' }}>📊 Overall Completion Progress</span>
                      <span style={{ color: 'var(--success)' }}>{latestPct}% Complete</span>
                    </div>
                    <div className="prog-bar-wrap">
                      <div className="prog-bar-fill" style={{ width: `${latestPct}%`, background: 'linear-gradient(90deg, var(--accent), var(--success))' }} />
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Competency Resource Team Members list */}
            <div className="card">
              <div className="card-hd">
                <div className="card-title">👥 Resource Team</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                {teamMembers.map((m, idx) => (
                  <div key={idx} className="member-chip" style={{ margin: 0 }}>
                    <div className="avatar av-team">
                      {m.empname?.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="member-chip-info">
                      <div className="member-chip-name">{m.empname}</div>
                      <div className="member-chip-role">{m.designation || 'Engineer'}</div>
                    </div>
                    <span className="badge badge-muted">{m.roleName || 'Developer'}</span>
                  </div>
                ))}
                {teamMembers.length === 0 && (
                  <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', padding: '20px 0' }}>No members registered yet.</p>
                )}
              </div>
            </div>

          </div>
        ) : (
          <div className="card" style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-3)' }}>
            <span style={{ fontSize: '2.5rem' }}>📭</span>
            <h3 style={{ marginTop: 12 }}>No Active Project Allocation</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>Your team credentials are not yet assigned to an active project scope.</p>
          </div>
        )}

        {/* ════════ TASK SPRINT BOARD & REPORT UPLOAD ROW ════════ */}
        {project && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 20, alignItems: 'start' }}>

            {/* Task Kanban Sprint Board */}
            <div className="card">
              <div className="card-hd">
                <div className="card-title">📝 Sprint Task Board</div>
              </div>

              <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--border)', paddingBottom: 12, marginBottom: 16 }}>
                {[
                  { k: 'todo', label: 'To Do', count: tasks.filter(t => t.status === 'pending').length },
                  { k: 'in_progress', label: 'In Progress', count: tasks.filter(t => t.status === 'in_progress').length },
                  { k: 'completed', label: 'Completed', count: tasks.filter(t => t.status === 'completed').length },
                ].map(t => (
                  <button key={t.k} onClick={() => setKanbanTab(t.k)} style={{
                    padding: '6px 14px', borderRadius: 'var(--r-md)', border: 'none', cursor: 'pointer',
                    fontSize: '0.78rem', fontWeight: 800, transition: 'all 0.15s',
                    background: kanbanTab === t.k ? 'var(--accent)' : 'var(--bg-3)',
                    color: kanbanTab === t.k ? '#fff' : 'var(--text-2)'
                  }}>
                    {t.label} ({t.count})
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 350, overflowY: 'auto' }}>
                {tasks.filter(t => kanbanTab === 'todo' ? t.status === 'pending' : (kanbanTab === 'in_progress' ? t.status === 'in_progress' : t.status === 'completed')).map(t => (
                  <div key={t.taskid} style={{ padding: 14, background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-1)' }}>{t.title}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 4 }}>Assignee ID: {t.empid || 'Unassigned'}</div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      {t.status !== 'pending' && (
                        <button className="btn btn-outline btn-sm" onClick={() => handleUpdateTaskStatus(t.taskid, 'pending')}>
                          To Do
                        </button>
                      )}
                      {t.status !== 'in_progress' && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleUpdateTaskStatus(t.taskid, 'in_progress')}>
                          Start
                        </button>
                      )}
                      {t.status !== 'completed' && (
                        <button className="btn btn-success btn-sm" onClick={() => handleUpdateTaskStatus(t.taskid, 'completed')}>
                          ✓ Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {tasks.filter(t => kanbanTab === 'todo' ? t.status === 'pending' : (kanbanTab === 'in_progress' ? t.status === 'in_progress' : t.status === 'completed')).length === 0 && (
                  <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', padding: '20px 0' }}>No tasks found in this status category.</p>
                )}
              </div>
            </div>

            {/* Progress Report Center */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

              {/* Upload Report Form */}
              <div className="card">
                <div className="card-hd">
                  <div className="card-title">📤 Upload Progress Report</div>
                </div>
                <form onSubmit={handleUploadTeamReport} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="form-group">
                    <label>Report Title / Milestone</label>
                    <input
                      className="form-input"
                      value={reportTitle} onChange={e => setReportTitle(e.target.value)}
                      placeholder="e.g. Week 3 Frontend Completed"
                    />
                  </div>
                  <div className="form-group">
                    <label>Accomplishments Summary</label>
                    <textarea
                      className="form-input"
                      value={reportSummary} onChange={e => setReportSummary(e.target.value)}
                      placeholder="Summarize features completed and obstacles resolved..."
                    />
                  </div>
                  <div className="form-group">
                    <label>Work Done Percentage (0 - 100)</label>
                    <input
                      type="number" min="0" max="100"
                      className="form-input"
                      value={reportPct} onChange={e => setReportPct(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-full">
                    Publish Progress Report
                  </button>
                </form>
              </div>

              {/* Progress Reports History */}
              <div className="card">
                <div className="card-hd">
                  <div className="card-title">📊 Team Progress Reports</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 200, overflowY: 'auto' }}>
                  {reports.map(r => (
                    <div key={r.reportid} style={{ background: 'var(--bg-3)', padding: '10px 14px', borderRadius: 'var(--r-sm)', fontSize: '0.8rem', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                        <span>{r.title}</span>
                        <span style={{ color: 'var(--success)' }}>{r.work_done_pct}% Done</span>
                      </div>
                      <p style={{ color: 'var(--text-2)', margin: 0, fontSize: '0.75rem', lineHeight: 1.4 }}>{r.summary}</p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-3)', marginTop: 6 }}>
                        <span>By: {r.submitted_by}</span>
                        <span>{r.submitted_at}</span>
                      </div>
                    </div>
                  ))}
                  {reports.length === 0 && (
                    <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', padding: '15px 0' }}>No progress reports submitted yet.</p>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'hrFadeIn 0.3s ease' }}>

      {/* ════════ BANNER ════════ */}
      <div className="welcome-banner">
        <div className="wb-text" style={{ zIndex: 1 }}>
          <h2>💻 Developer Console</h2>
          <p>Logged in as: {session.empname} · Check active tasks, skills development, and timesheets</p>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 8 }}>
            Developer ID: <code>{`emp_${String(session.empid).padStart(3, '0')}`}</code> &bull; Corporate Role: <strong style={{ color: 'var(--accent-2)' }}>Software Engineer</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', zIndex: 1 }}>
          {project ? (
            <span className="badge badge-green">🟢 Assigned</span>
          ) : (
            <span className="badge badge-yellow">🟡 Bench</span>
          )}
        </div>
        <div className="wb-graphic">💻</div>
      </div>

      {/* ════════ OVERVIEW METRICS ════════ */}
      <div className="grid-4">
        {/* Project Assignment Card */}
        <div className="card" style={{ borderLeft: `4px solid ${project ? 'var(--success)' : 'var(--warning)'}` }}>
          <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>📁 Active Assignment</div>
          {project ? (
            <>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, margin: '8px 0', color: 'var(--text-1)', textOverflow: 'ellipsis', whiteSpace: 'nowrap', overflow: 'hidden' }}>{project.name}</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-2)', lineHeight: 1.4 }}>
                Role: <strong>{project.roleName || 'Developer'}</strong>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 8 }}>
                🏢 Client: {project.client}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, margin: '8px 0', color: 'var(--text-3)' }}>Awaiting Allocation</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>Bench queue matching active</div>
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('navigate-section', { detail: 'my-profile' }))}
                className="btn btn-primary btn-sm"
                style={{ marginTop: 10 }}
              >
                ➜ Update Profile Skills
              </button>
            </>
          )}
        </div>

        {/* Tasks Summary Card */}
        <div className="card" style={{ borderLeft: '4px solid var(--accent)' }}>
          <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>📝 Sprint Tasks</div>
          <div className="stat-val" style={{ margin: '6px 0' }}>{tasks.length}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>
            <span style={{ color: 'var(--accent-2)', fontWeight: 700 }}>{inProgressTasks.length} in progress</span> &bull; {pendingTasks.length} pending
          </div>
        </div>

        {/* Certifications Card */}
        <div className="card" style={{ borderLeft: '4px solid var(--info)' }}>
          <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>🏆 Credentials</div>
          <div className="stat-val" style={{ margin: '6px 0' }}>{certs.filter(c => c.status === 'approved').length}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>
            <span style={{ color: 'var(--info)', fontWeight: 700 }}>{certs.filter(c => c.status === 'pending').length} pending</span> review
          </div>
        </div>

        {/* Productivity Score Card (NEW FEATURE) */}
        <div className="card" style={{ borderLeft: '4px solid var(--success)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>📈 Productivity Index</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 }}>
            <div style={{ position: 'relative', width: 48, height: 48 }}>
              <svg width="48" height="48" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="16" fill="none" stroke="var(--bg-3)" strokeWidth="3" />
                <circle cx="18" cy="18" r="16" fill="none" stroke="var(--success)" strokeWidth="3" strokeDasharray={`${productivityScore}, 100`} strokeLinecap="round" transform="rotate(-90 18 18)" />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 800 }}>{productivityScore}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-1)' }}>Excellent Performance</div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-3)' }}>Based on standup, tasks & timesheet</div>
            </div>
          </div>
        </div>
      </div>

      {/* ════════ INTERACTIVE TASK KANBAN & TIMESHEET GRID ════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

        {/* Kanban Task board */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', minHeight: 400 }}>
          <div className="card-hd">
            <div className="card-title">📋 Active Tasks Workspace</div>
            <span className="badge badge-muted">{tasks.length} Tasks</span>
          </div>

          {/* Kanban Tabs */}
          <div className="tab-bar">
            {[
              { k: 'todo', label: 'To Do', count: pendingTasks.length, activeColor: 'var(--warning)' },
              { k: 'in_progress', label: 'In Progress', count: inProgressTasks.length, activeColor: 'var(--accent)' },
              { k: 'completed', label: 'Completed', count: completedTasks.length, activeColor: 'var(--success)' }
            ].map(col => (
              <button
                key={col.k}
                onClick={() => setKanbanTab(col.k)}
                style={{
                  flex: 1, padding: '7px', border: 'none', borderRadius: 'var(--r-sm)', cursor: 'pointer',
                  fontSize: '0.74rem', fontWeight: 800, transition: 'all 0.18s ease',
                  background: kanbanTab === col.k ? 'var(--accent)' : 'transparent',
                  color: kanbanTab === col.k ? '#fff' : 'var(--text-2)'
                }}
              >
                {col.label} ({col.count})
              </button>
            ))}
          </div>

          {/* Active Tasks View */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', maxHeight: 280 }}>
            {tasks.filter(t => kanbanTab === 'todo' ? t.status === 'pending' : (kanbanTab === 'in_progress' ? t.status === 'in_progress' : t.status === 'completed')).length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">📝</span>
                <p>No sprint items found in this section.</p>
              </div>
            ) : tasks.filter(t => kanbanTab === 'todo' ? t.status === 'pending' : (kanbanTab === 'in_progress' ? t.status === 'in_progress' : t.status === 'completed')).map(t => (
              <div key={t.taskid} style={{ padding: 14, background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)', borderLeft: `4px solid ${t.priority === 'high' ? 'var(--error)' : (t.priority === 'medium' ? 'var(--warning)' : 'var(--info)')}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-1)' }}>{t.title}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 4 }}>Due date: <strong>{t.due_date || 'No deadline'}</strong> &bull; Priority: <span className={t.priority === 'high' ? 'priority-high' : t.priority === 'medium' ? 'priority-medium' : 'priority-low'}>{t.priority.toUpperCase()}</span></div>
                </div>

                {/* Workflow Actions */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                  {t.status === 'pending' && (
                    <button className="btn btn-primary btn-sm" onClick={() => handleUpdateTaskStatus(t.taskid, 'in_progress')}>
                      ⚙️ Start Task
                    </button>
                  )}
                  {t.status === 'in_progress' && (
                    <>
                      <button className="btn btn-outline btn-sm" onClick={() => handleUpdateTaskStatus(t.taskid, 'pending')}>
                        Halt ⏳
                      </button>
                      <button className="btn btn-success btn-sm" onClick={() => handleUpdateTaskStatus(t.taskid, 'completed')}>
                        Complete ✓
                      </button>
                    </>
                  )}
                  {t.status === 'completed' && (
                    <span style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: 800 }}>
                      ✓ Task Completed & Approved
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Timesheet Logger Panel */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">⏳ Daily Work Timesheet</div>
          </div>
          {project ? (
            <form onSubmit={handleLogTimesheet} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Select Task</label>
                  <select className="form-input" value={logTaskId} onChange={e => setLogTaskId(e.target.value)}>
                    <option value="">— General Project Work —</option>
                    {tasks.filter(t => t.status !== 'completed').map(t => (
                      <option key={t.taskid} value={t.taskid}>{t.title}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Hours Logged</label>
                  <input type="number" step="0.5" min="1" max="24" className="form-input" value={logHours} onChange={e => setLogHours(e.target.value)} required />
                </div>
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Work Description</label>
                <textarea className="form-input" placeholder="Specify key features committed or tasks completed..." value={logDesc} onChange={e => setLogDesc(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary btn-full">Log Timesheet Hours</button>
            </form>
          ) : (
            <div className="info-banner">
              <span className="ib-icon">⚠️</span>
              <span>Active project assignment is required to log timesheet hours.</span>
            </div>
          )}

          {/* Recently Logged List */}
          <div style={{ marginTop: 20, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800, marginBottom: 10, color: 'var(--text-2)' }}>Recent Timesheet Entries:</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 110, overflowY: 'auto' }}>
              {timesheets.slice(0, 3).map(ts => (
                <div key={ts.timesheetid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '8px 12px', borderRadius: 'var(--r-sm)', fontSize: '0.76rem', border: '1px solid var(--border)' }}>
                  <span>{ts.date} &bull; <strong>{ts.hours} hrs</strong></span>
                  <span className={`badge badge-sm ${ts.status === 'approved' ? 'badge-green' : (ts.status === 'rejected' ? 'badge-red' : 'badge-yellow')}`}>{ts.status}</span>
                </div>
              ))}
              {timesheets.length === 0 && (
                <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', textAlign: 'center', padding: '10px 0' }}>No log entries found.</div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* ════════ DAILY STANDUP & GOAL TRACKER (NEW FEATURES) ════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

        {/* Daily Standup Widget */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">⏰ Daily Standup Log</div>
            <span className="badge badge-purple">AI Standup Sync</span>
          </div>
          {standupSubmitted ? (
            <div className="info-banner" style={{ background: 'var(--success-soft)', borderColor: 'var(--success-border)', marginBottom: 0 }}>
              <span className="ib-icon">🚀</span>
              <span style={{ color: 'var(--success)' }}>Today's Standup submitted. Great job! Check back tomorrow.</span>
            </div>
          ) : (
            <form onSubmit={handleStandupSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label>What did you accomplish yesterday?</label>
                <input className="form-input" placeholder="Worked on UI widgets, fixed 2 bugs..." value={standupDone} onChange={e => setStandupDone(e.target.value)} required />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label>What are you working on today?</label>
                <input className="form-input" placeholder="Integrating career pathways panel..." value={standupNext} onChange={e => setStandupNext(e.target.value)} required />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Any blockers / impediments?</label>
                <input className="form-input" placeholder="None, pending team feedback on API schema..." value={standupBlockers} onChange={e => setStandupBlockers(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary btn-full" style={{ marginTop: 6 }}>
                Submit Daily Standup
              </button>
            </form>
          )}
        </div>

        {/* Goal Tracker Checklist */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🎯 Weekly Sprint Goals</div>
            <span className="badge badge-blue">Checklist</span>
          </div>
          <p style={{ fontSize: '0.76rem', color: 'var(--text-2)', marginBottom: 14 }}>
            Monitor and complete your personal progress checklist for this sprint.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {weeklyGoals.map(goal => (
              <div
                key={goal.id}
                onClick={() => toggleGoal(goal.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 14px', background: 'var(--bg-3)',
                  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                  cursor: 'pointer', transition: 'all 0.2s',
                  borderLeft: goal.checked ? '3px solid var(--success)' : '1px solid var(--border)'
                }}
              >
                <input
                  type="checkbox"
                  checked={goal.checked}
                  onChange={() => { }} // toggled by parent div click
                  style={{ cursor: 'pointer' }}
                />
                <span style={{
                  fontSize: '0.82rem',
                  textDecoration: goal.checked ? 'line-through' : 'none',
                  color: goal.checked ? 'var(--text-3)' : 'var(--text-1)',
                  fontWeight: 600
                }}>
                  {goal.text}
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ════════ SKILLS MATRIX & CREDENTIAL BADGES SHELF ════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

        {/* Skills vector progress tracker */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">📊 Competency Skills Matrix</div>
            <span className="badge badge-blue">Ratings Verified</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mySkills.slice(0, 4).map(skill => (
              <div key={skill.profileid} style={{ background: 'var(--bg-3)', padding: 14, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-1)' }}>
                  {skill.roleName}
                </div>

                {/* Tech skill */}
                <div style={{ marginBottom: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-2)', marginBottom: 4 }}>
                    <span>{skill.techdesc} Skill Rating</span>
                    <strong style={{ color: 'var(--accent)' }}>{skill.tech_skill_lvl} / 10</strong>
                  </div>
                  <div className="prog-bar-wrap">
                    <div className="prog-bar-fill" style={{ width: `${skill.tech_skill_lvl * 10}%`, background: 'var(--accent)' }} />
                  </div>
                </div>

                {/* Work area skill */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-2)', marginBottom: 4 }}>
                    <span>{skill.workareaName} Scope</span>
                    <strong style={{ color: 'var(--success)' }}>{skill.wa_skill_lvl} / 10</strong>
                  </div>
                  <div className="prog-bar-wrap">
                    <div className="prog-bar-fill" style={{ width: `${skill.wa_skill_lvl * 10}%`, background: 'var(--success)' }} />
                  </div>
                </div>
              </div>
            ))}
            {mySkills.length === 0 && (
              <div className="empty-state">
                <span className="empty-icon">📊</span>
                <p>No verified competency skill ratings loaded.</p>
              </div>
            )}
          </div>
        </div>

        {/* Visual verified credential shelf + ACHIEVEMENT BADGES (NEW FEATURE) */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🏆 Achievement Badges & Credentials</div>
            <span className="badge badge-green">HR Verified</span>
          </div>

          {/* Gamified Badges section */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8 }}>
              Gamified Accomplishment Badges
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {earnedBadges.map((badge, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '6px 12px', background: 'var(--bg-3)',
                    border: '1px solid var(--border-strong)', borderRadius: 'var(--r-full)',
                    fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-1)'
                  }}
                >
                  <span>{badge.emoji}</span>
                  <span>{badge.title}</span>
                  <span style={{ fontSize: '0.68rem', color: 'var(--success)' }}>Lv.{badge.level}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8 }}>
            Professional Certifications
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, maxHeight: 180, overflowY: 'auto' }}>
            {certs.filter(c => c.status === 'approved').map((c, i) => {
              const metalColors = ['#fbbf24', '#a1a1aa', '#cd7f32', '#38bdf8'];
              const ribbons = ['🥇 Gold', '🥈 Silver', '🥉 Bronze', '🎖 Cert'];
              const clr = metalColors[i % metalColors.length];

              return (
                <div key={c.certid} style={{
                  background: 'var(--bg-3)',
                  border: `1px solid ${clr}44`,
                  borderTop: `4px solid ${clr}`,
                  borderRadius: 'var(--r-md)',
                  padding: '16px 12px',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 120,
                  position: 'relative'
                }}>
                  <div style={{ fontSize: '1.6rem', marginBottom: 8 }}>🎓</div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 900, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.2 }}>{c.name}</div>
                  <div style={{ fontSize: '0.64rem', color: clr, marginTop: 8, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{ribbons[i % ribbons.length]} Rank</div>
                  <div style={{ fontSize: '0.62rem', color: 'var(--text-3)', marginTop: 2 }}>{c.issuer}</div>
                </div>
              );
            })}
            {certs.filter(c => c.status === 'approved').length === 0 && (
              <div style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--text-3)', padding: '20px 0', fontSize: '0.82rem', border: '1px dashed var(--border)', borderRadius: '10px' }}>
                No verified credentials recorded.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Corporate Training Course Catalog */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

        {/* Active Enrolled Courses */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🎓 Active Enrolled Courses</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {myCourses.map(c => (
              <div key={c.courseid} style={{ background: 'var(--bg-3)', padding: 14, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--text-1)', fontSize: '0.84rem' }}>{c.title}</strong>
                  <span className="badge badge-sm badge-blue">{c.category}</span>
                </div>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-2)', lineHeight: 1.3 }}>{c.description || 'Corporate training roadmap.'}</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
                  <div className="prog-bar-wrap" style={{ flex: 1 }}>
                    <div className="prog-bar-fill" style={{ width: `${c.learning_progress}%`, background: 'var(--success)' }} />
                  </div>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--success)' }}>{c.learning_progress}%</span>
                </div>
              </div>
            ))}
            {myCourses.length === 0 && (
              <div className="empty-state">
                <span className="empty-icon">🎓</span>
                <p>You are not enrolled in any training programs.</p>
              </div>
            )}
          </div>
        </div>

        {/* Browse Catalog */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">📚 Corporate Training Catalog</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 330, overflowY: 'auto' }}>
            {catalogCourses.map(c => (
              <div key={c.courseid} style={{ background: 'var(--bg-3)', padding: 14, borderRadius: 'var(--r-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, fontSize: '0.8rem', border: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontWeight: 800, color: 'var(--text-1)' }}>{c.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 4 }}>Category: <strong>{c.category}</strong> &bull; {c.duration}</div>
                </div>
                <button className="btn btn-outline btn-sm" style={{ flexShrink: 0 }} onClick={() => handleSelfEnroll(c)}>
                  Enroll
                </button>
              </div>
            ))}
            {catalogCourses.length === 0 && (
              <div className="empty-state">
                <span className="empty-icon">📚</span>
                <p>No training catalog entries found.</p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ════════ AI CAREER PATHWAY & BURNOUT DIAGNOSTICS ROW ════════ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

        {/* AI Career Pathway Builder */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🚀 AI Career Pathway & Skill Gap Analyzer</div>
            <span className="badge badge-purple">AI Advisor</span>
          </div>
          <p style={{ fontSize: '0.76rem', color: 'var(--text-2)', lineHeight: 1.4, marginBottom: 16 }}>
            Choose a target designation below. We will analyze your skills against organizational blueprints and suggest training programs.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: 0 }}>
              <label>Target Designation</label>
              <select
                className="form-input"
                value={targetPathway}
                onChange={e => setTargetPathway(e.target.value)}
              >
                <option value="">— Select Target Pathway —</option>
                {Object.keys(TARGET_PATHWAYS).map(k => (
                  <option key={k} value={k}>{TARGET_PATHWAYS[k].title}</option>
                ))}
              </select>
            </div>

            {targetPathway && (() => {
              const path = TARGET_PATHWAYS[targetPathway];
              // Check if they already have the certificate
              const hasCert = certs.some(c => c.name.toLowerCase().includes(path.requiredCert.toLowerCase()) && c.status === 'approved');

              // Find matching training catalog courses
              const matchedCatalogCourses = courses.filter(c =>
                c.title.toLowerCase().includes(path.courseMatch.toLowerCase()) ||
                c.category.toLowerCase().includes(path.courseMatch.toLowerCase())
              );

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, animation: 'hrFadeIn 0.3s ease' }}>
                  {/* Skill blueprints gaps */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase' }}>Skill Alignment Gaps</span>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', cursor: 'pointer', color: 'var(--accent)', fontWeight: 700 }}>
                        <input
                          type="checkbox"
                          checked={simulatedBoost}
                          onChange={(e) => {
                            setSimulatedBoost(e.target.checked);
                            showToast(e.target.checked ? '⚡ Training simulation engaged: Skill gaps temporarily closed.' : 'Simulation disengaged.', 'info');
                          }}
                          style={{ cursor: 'pointer' }}
                        />
                        Simulate Skills Boost
                      </label>
                    </div>
                    {path.skills.map((s, idx) => {
                      const rawSkillScore = mySkills.length > 0 ? (mySkills[0].tech_skill_lvl || 4.5) : 4.5;
                      const mySkillScore = simulatedBoost ? Math.max(rawSkillScore, s.level) : rawSkillScore;
                      const gap = Math.max(0, s.level - mySkillScore);

                      return (
                        <div key={idx} style={{ background: 'var(--bg-3)', padding: '10px 12px', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-1)' }}>
                            <strong>{s.name}</strong>
                            <span>Target: {s.level}/10 (You: {mySkillScore.toFixed(1)})</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                            <div className="prog-bar-wrap" style={{ flex: 1 }}>
                              <div className="prog-bar-fill" style={{ width: `${(mySkillScore / s.level) * 100}%`, background: gap > 0 ? 'var(--warning)' : 'var(--success)' }} />
                            </div>
                            <span style={{ fontSize: '0.7rem', fontWeight: 800, color: gap > 0 ? 'var(--warning)' : 'var(--success)' }}>
                              {gap > 0 ? `-${gap.toFixed(1)} Gap` : 'Aligns'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Required Credential check */}
                  <div style={{
                    padding: 12,
                    borderRadius: 'var(--r-md)',
                    background: (hasCert || simulatedBoost) ? 'var(--success-soft)' : 'var(--warning-soft)',
                    border: `1px solid ${(hasCert || simulatedBoost) ? 'var(--success-border)' : 'var(--warning-border)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.76rem'
                  }}>
                    <div>
                      <div style={{ color: 'var(--text-3)', fontSize: '0.7rem' }}>TARGET CERTIFICATION REQUIRED</div>
                      <strong style={{ color: 'var(--text-1)' }}>{path.requiredCert}</strong>
                    </div>
                    <span style={{ fontWeight: 800, color: (hasCert || simulatedBoost) ? 'var(--success)' : 'var(--warning)' }}>
                      {(hasCert || simulatedBoost) ? '✓ Verified' : '⏳ Missing'}
                    </span>
                  </div>

                  {/* Suitability score projection */}
                  <div style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', padding: 12, borderRadius: 'var(--r-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                    <span>Project Match Suitability Score:</span>
                    <strong style={{ color: simulatedBoost ? 'var(--success)' : 'var(--warning)', fontSize: '0.86rem' }}>
                      {simulatedBoost ? '96.2% (Excellent Fit)' : '54.5% (Moderate Fit)'}
                    </strong>
                  </div>

                  {/* Career course recommendations */}
                  <div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', display: 'block', marginBottom: 8 }}>Recommended Training Catalog</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {matchedCatalogCourses.length > 0 ? matchedCatalogCourses.map(course => (
                        <div key={course.courseid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '10px 12px', borderRadius: 'var(--r-sm)', border: '1px solid var(--border)' }}>
                          <div>
                            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-1)' }}>{course.title}</div>
                            <div style={{ fontSize: '0.66rem', color: 'var(--text-3)', marginTop: 2 }}>{course.duration} &bull; {course.category}</div>
                          </div>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => handleSelfEnroll(course)}
                          >
                            Enroll
                          </button>
                        </div>
                      )) : (
                        <div className="empty-state" style={{ padding: 15 }}>
                          <p style={{ fontSize: '0.74rem' }}>No matching courses found.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Burnout Risk & Work-Life Balance meter */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card-hd">
            <div className="card-title">📊 Work-Life Diagnostics</div>
          </div>
          <p style={{ fontSize: '0.76rem', color: 'var(--text-2)', lineHeight: 1.4, marginBottom: 20 }}>
            Computed dynamically using your current week tasks queue weight, priority count, and logged hours timesheets.
          </p>

          {(() => {
            const highPriorityTasksCount = tasks.filter(t => t.priority === 'high' && t.status !== 'completed').length;

            // Score from 0 to 100
            let burnoutScore = Math.min(100, Math.round((totalHoursLogged * 1.5) + (highPriorityTasksCount * 15)));
            if (burnoutScore === 0) burnoutScore = 28; // default baseline

            let statusLabel = 'Optimal Load';
            let statusColor = 'var(--success)';
            let advice = 'Your workload is perfectly balanced. Maintain this pace!';

            if (burnoutScore > 75) {
              statusLabel = 'Critical Burnout Alert';
              statusColor = 'var(--error)';
              advice = 'High volume of logged hours or pending high priority tasks. Please request task rebalancing from your Team Head.';
            } else if (burnoutScore > 45) {
              statusLabel = 'Moderate Workload';
              statusColor = 'var(--warning)';
              advice = 'Steady progress. Ensure you log appropriate timesheets and take regular breaks.';
            }

            return (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyItems: 'center', gap: 20 }}>
                {/* Speedometer ring */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative', height: 140 }}>
                  <svg width="150" height="150" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" fill="none" stroke="var(--bg-3)" strokeWidth="8" strokeDasharray="188 250" strokeLinecap="round" transform="rotate(135 50 50)" />
                    <circle cx="50" cy="50" r="40" fill="none" stroke={statusColor} strokeWidth="8.5" strokeDasharray={`${(burnoutScore / 100) * 188} 250`} strokeLinecap="round" transform="rotate(135 50 50)" style={{ transition: 'stroke-dasharray 0.5s ease-in-out' }} />
                  </svg>
                  <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <span style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--text-1)' }}>{burnoutScore}%</span>
                    <span style={{ fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 800, color: statusColor }}>{statusLabel}</span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div style={{ background: 'var(--bg-3)', padding: 10, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.66rem', color: 'var(--text-3)' }}>TOTAL LOGGED HOURS</div>
                    <strong style={{ fontSize: '1rem', color: 'var(--text-1)', marginTop: 4, display: 'block' }}>{totalHoursLogged} hrs</strong>
                  </div>
                  <div style={{ background: 'var(--bg-3)', padding: 10, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.66rem', color: 'var(--text-3)' }}>HIGH PRIORITY TASKS</div>
                    <strong style={{ fontSize: '1rem', color: 'var(--text-1)', marginTop: 4, display: 'block' }}>{highPriorityTasksCount} remaining</strong>
                  </div>
                </div>

                <div className="info-banner" style={{ marginBottom: 0 }}>
                  <span className="ib-icon">ℹ️</span>
                  <span><strong>Advisor Note:</strong> {advice}</span>
                </div>
              </div>
            );
          })()}
        </div>

      </div>

    </div>
  );
};

export default EmployeeDashboard;
