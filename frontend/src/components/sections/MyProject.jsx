// frontend/src/components/sections/MyProject.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const MyProject = ({ empid, isHead = false, isMember = false }) => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();

  // Core project and team states
  const [project, setProject] = useState(null);
  const [teamMembers, setTeamMembers] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  // Recruitment Wizard State (Team Head only)
  const [recruiting, setRecruiting] = useState(false);
  const [wizardStep, setWizardStep] = useState(1); // 1: Req setup, 2: Select candidates, 3: Credentials & Save
  const [maxLimit, setMaxLimit] = useState(10);
  const [criteria, setCriteria] = useState([]);
  
  // Single Criteria Entry (Wizard Step 1)
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);
  const [selRole, setSelRole] = useState('');
  const [selWA, setSelWA] = useState('');
  const [selTech, setSelTech] = useState('');
  const [selCount, setSelCount] = useState('1');
  const [selExp, setSelExp] = useState('3');
  const [selWASkill, setSelWASkill] = useState('7.0');
  const [selTechSkill, setSelTechSkill] = useState('7.0');

  // Groups and Selections (Wizard Step 2)
  const [candidateGroups, setCandidateGroups] = useState([]); // criteria groups loaded from backend
  const [selections, setSelections] = useState({}); // { critIndex: [empObject, ...] }

  // Final Credentials (Wizard Step 3)
  const [teamName, setTeamName] = useState('');
  const [teamUser, setTeamUser] = useState('');
  const [teamPass, setTeamPass] = useState('');

  // Weekly progress report form
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [reportPct, setReportPct] = useState('10');

  const fetchProjectData = async () => {
    setLoading(true);
    let currentProj = null;

    // Fetch employee assignments
    const projRes = await DB.fetch('get_my_project', { empid: empid || session.empid });
    if (Array.isArray(projRes) && projRes.length > 0) {
      currentProj = projRes.find(p => p.status === 'active' || p.status === 'planning' || p.status === 'awaiting_team');
    }

    // Fallback if user is team head, check projects table
    if (!currentProj && isHead) {
      const list = await DB.fetch('get_projects');
      if (Array.isArray(list)) {
        currentProj = list.find(p => p.team_head_empid == empid && (p.status === 'awaiting_team' || p.status === 'active' || p.status === 'planning'));
      }
    }

    if (currentProj) {
      setProject(currentProj);

      // Fetch team members if team is assigned
      if (currentProj.teamid) {
        const mems = await DB.fetch('get_team_members', { teamid: currentProj.teamid });
        if (Array.isArray(mems)) setTeamMembers(mems);

        // Fetch reports
        const reps = await DB.fetch('get_team_reports', { projectid: currentProj.projectid });
        if (Array.isArray(reps)) setReports(reps);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProjectData();
  }, [empid, session, isHead]);

  // Load masters for Recruitment Wizard
  useEffect(() => {
    if (recruiting) {
      const fetchMasters = async () => {
        const r = await DB.fetch('get_roles');
        const w = await DB.fetch('get_workareas');
        const t = await DB.fetch('get_technologies');
        if (Array.isArray(r)) setRoles(r);
        if (Array.isArray(w)) setWorkareas(w);
        if (Array.isArray(t)) setTechs(t);
      };
      fetchMasters();
    }
  }, [recruiting]);

  // Initiate recruitment workflow
  const startRecruiting = async () => {
    setRecruiting(true);
    setWizardStep(1);
    
    // Analyze skills from description
    showLoader('Analyzing project scope…');
    const res = await DB.fetch('team_head_analyze_skills', { projectid: project.projectid });
    hideLoader();

    if (res.success && Array.isArray(res.skills)) {
      setCriteria(res.skills);
      setMaxLimit(res.maxLimit || 10);
    }
    setTeamName(`Team ${project.name.substring(0, 15)}`);
    setTeamUser(`${project.name.toLowerCase().replace(/\s+/g, '_').substring(0, 8)}_team`);
    setTeamPass(`pass@${project.projectid}2026`);
  };

  // Step 1: Add Criteria
  const handleAddCriteria = () => {
    if (!selRole || !selWA || !selTech) return;
    const rName = roles.find(r => r.roleid == selRole)?.roledesc;
    const waName = workareas.find(w => w.workareaid == selWA)?.workareadesc;
    const tName = techs.find(t => t.techid == selTech)?.techdesc;

    setCriteria(prev => [...prev, {
      roleid: parseInt(selRole),
      roleName: rName,
      workareaid: parseInt(selWA),
      areaName: waName,
      techid: parseInt(selTech),
      techName: tName,
      count: parseInt(selCount),
      exp: parseInt(selExp),
      wa_skill_lvl: parseFloat(selWASkill),
      tech_skill_lvl: parseFloat(selTechSkill)
    }]);
    setSelRole('');
    setSelWA('');
    setSelTech('');
  };

  const handleRemoveCriteria = (idx) => {
    setCriteria(prev => prev.filter((_, i) => i !== idx));
  };

  // Step 2: Find Candidates Grouped
  const proceedToCandidates = async () => {
    const totalCount = criteria.reduce((sum, c) => sum + parseInt(c.count), 0);
    if (totalCount > maxLimit) {
      showToast(`Selected team size (${totalCount}) exceeds maximum limit (${maxLimit}) allowed by HR.`, 'warning');
      return;
    }

    showLoader('Searching compatible resources…');
    const res = await DB.post('team_head_find_suitable_members', { criteria });
    hideLoader();

    if (res.success && Array.isArray(res.criteriaGrouped)) {
      setCandidateGroups(res.criteriaGrouped);
      
      // Initialize selections
      const initSelections = {};
      res.criteriaGrouped.forEach((group, idx) => {
        // Pre-select top count candidates who are available (is_available === true)
        const available = group.candidates?.filter(c => c.is_available) || [];
        initSelections[idx] = available.slice(0, parseInt(group.count));
      });
      setSelections(initSelections);
      setWizardStep(2);
    } else {
      showToast(res.msg || 'Failed to analyze candidates.', 'error');
    }
  };

  const toggleCandidateSelection = (critIdx, candidate) => {
    const max = parseInt(candidateGroups[critIdx].count);
    const selected = selections[critIdx] || [];
    const isSelected = selected.some(s => s.empid === candidate.empid);

    if (isSelected) {
      setSelections(prev => ({
        ...prev,
        [critIdx]: prev[critIdx].filter(s => s.empid !== candidate.empid)
      }));
    } else {
      if (selected.length >= max) {
        showToast(`You can only select ${max} candidates for this criteria.`, 'warning');
        return;
      }
      setSelections(prev => ({
        ...prev,
        [critIdx]: [...selected, candidate]
      }));
    }
  };

  // Step 3: Save recruitment
  const saveRecruitedTeam = async () => {
    if (!teamName || !teamUser || !teamPass) {
      showToast('Workspace credentials are required.', 'warning');
      return;
    }

    // Flatten selected members
    const finalMembers = [];
    let isValid = true;

    candidateGroups.forEach((group, idx) => {
      const selected = selections[idx] || [];
      if (selected.length < parseInt(group.count)) {
        showToast(`Please select required number of candidates for ${group.roleName}.`, 'warning');
        isValid = false;
      }
      selected.forEach(s => {
        finalMembers.push({ empid: s.empid, memberid: s.memberid, distance: s.distance });
      });
    });

    if (!isValid) return;

    showLoader('Assembling team & issuing credentials…');
    const res = await DB.post('team_head_confirm_team', {
      projectid: project.projectid,
      teamname: teamName,
      team_username: teamUser,
      team_password: teamPass,
      members: finalMembers
    });
    hideLoader();

    if (res.success) {
      showToast('Team successfully recruited!', 'success');
      setRecruiting(false);
      fetchProjectData();
    } else {
      showToast(res.msg || 'Recruitment failed.', 'error');
    }
  };

  // AI Auto-Recruitment with Task and Role Auto-Allocation
  const handleAIAutoRecruit = async () => {
    // 1. Analyze skills if no criteria defined
    let currentCriteria = criteria;
    if (currentCriteria.length === 0) {
      showLoader('AI analyzing project requirements…');
      const res = await DB.fetch('team_head_analyze_skills', { projectid: project.projectid });
      hideLoader();
      if (res.success && Array.isArray(res.skills) && res.skills.length > 0) {
        currentCriteria = res.skills;
        setCriteria(res.skills);
      } else {
        // Define fallback criteria based on typical project needs
        currentCriteria = [
          { roleid: 3, roleName: 'Frontend Developer',  workareaid: 1, areaName: 'Web UI',        techid: 3, techName: 'React.js',    count: 2, exp: 3, wa_skill_lvl: 7.0, tech_skill_lvl: 7.0 },
          { roleid: 4, roleName: 'Backend Developer',   workareaid: 2, areaName: 'Database API',  techid: 4, techName: 'Node.js',     count: 2, exp: 3, wa_skill_lvl: 7.0, tech_skill_lvl: 7.0 },
          { roleid: 5, roleName: 'Full Stack Developer',workareaid: 1, areaName: 'Web UI',        techid: 3, techName: 'React.js',    count: 2, exp: 2, wa_skill_lvl: 6.5, tech_skill_lvl: 6.5 },
          { roleid: 6, roleName: 'QA Engineer',         workareaid: 3, areaName: 'Testing',       techid: 5, techName: 'Jest',        count: 2, exp: 2, wa_skill_lvl: 6.0, tech_skill_lvl: 6.0 },
          { roleid: 7, roleName: 'DevOps Engineer',     workareaid: 4, areaName: 'Infrastructure',techid: 6, techName: 'Docker',      count: 2, exp: 2, wa_skill_lvl: 6.0, tech_skill_lvl: 6.0 }
        ];
        setCriteria(currentCriteria);
      }
    }

    // 2. Find Candidates Grouped
    showLoader('AI finding matching candidates…');
    const res = await DB.post('team_head_find_suitable_members', { criteria: currentCriteria });
    hideLoader();

    if (!res.success || !Array.isArray(res.criteriaGrouped)) {
      showToast(res.msg || 'AI candidate search failed.', 'error');
      return;
    }

    // 3. Auto select top candidates for each group
    const finalMembers = [];
    let lacksMembers = false;
    res.criteriaGrouped.forEach(group => {
      const candidates = group.candidates || [];
      // Sort: available first, then lowest distance
      const sorted = [...candidates].sort((a, b) => {
        if (a.is_available && !b.is_available) return -1;
        if (!a.is_available && b.is_available) return 1;
        return parseFloat(a.distance) - parseFloat(b.distance);
      });

      const selected = sorted.slice(0, parseInt(group.count));
      if (selected.length < parseInt(group.count)) {
        lacksMembers = true;
      }
      selected.forEach(s => {
        finalMembers.push({ empid: s.empid, memberid: s.memberid, distance: s.distance });
      });
    });
    
    // Enforce max employees limit set by HR manager
    const actualMaxLimit = parseInt(maxLimit || project.max_employees || 10);
    if (finalMembers.length > actualMaxLimit) {
      finalMembers.splice(actualMaxLimit); // Limit the members to max allowed
    }

    if (finalMembers.length === 0) {
      showToast('No eligible candidate profiles found for the required tech stack.', 'error');
      return;
    }

    // 4. Generate workspace credentials
    const autoTeamName = `Team ${project.name.substring(0, 15)}`;
    const autoTeamUser = `${project.name.toLowerCase().replace(/\s+/g, '_').substring(0, 8)}_team`;
    const autoTeamPass = `pass@${project.projectid}2026`;

    // 5. Confirm team
    showLoader('Assembling team via AI Clustering…');
    const confirmRes = await DB.post('team_head_confirm_team', {
      projectid: project.projectid,
      teamname: autoTeamName,
      team_username: autoTeamUser,
      team_password: autoTeamPass,
      members: finalMembers
    });
    hideLoader();

    if (!confirmRes.success) {
      showToast(confirmRes.msg || 'Recruitment failed.', 'error');
      return;
    }

    // Get the newly formed team's teamid
    const teamListRes = await DB.fetch('get_teams');
    let matchedTeamid = 1;
    if (Array.isArray(teamListRes)) {
      const matched = teamListRes.find(t => t.projectid === project.projectid);
      if (matched) matchedTeamid = matched.teamid;
    }

    // 6. Automatically generate tasks and allocate to recruited members
    showLoader('AI assigning tasks and project roles…');
    const tasksToCreate = [
      { title: 'Setup Development Repository & Environment', desc: 'Configure packages, variables, and linting guidelines.' },
      { title: 'Draft API Routing & Database Models', desc: 'Setup SQLite models and map main controller handlers.' },
      { title: 'Implement Frontend Views & Layout Theme', desc: 'Create clean, responsive, dark/light views using vanilla CSS.' },
      { title: 'End-to-End Core Verification & QA Tests', desc: 'Validate login/authentication flows and check DB queries.' }
    ];

    for (let i = 0; i < tasksToCreate.length; i++) {
      const task = tasksToCreate[i];
      const assignedMember = finalMembers[i % finalMembers.length];
      await DB.post('create_task', {
        projectid: project.projectid,
        teamid: matchedTeamid,
        assigned_to: assignedMember.empid,
        title: task.title,
        description: task.desc,
        priority: 'high',
        due_date: project.enddate || null
      });
    }
    hideLoader();

    showToast('⚡ AI Auto-Recruit Complete! Team assembled & tasks auto-assigned.', 'success');
    setRecruiting(false);
    fetchProjectData();
  };

  // Submit report
  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportTitle) return;

    showLoader('Uploading report…');
    const res = await DB.post('upload_team_report', {
      teamid: project.teamid,
      projectid: project.projectid,
      title: reportTitle,
      summary: reportSummary,
      work_done_pct: parseInt(reportPct),
      submitted_by: session.fullname
    });
    hideLoader();

    if (res.success) {
      showToast('Progress report uploaded.', 'success');
      setShowReportForm(false);
      setReportTitle('');
      setReportSummary('');
      setReportPct('10');
      // Reload reports
      const reps = await DB.fetch('get_team_reports', { projectid: project.projectid });
      if (Array.isArray(reps)) setReports(reps);
    } else {
      showToast(res.msg || 'Report failed.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Fetching project details…</p></div>;

  if (recruiting) {
    return (
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        
        {/* Wizard Header Progress */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px', position: 'relative' }}>
          <div style={{ position: 'absolute', top: '14px', left: 0, right: 0, height: '2px', background: 'var(--border)', zIndex: 1 }}></div>
          {[1, 2, 3].map(s => (
            <div key={s} style={{ 
              width: '32px', height: '32px', borderRadius: '50%', 
              background: wizardStep >= s ? 'var(--accent)' : 'var(--bg-3)', 
              color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', 
              fontWeight: 700, zIndex: 2, border: '2px solid var(--bg-0)' 
            }}>
              {s}
            </div>
          ))}
        </div>

        {/* WIZARD STEP 1: Requirements Matrix */}
        {wizardStep === 1 && (
          <div className="card glass-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>🎯 Recruit Team — Step 1: Configure Target Matrix</h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: '4px' }}>
                HR set a maximum limit of <strong>{maxLimit} employees</strong> for this project. Modify targets below.
              </p>
            </div>

            {/* Criteria entries */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr) 70px 70px 70px 70px 1fr', gap: '8px', alignItems: 'end', background: 'var(--bg-3)', padding: '12px', borderRadius: '8px' }}>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>Role</label>
                <select className="form-input" style={{ padding: '6px' }} value={selRole} onChange={e => setSelRole(e.target.value)}>
                  <option value="">— Role —</option>
                  {roles.map(r => <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>Work Area</label>
                <select className="form-input" style={{ padding: '6px' }} value={selWA} onChange={e => setSelWA(e.target.value)}>
                  <option value="">— Work Area —</option>
                  {workareas.map(w => <option key={w.workareaid} value={w.workareaid}>{w.workareadesc}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>Technology</label>
                <select className="form-input" style={{ padding: '6px' }} value={selTech} onChange={e => setSelTech(e.target.value)}>
                  <option value="">— Tech —</option>
                  {techs.map(t => <option key={t.techid} value={t.techid}>{t.techdesc}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>Count</label>
                <input type="number" min="1" className="form-input" style={{ padding: '6px' }} value={selCount} onChange={e => setSelCount(e.target.value)} />
              </div>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>Exp</label>
                <input type="number" min="1" className="form-input" style={{ padding: '6px' }} value={selExp} onChange={e => setSelExp(e.target.value)} />
              </div>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>WA Lvl</label>
                <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '6px' }} value={selWASkill} onChange={e => setSelWASkill(e.target.value)} />
              </div>
              <div className="form-group">
                <label style={{ fontSize: '0.7rem' }}>Tech Lvl</label>
                <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '6px' }} value={selTechSkill} onChange={e => setSelTechSkill(e.target.value)} />
              </div>
              <button type="button" className="btn btn-outline" style={{ padding: '7px', width: '100%' }} onClick={handleAddCriteria}>Add</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {criteria.map((c, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '10px 14px', borderRadius: '6px', fontSize: '0.85rem' }}>
                  <span>
                    <strong>{c.roleName}</strong> ({c.count} required) &bull; Tech: {c.techName} &bull; WA: {c.areaName} &bull; Target: {c.exp} yrs, Lvl: {c.wa_skill_lvl}/{c.tech_skill_lvl}
                  </span>
                  <button type="button" className="btn-icon" onClick={() => handleRemoveCriteria(idx)}>🗑</button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', gap: '10px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline" onClick={() => setRecruiting(false)}>Cancel</button>
              <button
                type="button"
                onClick={handleAIAutoRecruit}
                style={{
                  background: 'linear-gradient(135deg, #6c63ff 0%, #4f46e5 100%)',
                  color: '#fff',
                  fontWeight: 800,
                  padding: '12px 28px',
                  border: 'none',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  letterSpacing: '0.3px',
                  boxShadow: '0 4px 18px rgba(108,99,255,.45)',
                  transition: 'transform 0.15s, box-shadow 0.15s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(108,99,255,.55)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 4px 18px rgba(108,99,255,.45)'; }}
              >
                👥 Assign Team
              </button>
            </div>
          </div>
        )}

        {/* WIZARD STEP 2: Selection Matrix */}
        {wizardStep === 2 && (
          <div className="card glass-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>🎯 Step 2: Select Project Team Members</h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: '4px' }}>
                Top candidates are displayed based on Euclidean compatibility distance score. Available resources are highlighted.
              </p>
            </div>

            {candidateGroups.map((group, critIdx) => {
              const selected = selections[critIdx] || [];
              return (
                <div key={critIdx} style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.9rem', marginBottom: '10px', color: 'var(--accent)' }}>
                    <span>{group.roleName} ({group.techName})</span>
                    <span>Selected: {selected.length} / {group.count} required</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {group.candidates?.map(c => {
                      const isSelected = selected.some(s => s.empid === c.empid);
                      return (
                        <div key={c.empid} 
                          onClick={() => toggleCandidateSelection(critIdx, c)}
                          style={{ 
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                            padding: '10px', background: isSelected ? 'var(--accent-glow)' : 'var(--bg-4)', 
                            borderRadius: '6px', cursor: 'pointer', border: isSelected ? '1px solid var(--accent)' : '1px solid transparent',
                            opacity: c.is_available ? 1 : 0.6
                          }}
                        >
                          <div>
                            <strong>{c.empname}</strong> ({c.designation || 'Staff'}) &bull; Exp: {c.exp} yrs
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>
                              Skill Level: {c.wa_skill_lvl}/{c.tech_skill_lvl} &bull; Distance Match Score: <strong>{c.distance}</strong>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {c.is_available ? (
                              <span className="badge badge-green">🟢 Available</span>
                            ) : (
                              <span className="badge badge-red">🔴 Workload: {c.workload}</span>
                            )}
                            <div style={{ width: '20px', height: '20px', border: '1px solid var(--border-strong)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: isSelected ? 'var(--accent)' : 'transparent', color: 'white', fontWeight: 'bold' }}>
                              {isSelected ? '✓' : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {(!group.candidates || group.candidates.length === 0) && (
                      <p style={{ color: 'var(--error)', fontSize: '0.8rem' }}>No eligible candidate profiles found for this criteria.</p>
                    )}
                  </div>
                </div>
              );
            })}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setWizardStep(1)}>← Back</button>
              <button type="button" className="btn btn-primary" style={{ background: 'var(--accent)', padding: '9px 16px', color: 'white', borderRadius: '8px', cursor: 'pointer' }} onClick={() => setWizardStep(3)}>
                Next: Configure Logins →
              </button>
            </div>
          </div>
        )}

        {/* WIZARD STEP 3: Workspace Logins */}
        {wizardStep === 3 && (
          <div className="card glass-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>🎯 Step 3: Workspace credentials</h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: '4px' }}>
                Set the shared workspace logins that recruited developers will use to access the team chat channel and task board.
              </p>
            </div>

            <div className="form-group">
              <label>Team Name *</label>
              <input type="text" className="form-input" value={teamName} onChange={e => setTeamName(e.target.value)} required />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group">
                <label>Workspace Username *</label>
                <input type="text" className="form-input" value={teamUser} onChange={e => setTeamUser(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Workspace Password *</label>
                <input type="text" className="form-input" value={teamPass} onChange={e => setTeamPass(e.target.value)} required />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setWizardStep(2)}>← Back</button>
              <button type="button" className="btn btn-success" onClick={saveRecruitedTeam}>Assembled & Recruit Team ✓</button>
            </div>
          </div>
        )}

      </div>
    );
  }

  if (!project) {
    return (
      <div className="card glass-card empty-state" style={{ padding: '36px', textAlign: 'center' }}>
        <div className="empty-icon">📋</div>
        <h2>No Active Projects</h2>
        <p style={{ maxWidth: '400px', margin: '10px auto var(--r-md)', color: 'var(--text-2)' }}>
          You are currently benched or unallocated to active project pipelines. Competency matchings will appear here when allocated.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Project details card */}
      <div className="card glass-card" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '20px', padding: '24px' }}>
        <div style={{ flex: 1, minWidth: '300px' }}>
          <div className="proj-badge" style={{ marginBottom: '10px' }}>🚀 Current Project</div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800 }}>{project.name}</h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-2)', marginTop: '8px', lineHeight: 1.6 }}>{project.description}</p>
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginTop: '14px', fontSize: '0.82rem', color: 'var(--text-2)' }}>
            <span>🏢 Client: <strong>{project.client}</strong></span>
            {project.client_phone && <span>📞 Phone: <strong>{project.client_phone}</strong></span>}
            {project.client_email && <span>✉️ Email: <strong><a href={`mailto:${project.client_email}`} style={{ color: 'var(--accent, #6c63ff)', textDecoration: 'none' }}>{project.client_email}</a></strong></span>}
            {project.client_address && <span>📍 Address: <strong>{project.client_address}</strong></span>}
          </div>
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginTop: '10px', fontSize: '0.82rem', color: 'var(--text-2)' }}>
            <span>📂 Domain: <strong>{project.topic}</strong></span>
            <span>📅 Range: <strong>{project.startdate} to {project.enddate}</strong></span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: '200px' }}>
          <div className="form-group" style={{ fontSize: '0.85rem' }}>
            <label style={{ fontSize: '0.72rem' }}>Status</label>
            <div style={{ fontWeight: 700, color: 'var(--success)', marginTop: '4px' }}>🟢 Active Production</div>
          </div>
          {isHead && project.status === 'awaiting_team' && (
            <button className="btn btn-primary" onClick={startRecruiting}>
              🎯 Recruit Competency Team
            </button>
          )}
          {project.teamid && (
            <div className="form-group" style={{ fontSize: '0.85rem' }}>
              <label style={{ fontSize: '0.72rem' }}>Workspace Username</label>
              <div style={{ fontFamily: 'monospace', fontSize: '0.8rem', marginTop: '4px' }}><code>@{project.team_username || 'team_alpha'}</code></div>
            </div>
          )}
        </div>
      </div>

      {/* Grid: Members & Reports */}
      {project.teamid && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
          
          {/* Team Members */}
          <div className="card glass-card">
            <h3 style={{ marginBottom: '16px', fontSize: '1rem', fontWeight: 700 }}>👥 Assigned Team Members ({teamMembers.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '350px', overflowY: 'auto' }}>
              {teamMembers.map(m => (
                <div key={m.memberRecordId} style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 14px', background: 'var(--bg-3)', borderRadius: '10px', border: '1px solid var(--border)', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong style={{ fontSize: '0.9rem' }}>{m.empname}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 2 }}>{m.designation || 'Staff'} · {m.department}</div>
                    </div>
                    <span className="badge badge-green" style={{ fontSize: '0.72rem', fontWeight: 800 }}>Allocated</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.75rem', color: 'var(--text-2)', borderTop: '1px solid var(--border)', paddingTop: '8px', marginTop: '4px' }}>
                    <div><span style={{ color: 'var(--text-3)' }}>Role:</span> <strong>{m.roleName || '—'}</strong></div>
                    <div><span style={{ color: 'var(--text-3)' }}>Skill:</span> <strong>{m.techName || '—'}</strong></div>
                    <div><span style={{ color: 'var(--text-3)' }}>Email:</span> <a href={`mailto:${m.email}`} style={{ color: 'var(--accent, #6c63ff)' }}>{m.email}</a></div>
                    <div><span style={{ color: 'var(--text-3)' }}>Login ID:</span> <strong style={{ color: 'var(--success, #22c55e)' }}>emp_{String(m.empid).padStart(3, '0')}</strong></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Weekly progress reports */}
          <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>📈 Weekly Progress Reports</h3>
              {!isMember && (
                <button className="btn btn-sm btn-outline" onClick={() => setShowReportForm(true)}>
                  ✍ Upload
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, maxHeight: '280px', overflowY: 'auto' }}>
              {reports.map(r => (
                <div key={r.reportid} style={{ background: 'var(--bg-3)', padding: '12px', borderRadius: '8px', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontWeight: 600 }}>
                    <span>{r.title}</span>
                    <span className="badge badge-purple">{r.work_done_pct}% Complete</span>
                  </div>
                  <p style={{ color: 'var(--text-2)' }}>{r.summary}</p>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: '6px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Submitted by: {r.submitted_by}</span>
                    <span>{r.submitted_at}</span>
                  </div>
                </div>
              ))}
              {reports.length === 0 && (
                <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', textAlign: 'center', padding: '14px 0' }}>No progress reports uploaded yet.</p>
              )}
            </div>
          </div>

        </div>
      )}

      {/* Upload Report Modal */}
      {showReportForm && (
        <div className="modal-overlay active" onClick={() => setShowReportForm(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: '450px', width: '90%' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>📈 Submit Weekly Progress Report</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowReportForm(false)}>✕</button>
            </div>
            
            <form onSubmit={handleReportSubmit} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group">
                <label>Report Title *</label>
                <input type="text" className="form-input" placeholder="e.g. Week 4 Sprint Rebuild" value={reportTitle} onChange={e => setReportTitle(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Summary of work done</label>
                <textarea className="form-input" style={{ minHeight: '80px' }} placeholder="Detail key updates, merges, deploys, and bug fixes..." value={reportSummary} onChange={e => setReportSummary(e.target.value)} />
              </div>

              <div className="form-group">
                <label>Estimated Project Done % ({reportPct}%)</label>
                <input type="range" min="0" max="100" className="form-input" value={reportPct} onChange={e => setReportPct(e.target.value)} style={{ padding: 0 }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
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

export default MyProject;
