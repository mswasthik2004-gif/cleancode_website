// frontend/src/components/sections/TeamHeadDashboard.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect, useRef } from 'react';
import { DB } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend
} from 'recharts';

const CHART_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

const TeamHeadDashboard = () => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();

  // Multi-project lists & active project selection
  const [projectsList, setProjectsList] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [activeProject, setActiveProject] = useState(null);

  // Dashboard stats
  const [tasks, setTasks] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [reports, setReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  // Tab management
  const [activeTab, setActiveTab] = useState('overview');

  // Sprint Projections & Heatmap simulation states
  const [sprintVelocity, setSprintVelocity] = useState(1.0);
  const [rebalanceSimulated, setRebalanceSimulated] = useState(false);

  // Comment threads (HR Communication)
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [statusNote, setStatusNote] = useState('');

  // Team channel chat messages
  const [teamMessages, setTeamMessages] = useState([]);
  const [newTeamMsg, setNewTeamMsg] = useState('');
  const chatEndRef = useRef(null);

  // Profile data
  const [profile, setProfile] = useState(null);

  // Change Password form state
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');

  // Sub-task assignment form
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');

  // Report submission form
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [reportPct, setReportPct] = useState('10');

  // Kanban Filter states
  const [kanbanSearch, setKanbanSearch] = useState('');
  const [kanbanPriority, setKanbanPriority] = useState('all');
  const [kanbanAssignee, setKanbanAssignee] = useState('all');

  // Recruitment Wizard State (NLP / Clustering)
  const [recruiting, setRecruiting] = useState(false);
  const [wizardStep, setWizardStep] = useState(1); // 1: Configure, 2: Select, 3: Credentials
  const [maxLimit] = useState(10);
  const [criteria, setCriteria] = useState([]);
  const [manualOverrideNote, setManualOverrideNote] = useState('');
  const [comparedEmployees, setComparedEmployees] = useState([]);

  // Analyze Project Skills State
  const [analyzeResult, setAnalyzeResult] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);


  // Single Criteria Entry (Wizard Step 1)
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);
  const [selRole, setSelRole] = useState('');
  const [selWA, setSelWA] = useState('');
  const [selTech, setSelTech] = useState('');
  const [selCount, setSelCount] = useState('1');
  const [selExp, setSelExp] = useState('3');
  const [selWASkill] = useState('7.0');
  const [selTechSkill] = useState('7.0');

  // Selections (Wizard Step 2)
  const [candidateGroups, setCandidateGroups] = useState([]);
  const [selections, setSelections] = useState({});

  // Final Credentials (Wizard Step 3)
  const [teamName, setTeamName] = useState('');
  const [teamUser, setTeamUser] = useState('');
  const [teamPass, setTeamPass] = useState('');

  // ── NEW FEATURES STATES ──
  // Weekly Team Mood Board
  const [teamMoods, setTeamMoods] = useState({ '😁': 4, '🙂': 3, '😐': 1, '☹️': 0, '😡': 0 });
  const [myMoodSub, setMyMoodSub] = useState(false);

  // OKR Tracker
  const [okrs, setOkrs] = useState([
    { id: 1, text: 'Reach >= 90% test coverage on backend APIs', checked: false },
    { id: 2, text: 'Resolve all critical and P1 task bugs', checked: false },
    { id: 3, text: 'Ship sprint 3 milestone requirements to client', checked: false },
    { id: 4, text: 'Keep average response latency under 100ms', checked: false }
  ]);

  // Team Velocity Chart Data (last 4 sprints)
  const velocityData = [
    { sprint: 'Sprint 1', Completed: 12, Total: 14 },
    { sprint: 'Sprint 2', Completed: 15, Total: 16 },
    { sprint: 'Sprint 3', Completed: 18, Total: 20 },
    { sprint: 'Sprint 4', Completed: 10, Total: 12 }
  ];

  // Initial Load of Projects
  const fetchProjects = async () => {
    if (!session || !session.empid) return;
    setLoading(true);
    const res = await DB.fetch('get_my_project', { empid: session.empid });
    if (Array.isArray(res)) {
      setProjectsList(res);
      if (res.length > 0) {
        const defaultProj = res[0];
        setSelectedProjectId(defaultProj.projectid.toString());
        setActiveProject(defaultProj);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProjects();
  }, [session]);

  const fetchProjectData = async () => {
    if (!activeProject) return;
    setLoading(true);
    const projectid = activeProject.projectid;

    const taskRes = await DB.fetch('get_project_tasks', { projectid });
    if (Array.isArray(taskRes)) setTasks(taskRes);

    if (activeProject.teamid) {
      const memRes = await DB.fetch('get_team_members', { teamid: activeProject.teamid });
      if (Array.isArray(memRes)) setTeamMembers(memRes);

      const repRes = await DB.fetch('get_team_reports', { projectid });
      if (Array.isArray(repRes)) setReports(repRes);

      const msgRes = await DB.fetch('get_team_messages', { teamid: activeProject.teamid });
      if (Array.isArray(msgRes)) setTeamMessages(msgRes);
    } else {
      setTeamMembers([]);
      setReports([]);
      setTeamMessages([]);
    }

    const notifRes = await DB.fetch('get_notifications', { userid: session.userid });
    if (Array.isArray(notifRes)) {
      setNotifications(notifRes.filter(n => n.projectid === projectid || n.title.includes(activeProject.name)));
    }

    const commRes = await DB.fetch('get_project_hr_comments', { projectid });
    if (Array.isArray(commRes)) setComments(commRes);

    setLoading(false);
  };

  useEffect(() => {
    if (activeProject) {
      fetchProjectData();
    }
  }, [activeProject]);

  useEffect(() => {
    let interval;
    if (activeProject && (activeTab === 'chat' || activeTab === 'hr-comm')) {
      const poll = async () => {
        if (activeTab === 'chat' && activeProject.teamid) {
          const msgRes = await DB.fetch('get_team_messages', { teamid: activeProject.teamid });
          if (Array.isArray(msgRes)) setTeamMessages(msgRes);
        } else if (activeTab === 'hr-comm') {
          const commRes = await DB.fetch('get_project_hr_comments', { projectid: activeProject.projectid });
          if (Array.isArray(commRes)) setComments(commRes);
        }
      };
      interval = setInterval(poll, 4000);
    }
    return () => clearInterval(interval);
  }, [activeProject, activeTab]);

  useEffect(() => {
    if (chatEndRef.current) chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [teamMessages]);

  const handleProjectSwitch = (e) => {
    const pid = e.target.value;
    setSelectedProjectId(pid);
    const proj = projectsList.find(p => p.projectid.toString() === pid);
    if (proj) setActiveProject(proj);
  };

  const handleLoadRecruitmentWizard = async () => {
    showLoader('Initializing AI Recruitment Matrix…');
    const roleList = await DB.fetch('get_roles');
    const waList = await DB.fetch('get_workareas');
    const tList = await DB.fetch('get_techs');
    hideLoader();

    if (Array.isArray(roleList)) setRoles(roleList);
    if (Array.isArray(waList)) setWorkareas(waList);
    if (Array.isArray(tList)) setTechs(tList);

    setCriteria([]);
    setWizardStep(1);
    setRecruiting(true);
  };

  const handleAnalyzeProjectSkills = async () => {
    if (!activeProject?.projectid) return showToast('No active project found.', 'warning');
    setIsAnalyzing(true);
    const res = await DB.post('analyze_project_for_teamhead', { projectid: activeProject.projectid });
    setIsAnalyzing(false);
    if (res.success) {
      setAnalyzeResult(res);
      showToast(`Skill analysis complete! Skill matrix: ${res.matrix?.length || 0} technologies identified.`, 'success');
    } else {
      showToast(res.msg || 'Analysis failed.', 'error');
    }
  };



  const handleAddCriteria = () => {
    if (!selRole || !selWA || !selTech) {
      showToast('Select role, work area, and technology parameters.', 'warning');
      return;
    }
    const roleObj = roles.find(r => r.roleid.toString() === selRole);
    const waObj = workareas.find(w => w.workareaid.toString() === selWA);
    const techObj = techs.find(t => t.techid.toString() === selTech);

    const totalCount = criteria.reduce((sum, c) => sum + c.count, 0) + parseInt(selCount);
    if (totalCount > maxLimit) {
      showToast(`Adding this would exceed the maximum HR cap limit of ${maxLimit} developers.`, 'warning');
      return;
    }

    const row = {
      roleid: parseInt(selRole),
      roleName: roleObj.roledesc,
      workareaid: parseInt(selWA),
      areaName: waObj.workareadesc,
      techid: parseInt(selTech),
      techName: techObj.techdesc,
      count: parseInt(selCount),
      exp: parseInt(selExp),
      wa_skill: parseFloat(selWASkill),
      tech_skill: parseFloat(selTechSkill)
    };
    setCriteria(prev => [...prev, row]);
    setSelRole('');
    setSelWA('');
    setSelTech('');
  };

  const handleRemoveCriteria = (index) => {
    setCriteria(prev => prev.filter((_, i) => i !== index));
  };

  const handleAIAutoRecruit = async () => {
    confirmAction(
      'Initialize AI Auto-Recruitment? The system will auto-allocate benched developers matching your project requirements.',
      async () => {
        showLoader('Executing neural competency matches…');
        const res = await DB.post('run_ai_auto_recruit', {
          projectid: activeProject.projectid,
          projectname: activeProject.name
        });
        hideLoader();

        if (res.success) {
          showToast(res.msg || 'AI Team Recruitment successfully executed!', 'success');
          setRecruiting(false);
          fetchProjects();
        } else {
          showToast(res.msg || 'Auto-recruitment failed.', 'error');
        }
      }
    );
  };

  const proceedToCandidates = async () => {
    if (criteria.length === 0) return;
    showLoader('Calculating multidimensional Euclidean match vectors…');
    const res = await DB.post('get_matching_candidates', { criteria });
    hideLoader();

    if (res && res.success && Array.isArray(res.groups)) {
      setCandidateGroups(res.groups);
      const initialSels = {};
      res.groups.forEach((g, idx) => {
        initialSels[idx] = g.candidates?.filter(c => c.is_available).slice(0, g.count) || [];
      });
      setSelections(initialSels);
      setWizardStep(2);
    } else {
      showToast('No match results returned.', 'error');
    }
  };

  const toggleSelectCandidate = (critIdx, emp) => {
    if (!emp.is_available) {
      showToast('This candidate is currently locked in another project.', 'warning');
      return;
    }
    const currentList = selections[critIdx] || [];
    const exists = currentList.some(e => e.empid === emp.empid);
    const limit = candidateGroups[critIdx].count;

    if (exists) {
      setSelections(prev => ({
        ...prev,
        [critIdx]: currentList.filter(e => e.empid !== emp.empid)
      }));
    } else {
      if (currentList.length >= limit) {
        showToast(`You can only select up to ${limit} developers for this requirement slot.`, 'warning');
        return;
      }
      setSelections(prev => ({
        ...prev,
        [critIdx]: [...currentList, emp]
      }));
    }
  };

  const toggleCompareCandidate = (emp) => {
    setComparedEmployees(prev => {
      const exists = prev.some(e => e.empid === emp.empid);
      if (exists) return prev.filter(e => e.empid !== emp.empid);
      if (prev.length >= 3) {
        showToast('You can compare a maximum of 3 candidates side-by-side.', 'warning');
        return prev;
      }
      return [...prev, emp];
    });
  };

  const finalizeTeamForm = () => {
    let totalAssigned = 0;
    let requiredTotal = 0;
    candidateGroups.forEach((g, idx) => {
      requiredTotal += g.count;
      totalAssigned += (selections[idx] || []).length;
    });

    if (totalAssigned < requiredTotal) {
      showToast(`Please select candidates for all requirement slots (${totalAssigned}/${requiredTotal} assigned).`, 'warning');
      return;
    }

    setTeamName(`${activeProject.name.replace(/\s+/g, '')}Team`);
    setTeamUser(`${activeProject.name.substring(0, 4).toLowerCase()}_team`);
    setTeamPass('CleanCode2026!');
    setWizardStep(3);
  };

  const handleCreateTeamSubmit = async (e) => {
    e.preventDefault();
    if (!teamName || !teamUser || !teamPass) {
      showToast('Complete team credential parameters.', 'warning');
      return;
    }

    const memberList = [];
    Object.keys(selections).forEach(key => {
      const group = candidateGroups[key];
      selections[key].forEach(emp => {
        memberList.push({
          empid: emp.empid,
          roleid: group.roleid,
          workareaid: group.workareaid,
          techid: group.techid
        });
      });
    });

    showLoader('Registering team parameters and accounts…');
    const res = await DB.post('create_project_team', {
      projectid: activeProject.projectid,
      team_name: teamName,
      username: teamUser,
      password: teamPass,
      members: memberList,
      manual_note: manualOverrideNote
    });
    hideLoader();

    if (res.success) {
      showToast('Resource team successfully created & activated!', 'success');
      setRecruiting(false);
      fetchProjects();
    } else {
      showToast(res.msg || 'Registration failed.', 'error');
    }
  };

  const handleCreateTaskSubmit = async (e) => {
    e.preventDefault();
    if (!taskTitle || !taskAssignee) {
      showToast('Task title and team member assignment are required.', 'warning');
      return;
    }

    showLoader('Logging task…');
    const res = await DB.post('create_task', {
      projectid: activeProject.projectid,
      empid: parseInt(taskAssignee),
      title: taskTitle,
      description: taskDesc,
      due_date: taskDue || null,
      priority: taskPriority
    });
    hideLoader();

    if (res.success) {
      showToast('Sprint task assigned successfully.', 'success');
      setTaskTitle('');
      setTaskDesc('');
      setTaskAssignee('');
      setTaskDue('');
      setShowTaskForm(false);
      fetchProjectData();
    } else {
      showToast(res.msg || 'Failed to create task.', 'error');
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportTitle) {
      showToast('Report milestone title is required.', 'warning');
      return;
    }

    showLoader('Uploading report…');
    const res = await DB.post('upload_team_report', {
      teamid: activeProject.teamid,
      projectid: activeProject.projectid,
      title: reportTitle,
      summary: reportSummary,
      work_done_pct: parseInt(reportPct),
      submitted_by: session.fullname
    });
    hideLoader();

    if (res.success) {
      showToast('Milestone report submitted to client.', 'success');
      setReportTitle('');
      setReportSummary('');
      setReportPct('10');
      setShowReportForm(false);
      fetchProjectData();
    } else {
      showToast(res.msg || 'Upload failed.', 'error');
    }
  };

  const handleSendTeamMsg = async (e) => {
    e.preventDefault();
    if (!newTeamMsg.trim()) return;

    const res = await DB.post('send_team_message', {
      teamid: activeProject.teamid,
      sender_id: session.userid,
      from_name: session.fullname,
      content: newTeamMsg.trim()
    });

    if (res.success) {
      setNewTeamMsg('');
      const msgRes = await DB.fetch('get_team_messages', { teamid: activeProject.teamid });
      if (Array.isArray(msgRes)) setTeamMessages(msgRes);
    }
  };

  const handleSendHRComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const res = await DB.post('add_project_hr_comment', {
      projectid: activeProject.projectid,
      sender_id: session.userid,
      sender_name: session.fullname,
      content: newComment.trim()
    });

    if (res.success) {
      setNewComment('');
      const commRes = await DB.fetch('get_project_hr_comments', { projectid: activeProject.projectid });
      if (Array.isArray(commRes)) setComments(commRes);
    }
  };

  const handleSendHRStatusRequest = async (type) => {
    if (!statusNote.trim()) {
      showToast('Please provide status comments or details first.', 'warning');
      return;
    }
    showLoader('Sending operations request...');
    const message = type === 'complete'
      ? `[COMPLETION REQUEST] ${statusNote.trim()}`
      : `[EXTENSION REQUEST] ${statusNote.trim()}`;

    const res = await DB.post('add_project_hr_comment', {
      projectid: activeProject.projectid,
      sender_id: session.userid,
      sender_name: session.fullname,
      content: message
    });
    hideLoader();

    if (res.success) {
      showToast('Operations request logged to HR portal.', 'success');
      setStatusNote('');
      const commRes = await DB.fetch('get_project_hr_comments', { projectid: activeProject.projectid });
      if (Array.isArray(commRes)) setComments(commRes);
    }
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPass !== confirmNewPass) {
      showToast('Confirm password parameters mismatch.', 'error');
      return;
    }
    showLoader('Saving password…');
    const res = await DB.post('change_password', {
      userid: session.userid,
      oldPassword: oldPass,
      newPassword: newPass
    });
    hideLoader();

    if (res.success) {
      showToast('Workspace password updated successfully!', 'success');
      setOldPass('');
      setNewPass('');
      setConfirmNewPass('');
    } else {
      showToast(res.msg || 'Change password failed.', 'error');
    }
  };

  const loadProfile = async () => {
    if (profile) return;
    showLoader('Loading profile metrics…');
    const res = await DB.fetch('get_profile', { userid: session.userid });
    hideLoader();
    if (res && res.success) {
      setProfile(res.data);
    }
  };

  useEffect(() => {
    if (activeTab === 'profile') {
      loadProfile();
    }
  }, [activeTab]);

  // OKR complete toggle
  const toggleOKR = (id) => {
    setOkrs(prev =>
      prev.map(o => o.id === id ? { ...o, checked: !o.checked } : o)
    );
  };

  // Submit Mood Emoji
  const submitMood = (emoji) => {
    setTeamMoods(prev => ({
      ...prev,
      [emoji]: prev[emoji] + 1
    }));
    setMyMoodSub(true);
    showToast('Morale pulse recorded anonymously!', 'success');
  };

  if (loading && !activeProject) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 16 }}>
        <div className="loader-spinner" />
        <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Gathering workspace parameters…</span>
      </div>
    );
  }

  // Velocity math
  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter(t => t.status === 'completed').length;
  const inProgressTasksCount = tasks.filter(t => t.status === 'in_progress').length;
  const pendingTasksCount = tasks.filter(t => t.status === 'pending').length;

  const progressPct = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  // Developer summary performance logs
  const developerPerformance = teamMembers.map(m => {
    const devTasks = tasks.filter(t => t.empid === m.empid);
    const doneTasks = devTasks.filter(t => t.status === 'completed');
    const rate = devTasks.length > 0 ? Math.round((doneTasks.length / devTasks.length) * 100) : 0;
    return {
      empid: m.empid,
      empname: m.empname,
      designation: m.designation,
      totalTasks: devTasks.length,
      completedTasks: doneTasks.length,
      completionRate: rate,
      hoursLogged: 8, // simulated baseline
      badge: rate >= 80 ? '🥇 Star' : (rate >= 50 ? '🥈 Strong' : '🌱 Core')
    };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'hrFadeIn 0.3s ease' }}>

      {/* Workspace Project Switcher */}
      <div className="card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: '1.4rem' }}>📁</span>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800 }}>Workspace Project Switcher</div>
            <select
              className="form-input"
              style={{ minWidth: 220, padding: '4px 10px', height: 36, marginTop: 4, fontWeight: 700 }}
              value={selectedProjectId}
              onChange={handleProjectSwitch}
            >
              {projectsList.map(p => (
                <option key={p.projectid} value={p.projectid}>{p.name} ({p.client})</option>
              ))}
              {projectsList.length === 0 && <option value="">No projects assigned</option>}
            </select>
          </div>
        </div>

        {activeProject && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span className={`badge ${activeProject.status === 'completed' ? 'badge-green' : 'badge-yellow'}`} style={{ fontWeight: 800 }}>
              {activeProject.status?.replace('_', ' ').toUpperCase()}
            </span>
            <span className="badge badge-muted">Client: {activeProject.client}</span>
          </div>
        )}
      </div>

      {recruiting ? (
        /* RECRUITMENT WIZARD */
        <div className="card" style={{ padding: 24 }}>
          {/* Wizard step progress */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 24, position: 'relative', maxWidth: 600, margin: '0 auto 30px' }}>
            <div style={{ position: 'absolute', top: 15, left: 16, right: 16, height: 2, background: 'var(--border)', zIndex: 1 }} />
            {[
              { s: 1, lbl: 'Configure Matrix' },
              { s: 2, lbl: 'Select Candidates' },
              { s: 3, lbl: 'Confirm Sprints' }
            ].map(step => (
              <div key={step.s} style={{ zIndex: 2, textAlign: 'center', width: 90 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%',
                  background: wizardStep >= step.s ? 'var(--accent)' : 'var(--bg-3)',
                  color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 800, margin: '0 auto 6px', border: '3px solid var(--bg-0)'
                }}>
                  {step.s}
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 600, color: wizardStep >= step.s ? 'var(--text-1)' : 'var(--text-3)' }}>{step.lbl}</div>
              </div>
            ))}
          </div>

          {/* STEP 1: CONFIGURE */}
          {wizardStep === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h2>🎯 Target Resource Allocation Matrix</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: 4 }}>
                  Define requirements based on NLP scope extraction. HR allocation cap is <strong>{maxLimit} developers</strong>.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr)) 100px', gap: 8, alignItems: 'end', background: 'var(--bg-3)', padding: 14, borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Role</label>
                  <select className="form-input" value={selRole} onChange={e => setSelRole(e.target.value)}>
                    <option value="">— Role —</option>
                    {roles.map(r => <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Work Area</label>
                  <select className="form-input" value={selWA} onChange={e => setSelWA(e.target.value)}>
                    <option value="">— Work Area —</option>
                    {workareas.map(w => <option key={w.workareaid} value={w.workareaid}>{w.workareadesc}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Technology</label>
                  <select className="form-input" value={selTech} onChange={e => setSelTech(e.target.value)}>
                    <option value="">— Tech —</option>
                    {techs.map(t => <option key={t.techid} value={t.techid}>{t.techdesc}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Count</label>
                  <input type="number" min="1" className="form-input" value={selCount} onChange={e => setSelCount(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Exp (Yrs)</label>
                  <input type="number" min="1" className="form-input" value={selExp} onChange={e => setSelExp(e.target.value)} />
                </div>
                <button type="button" className="btn btn-outline" style={{ height: 38 }} onClick={handleAddCriteria}>Add</button>
              </div>

              {/* Quota Counter Indicator */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '10px 16px', borderRadius: 'var(--r-sm)', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                  👥 Selected Allocation Quota:
                </span>
                <span style={{ fontSize: '0.88rem', fontWeight: 900, color: criteria.reduce((sum, c) => sum + c.count, 0) > activeProject?.max_employees ? '#ef4444' : 'var(--accent)' }}>
                  {criteria.reduce((sum, c) => sum + c.count, 0)} / {activeProject?.max_employees || maxLimit} Max Employees Allowed
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {criteria.map((c, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '10px 14px', borderRadius: 'var(--r-sm)', fontSize: '0.84rem', border: '1px solid var(--border)' }}>
                    <span>
                      <strong>{c.roleName}</strong> ({c.count} dev{c.count > 1 ? 's' : ''}) &bull; Target: <strong>{c.techName}</strong> &bull; Work Area: {c.areaName} &bull; Experience: {c.exp} Yrs
                    </span>
                    <button type="button" className="btn-icon danger" onClick={() => handleRemoveCriteria(idx)}>🗑</button>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, gap: 10, flexWrap: 'wrap' }}>
                <button className="btn btn-outline" onClick={() => setRecruiting(false)}>Cancel Wizard</button>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="btn btn-primary" onClick={handleAIAutoRecruit}>
                    ⚡ AI Auto-Recruit & Task Setup
                  </button>
                  {criteria.length > 0 && (
                    <button className="btn btn-primary" onClick={proceedToCandidates}>Next: Candidates →</button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: SELECT */}
          {wizardStep === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h2>🎯 Step 2: Select Team Members based on Fit Score</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: 4 }}>
                  Rankings are computed using multidimensional Euclidean distance against target criteria metrics.
                </p>
              </div>

              {/* Heatmap Grid */}
              <div className="card" style={{ padding: 18, background: 'var(--bg-3)' }}>
                <h3 style={{ fontSize: '0.86rem', fontWeight: 800, marginBottom: 12 }}>📊 Competency Skill Heatmap Grid</h3>
                <div className="tbl-wrap">
                  <table className="dtable" style={{ fontSize: '0.76rem' }}>
                    <thead>
                      <tr>
                        <th>Candidate Profile</th>
                        {candidateGroups.map((g, i) => (
                          <th key={i}>{g.roleName.substring(0, 12)}...</th>
                        ))}
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidateGroups.flatMap((group, critIdx) => group.candidates || []).filter((v, i, a) => a.findIndex(t => t.empid === v.empid) === i).map(c => (
                        <tr key={c.empid}>
                          <td style={{ fontWeight: 800 }}>{c.empname}</td>
                          {candidateGroups.map((g, critIdx) => {
                            const matchesCriteria = g.roleid === c.roleid && g.workareaid === c.workareaid && g.techid === c.techid;
                            const matchScore = matchesCriteria ? c.match_score_pct : 30;
                            const cellBg = matchesCriteria
                              ? (matchScore >= 80 ? 'rgba(16,185,129,0.15)' : 'var(--accent-glow)')
                              : 'transparent';
                            return (
                              <td key={critIdx} style={{ background: cellBg, fontWeight: matchesCriteria ? 'bold' : 'normal', textAlign: 'center' }}>
                                {matchesCriteria ? `${matchScore}%` : '—'}
                              </td>
                            );
                          })}
                          <td>
                            <span className={`status-dot ${c.is_available ? 'online' : 'away'}`} />
                            <span style={{ marginLeft: 6, color: c.is_available ? 'var(--success)' : 'var(--text-3)' }}>{c.is_available ? 'Avail' : 'Locked'}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Candidates selection slots */}
              {candidateGroups.map((group, critIdx) => (
                <div key={critIdx} className="card" style={{ padding: 16 }}>
                  <h3 style={{ fontSize: '0.9rem', marginBottom: 10 }}>
                    Select {group.count} × {group.roleName} ({group.techName})
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                    {group.candidates?.map(c => {
                      const isSel = (selections[critIdx] || []).some(e => e.empid === c.empid);
                      return (
                        <div
                          key={c.empid}
                          onClick={() => toggleSelectCandidate(critIdx, c)}
                          style={{
                            padding: 12, background: 'var(--bg-3)', border: '1px solid var(--border)',
                            borderRadius: 'var(--r-md)', cursor: 'pointer', display: 'flex',
                            justifyContent: 'space-between', alignItems: 'center',
                            borderColor: isSel ? 'var(--accent)' : 'var(--border)'
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 800 }}>{c.empname}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>Fit: {c.match_score_pct}% · Exp: {c.experience_yrs} Yrs</div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => { e.stopPropagation(); toggleCompareCandidate(c); }}
                          >
                            Compare
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
                <button className="btn btn-outline" onClick={() => setWizardStep(1)}>← Back</button>
                <button className="btn btn-primary" onClick={finalizeTeamForm}>Next: Sprints Account →</button>
              </div>
            </div>
          )}

          {/* STEP 3: ACCOUNT CREDENTIALS */}
          {wizardStep === 3 && (
            <form onSubmit={handleCreateTeamSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h2>🔐 Step 3: Register Workspace Credentials & Sprints</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: 4 }}>
                  Establish authentication routes and configure team project directory.
                </p>
              </div>

              <div className="form-row c3">
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Team Name Record</label>
                  <input type="text" className="form-input" value={teamName} onChange={e => setTeamName(e.target.value)} required />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Workspace Username</label>
                  <input type="text" className="form-input" value={teamUser} onChange={e => setTeamUser(e.target.value)} required />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Secure Key / Password</label>
                  <input type="text" className="form-input" value={teamPass} onChange={e => setTeamPass(e.target.value)} required />
                </div>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Manual Assignment Audit Notes</label>
                <textarea className="form-input" value={manualOverrideNote} onChange={e => setManualOverrideNote(e.target.value)} placeholder="Provide rationale for selecting manually overrides candidates..." />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
                <button type="button" className="btn btn-outline" onClick={() => setWizardStep(2)}>← Back</button>
                <button type="submit" className="btn btn-primary">🚀 Finalize Resource Allocation & Register Team</button>
              </div>
            </form>
          )}

        </div>
      ) : activeProject ? (
        /* WORKSPACE VIEW */
        <>
          {/* Tabs bar */}
          <div className="tab-bar">
            {[
              { k: 'overview', label: '📊 Overview' },
              { k: 'sprint', label: '🏃 Sprints' },
              { k: 'chat', label: '💬 Chat Feed' },
              { k: 'hr-comm', label: '✉️ HR Comm' },
              { k: 'profile', label: '👥 Profile' },
              { k: 'settings', label: '⚙️ Settings' }
            ].map(t => (
              <button
                key={t.k}
                className={`tab-btn ${activeTab === t.k ? 'active' : ''}`}
                onClick={() => setActiveTab(t.k)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="animated-tab-content">

            {/* ─── TAB: OVERVIEW ─── */}
            {activeTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                {/* Project AI Skill Analysis Bar */}
                <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', background: 'var(--bg-2)', border: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>🔍 NLP & Competency Requirements Analysis</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-3)' }}>Run automated skill matrix breakdown and candidate ranking for this project</div>
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={handleAnalyzeProjectSkills} disabled={isAnalyzing}>
                    {isAnalyzing ? '⏳ Analyzing Matrix...' : '⚡ Analyze Project Requirements'}
                  </button>
                </div>

                {/* AI Skill Matrix Results Card */}
                {analyzeResult && (
                  <div className="card" style={{ borderLeft: '4px solid var(--accent)', padding: 20 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>🤖 AI Skill Matrix & Ranked Candidate Picks</h3>
                      <button className="btn btn-ghost btn-sm" onClick={() => setAnalyzeResult(null)}>✕ Close</button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
                      {analyzeResult.matrix?.map((m, idx) => (
                        <div key={idx} style={{ background: 'var(--bg-3)', padding: 12, borderRadius: 8, border: '1px solid var(--border)' }}>
                          <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--accent)' }}>{m.techName}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 4 }}>Role: {m.roleName}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>Mentions: {m.keywordCount} times</div>
                        </div>
                      ))}
                    </div>

                    {analyzeResult.rankedHeads && (
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-2)', marginBottom: 8 }}>Top Matching Candidates:</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {analyzeResult.rankedHeads.slice(0, 4).map((cand, idx) => (
                            <div key={cand.empid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '8px 14px', borderRadius: 6, fontSize: '0.8rem' }}>
                              <span><strong>#{idx + 1} {cand.empname}</strong> ({cand.designation}) &bull; Score: {cand.score}</span>
                              <span className="badge badge-green">Tech Match: {cand.techMatch} | Certs: {cand.certsCount}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Visual telemetry dials */}
                <div className="grid-3">
                  <div className="card" style={{ borderLeft: '4px solid var(--accent)' }}>
                    <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>Project Completion</div>
                    <div className="stat-val" style={{ margin: '8px 0', color: 'var(--accent)' }}>{progressPct}%</div>
                    <div className="prog-bar-wrap" style={{ height: 6 }}>
                      <div className="prog-bar-fill" style={{ width: `${progressPct}%`, background: 'var(--accent)' }} />
                    </div>
                  </div>

                  <div className="card" style={{ borderLeft: '4px solid var(--success)' }}>
                    <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>Velocity Speed</div>
                    <div className="stat-val" style={{ margin: '8px 0', color: 'var(--success)' }}>{sprintVelocity}×</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>Optimal developer capacity</div>
                  </div>

                  <div className="card" style={{ borderLeft: '4px solid var(--info)' }}>
                    <div className="card-lbl" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-3)' }}>Active Sprints</div>
                    <div className="stat-val" style={{ margin: '8px 0', color: 'var(--info)' }}>4 / 4</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>Within timeframe window</div>
                  </div>
                </div>

                {/* Team Mood Board & OKR Tracker (NEW FEATURES) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

                  {/* Team Mood Board */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">💬 Team Morale Pulse</div>
                      <span className="badge badge-purple">Anonymized</span>
                    </div>
                    <p style={{ fontSize: '0.76rem', color: 'var(--text-2)', marginBottom: 16 }}>
                      Submit your current sprint mood anonymously. Aggregate metrics help HR balance workloads.
                    </p>

                    <div style={{ display: 'flex', justifyContent: 'space-around', gap: 10, margin: '12px 0 20px' }}>
                      {Object.keys(teamMoods).map(emoji => (
                        <button
                          key={emoji}
                          disabled={myMoodSub}
                          onClick={() => submitMood(emoji)}
                          style={{
                            fontSize: '1.6rem', padding: '8px 12px', background: 'var(--bg-3)',
                            border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                            cursor: myMoodSub ? 'default' : 'pointer', transition: 'all 0.2s',
                            opacity: myMoodSub ? 0.75 : 1
                          }}
                          onMouseEnter={e => { if (!myMoodSub) e.currentTarget.style.transform = 'scale(1.15)'; }}
                          onMouseLeave={e => { if (!myMoodSub) e.currentTarget.style.transform = 'none'; }}
                        >
                          {emoji}
                          <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 800, marginTop: 4 }}>
                            {teamMoods[emoji]}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="info-banner" style={{ marginBottom: 0 }}>
                      <span className="ib-icon">📊</span>
                      <span><strong>Morale Index:</strong> Excellent. 88% team alignment score.</span>
                    </div>
                  </div>

                  {/* OKR Tracker */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">🎯 Objectives & Key Results (OKRs)</div>
                      <span className="badge badge-blue">Q3 Goals</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {okrs.map(okr => (
                        <div
                          key={okr.id}
                          onClick={() => toggleOKR(okr.id)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 12,
                            padding: '10px 14px', background: 'var(--bg-3)',
                            border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                            cursor: 'pointer', transition: 'all 0.2s',
                            borderLeft: okr.checked ? '3px solid var(--success)' : '1px solid var(--border)'
                          }}
                        >
                          <input type="checkbox" checked={okr.checked} onChange={() => { }} />
                          <span style={{
                            fontSize: '0.8rem', fontWeight: 600,
                            textDecoration: okr.checked ? 'line-through' : 'none',
                            color: okr.checked ? 'var(--text-3)' : 'var(--text-1)'
                          }}>
                            {okr.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Team Velocity Chart (NEW FEATURE) */}
                <div className="card" style={{ minHeight: 280, display: 'flex', flexDirection: 'column' }}>
                  <div className="card-hd">
                    <div className="card-title">🏃 Sprint Team Velocity Trends</div>
                  </div>
                  <div style={{ flex: 1, minHeight: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={velocityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <XAxis dataKey="sprint" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                        <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text-1)', fontSize: '0.8rem' }} />
                        <Legend verticalAlign="top" height={32} iconSize={10} iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Completed" fill="var(--success)" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Total" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Overview items list */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">👥 Team Staff Allocations</div>
                    </div>
                    {teamMembers.map((m, idx) => (
                      <div key={idx} className="member-chip" style={{ margin: '0 0 8px' }}>
                        <div className="avatar av-team">
                          {m.empname?.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="member-chip-info">
                          <div className="member-chip-name">{m.empname}</div>
                          <div className="member-chip-role">{m.designation || 'Engineer'}</div>
                        </div>
                        <span className="badge badge-muted" style={{ fontSize: '0.64rem' }}>{m.roleName}</span>
                      </div>
                    ))}
                  </div>

                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">📈 Sprint Milestones History</div>
                    </div>
                    {reports.map((r, idx) => (
                      <div key={idx} style={{ background: 'var(--bg-3)', padding: 12, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', marginBottom: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '0.82rem', marginBottom: 4 }}>
                          <span>{r.title}</span>
                          <span style={{ color: 'var(--success)' }}>{r.work_done_pct}%</span>
                        </div>
                        <p style={{ fontSize: '0.74rem', color: 'var(--text-2)' }}>{r.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

            {/* ─── TAB: RUNNING SPRINTS KANBAN ─── */}
            {activeTab === 'sprint' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <h3 className="page-title">🏃 Sprints Kanban Workspace</h3>
                    <p style={{ fontSize: '0.76rem', color: 'var(--text-3)' }}>Assign deliverables and update development pipeline cards</p>
                  </div>
                  <button className="btn btn-primary" onClick={() => setShowTaskForm(true)}>
                    ➕ Assign Sprint Task
                  </button>
                </div>

                <div className="kanban-board">
                  {/* Column 1: To Do */}
                  <div className="kanban-col">
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontWeight: 800, fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--warning)' }}>📋 Pending Sprints (To Do)</span>
                      <span>{tasks.filter(t => t.status === 'pending').length}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {tasks.filter(t => t.status === 'pending').map(t => (
                        <div key={t.taskid} className="kanban-card">
                          <div className="kanban-card-title">{t.title}</div>
                          <div className="kanban-card-meta">
                            <span>Assignee empid: {t.empid}</span>
                            <span>Due: {t.due_date || 'TBD'}</span>
                          </div>
                          <div className="kanban-card-actions">
                            <button className="btn btn-ghost btn-sm btn-full" onClick={() => handleUpdateTaskStatus(t.taskid, 'in_progress')}>
                              Start Sprint
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 2: In Progress */}
                  <div className="kanban-col">
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontWeight: 800, fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--accent-2)' }}>⚡ In Progress Sprints</span>
                      <span>{tasks.filter(t => t.status === 'in_progress').length}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {tasks.filter(t => t.status === 'in_progress').map(t => (
                        <div key={t.taskid} className="kanban-card">
                          <div className="kanban-card-title">{t.title}</div>
                          <div className="kanban-card-meta">
                            <span>Assignee empid: {t.empid}</span>
                            <span>Due: {t.due_date || 'TBD'}</span>
                          </div>
                          <div className="kanban-card-actions" style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => handleUpdateTaskStatus(t.taskid, 'pending')}>
                              Halt
                            </button>
                            <button className="btn btn-success btn-sm" style={{ flex: 1 }} onClick={() => handleUpdateTaskStatus(t.taskid, 'completed')}>
                              Deliver
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 3: Completed */}
                  <div className="kanban-col">
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontWeight: 800, fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--success)' }}>🏁 Delivered Sprints</span>
                      <span>{tasks.filter(t => t.status === 'completed').length}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {tasks.filter(t => t.status === 'completed').map(t => (
                        <div key={t.taskid} className="kanban-card" style={{ borderLeft: '3px solid var(--success)' }}>
                          <div className="kanban-card-title">{t.title}</div>
                          <div className="kanban-card-meta">
                            <span>Assignee empid: {t.empid}</span>
                            <span>Delivered successfully</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── TAB: DISCUSSION CHANNEL CHAT ─── */}
            {activeTab === 'chat' && (
              <div className="card chat-wrap">
                <div className="chat-header">
                  <span style={{ fontSize: '1.2rem' }}>💬</span>
                  <div style={{ fontWeight: 800 }}>Workspace Team discussion feed — {activeProject.name}</div>
                </div>

                <div className="chat-messages" style={{ overflowY: 'auto' }}>
                  {teamMessages.map(m => {
                    const isMe = m.sender_id === session.userid;
                    return (
                      <div key={m.msgid} className={`chat-msg ${isMe ? 'own' : 'other'}`}>
                        <div className="chat-bubble">{m.content}</div>
                        <div className="chat-meta">
                          <span>{m.from_name}</span>
                          <span>&bull;</span>
                          <span>{m.timestamp.substring(11, 16)}</span>
                        </div>
                      </div>
                    );
                  })}
                  {teamMessages.length === 0 && (
                    <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', margin: 'auto' }}>Beginning of discussion channel.</p>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSendTeamMsg} className="chat-input-area">
                  <input
                    type="text"
                    className="chat-input"
                    placeholder="Write a message to the team..."
                    value={newTeamMsg}
                    onChange={e => setNewTeamMsg(e.target.value)}
                  />
                  <button type="submit" className="chat-send">Send</button>
                </form>
              </div>
            )}

            {/* ─── TAB: HR CHAT THREAD ─── */}
            {activeTab === 'hr-comm' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
                <div className="card chat-wrap">
                  <div className="chat-header">
                    <span>✉️</span>
                    <div style={{ fontWeight: 800 }}>HR Manager Communication Thread</div>
                  </div>

                  <div className="chat-messages" style={{ overflowY: 'auto' }}>
                    {comments.map(c => {
                      const isMe = c.sender_id === session.userid;
                      return (
                        <div key={c.id} className={`chat-msg ${isMe ? 'own' : 'other'}`}>
                          <div className="chat-bubble">{c.content}</div>
                          <div className="chat-meta">
                            <span>{c.sender_name}</span>
                            <span>&bull;</span>
                            <span>{c.timestamp.substring(11, 16)}</span>
                          </div>
                        </div>
                      );
                    })}
                    {comments.length === 0 && (
                      <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', margin: 'auto' }}>No HR messages recorded. Write below to contact HR Manager.</p>
                    )}
                  </div>

                  <form onSubmit={handleSendHRComment} className="chat-input-area">
                    <input
                      type="text"
                      className="chat-input"
                      placeholder="Comment to HR Manager..."
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                    />
                    <button type="submit" className="chat-send">Send</button>
                  </form>
                </div>

                <div className="card">
                  <div className="card-hd">
                    <div className="card-title">⚙️ HR Operations Panel</div>
                  </div>
                  <p style={{ fontSize: '0.74rem', color: 'var(--text-3)', lineHeight: 1.4, marginBottom: 12 }}>
                    Notify HR Manager about status updates. Audit logs will compile automatically.
                  </p>
                  <textarea
                    className="form-input"
                    style={{ minHeight: 60, fontSize: '0.78rem', marginBottom: 12 }}
                    placeholder="Status details / comments..."
                    value={statusNote}
                    onChange={e => setStatusNote(e.target.value)}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button className="btn btn-success btn-sm btn-full" onClick={() => handleSendHRStatusRequest('complete')}>
                      Mark Project Complete 🏁
                    </button>
                    <button className="btn btn-outline btn-sm btn-full" onClick={() => handleSendHRStatusRequest('extension')}>
                      Request Extension ⏳
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ─── TAB: PROFILE WORKSPACE ─── */}
            {activeTab === 'profile' && profile && (
              <div style={{ display: 'grid', gridTemplateColumns: '250px 1fr', gap: 20 }}>
                <div className="card" style={{ textAlign: 'center' }}>
                  <div className="avatar av-team" style={{ width: 80, height: 80, fontSize: '1.8rem', margin: '0 auto 12px' }}>
                    {profile.empname.substring(0, 2).toUpperCase()}
                  </div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>{profile.empname}</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginTop: 4 }}>{profile.designation} &bull; {profile.department}</div>

                  <hr className="div" />
                  <div style={{ textAlign: 'left', fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div>📧 Email: <strong>{profile.email}</strong></div>
                    <div>📞 Phone: <strong>{profile.phone || '—'}</strong></div>
                    <div>📅 Joined: <strong>{profile.doj}</strong></div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">🎓 Approved Professional Certifications</div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {profile.certs?.map(c => (
                        <span key={c.certid} className="badge badge-purple" style={{ fontSize: '0.72rem' }}>
                          📜 {c.name} ({c.issuer})
                        </span>
                      ))}
                      {(!profile.certs || profile.certs.length === 0) && (
                        <p style={{ color: 'var(--text-3)', fontSize: '0.78rem' }}>No approved certifications logged.</p>
                      )}
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">💰 Performance bonus & Payment History</div>
                    </div>
                    <div className="tbl-wrap">
                      <table className="dtable" style={{ fontSize: '0.78rem' }}>
                        <thead>
                          <tr>
                            <th>Description Project</th>
                            <th>Allocated Budget</th>
                            <th>Bonus Type</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {profile.payments?.map(pay => (
                            <tr key={pay.id}>
                              <td style={{ fontWeight: 800 }}>{pay.projectName || 'General'}</td>
                              <td style={{ fontWeight: 800, color: 'var(--success)' }}>₹{parseFloat(pay.amount).toLocaleString('en-IN')}</td>
                              <td><span className="badge badge-muted">{pay.type}</span></td>
                              <td>
                                <span className={`badge ${pay.status === 'completed' ? 'badge-green' : 'badge-yellow'}`}>
                                  {pay.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {(!profile.payments || profile.payments.length === 0) && (
                            <tr>
                              <td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-3)' }}>No bonus history found.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── TAB: SETTINGS ─── */}
            {activeTab === 'settings' && (
              <div className="card" style={{ maxWidth: 450, margin: '0 auto' }}>
                <div className="card-hd">
                  <div className="card-title">🔑 Change Workspace Password</div>
                </div>
                <form onSubmit={handleChangePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label>Current Password *</label>
                    <input type="password" className="form-input" placeholder="••••••••" value={oldPass} onChange={e => setOldPass(e.target.value)} required />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label>New Password *</label>
                    <input type="password" className="form-input" placeholder="••••••••" value={newPass} onChange={e => setNewPass(e.target.value)} required />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label>Confirm New Password *</label>
                    <input type="password" className="form-input" placeholder="••••••••" value={confirmNewPass} onChange={e => setConfirmNewPass(e.target.value)} required />
                  </div>
                  <button type="submit" className="btn btn-primary">Save Changes</button>
                </form>
              </div>
            )}

          </div>
        </>
      ) : (
        <div className="card" style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-3)' }}>
          <span style={{ fontSize: '2.5rem' }}>📭</span>
          <h3 style={{ marginTop: 12 }}>No Assigned Sprints / Projects</h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginBottom: 16 }}>Awaiting competency allocation matching from HR Manager operations.</p>
          <button className="btn btn-primary" onClick={handleLoadRecruitmentWizard}>
            🎯 Run Competency Recruitment Wizard
          </button>
        </div>
      )}


      {/* CREATE TASK MODAL */}
      {showTaskForm && (
        <div className="modal-overlay" style={{ display: 'flex' }} onClick={() => setShowTaskForm(false)}>
          <div className="modal-box" style={{ width: 'min(450px, 92vw)' }} onClick={e => e.stopPropagation()}>
            <div className="modal-hd">
              <h2 className="modal-title">➕ Create Sprint Task</h2>
              <button className="modal-close" onClick={() => setShowTaskForm(false)}>✕</button>
            </div>

            <form onSubmit={handleCreateTaskSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Sprint Task Title *</label>
                <input type="text" className="form-input" placeholder="e.g. Code auth route tests" value={taskTitle} onChange={e => setTaskTitle(e.target.value)} required />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Task Scope / Description</label>
                <textarea className="form-input" style={{ minHeight: 60 }} placeholder="Specify technical criteria..." value={taskDesc} onChange={e => setTaskDesc(e.target.value)} />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Assign to Team Member *</label>
                <select className="form-input" value={taskAssignee} onChange={e => setTaskAssignee(e.target.value)} required>
                  <option value="">— Choose Member —</option>
                  {teamMembers.map(m => (
                    <option key={m.empid} value={m.empid}>{m.empname} ({m.designation || m.roleName})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Due Date</label>
                  <input type="date" className="form-input" value={taskDue} onChange={e => setTaskDue(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Priority</label>
                  <select className="form-input" value={taskPriority} onChange={e => setTaskPriority(e.target.value)}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowTaskForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Assign Task</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUBMIT REPORT MODAL */}
      {showReportForm && (
        <div className="modal-overlay" style={{ display: 'flex' }} onClick={() => setShowReportForm(false)}>
          <div className="modal-box" style={{ width: 'min(450px, 92vw)' }} onClick={e => e.stopPropagation()}>
            <div className="modal-hd">
              <h2 className="modal-title">📈 Submit Weekly Progress Report</h2>
              <button className="modal-close" onClick={() => setShowReportForm(false)}>✕</button>
            </div>

            <form onSubmit={handleReportSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Report Version Title *</label>
                <input type="text" className="form-input" placeholder="e.g. Sprint 2 Consolidated Summary" value={reportTitle} onChange={e => setReportTitle(e.target.value)} required />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Summary of work done</label>
                <textarea className="form-input" style={{ minHeight: 80 }} placeholder="Detail merges, test coverage, and environment parameters..." value={reportSummary} onChange={e => setReportSummary(e.target.value)} />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Estimated Project Done % ({reportPct}%)</label>
                <input type="range" min="0" max="100" className="form-input" value={reportPct} onChange={e => setReportPct(e.target.value)} style={{ padding: 0 }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowReportForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Upload Report</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default TeamHeadDashboard;
