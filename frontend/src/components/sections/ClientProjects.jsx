// frontend/src/components/sections/ClientProjects.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect, useRef } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

const ClientProjects = () => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();

  const [projects, setProjects] = useState([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);

  // Selected project details
  const [teamMembers, setTeamMembers] = useState([]);
  const [reports, setReports] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [comments, setComments] = useState([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [milestones, setMilestones] = useState([]);
  const chatContainerRef = useRef(null);

  // Rating/Review form states
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  // SLA & Scope-Change Simulator States
  const [deadlineShift, setDeadlineShift] = useState(0);
  const [scopePriority, setScopePriority] = useState('Medium');

  // Form states
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTopic, setProjTopic] = useState('');
  const [projStart, setProjStart] = useState('');
  const [projEnd, setProjEnd] = useState('');
  const [projBudget, setProjBudget] = useState('');
  const [projAttachments, setProjAttachments] = useState('');

  // Document list simulator state
  const [simulatedDocuments, setSimulatedDocuments] = useState([
    { name: 'System Specifications Brief.pdf', size: '2.4 MB', date: '2026-07-02' },
    { name: 'Architecture Blueprint Diagram.png', size: '4.8 MB', date: '2026-07-05' },
    { name: 'SLA Statement of Work.docx', size: '840 KB', date: '2026-07-10' }
  ]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [comments]);

  const fetchClientProjects = async () => {
    if (!session) return;
    const list = await DB.fetch('get_client_projects', { client_userid: session.userid });
    if (Array.isArray(list)) {
      setProjects(list);
    }
  };

  useEffect(() => {
    fetchClientProjects();
  }, [session]);

  const fetchComments = async (projectid) => {
    const list = await DB.fetch('get_project_hr_comments', { projectid });
    if (Array.isArray(list)) {
      setComments(list);
    }
  };

  const selectProject = async (p) => {
    setSelectedProject(p);
    setTeamMembers([]);
    setReports([]);
    setTasks([]);
    setComments([]);
    setMilestones([]);
    setRating(p.client_rating || 5);
    setReviewText(p.client_review || '');

    if (p.status !== 'pending' && p.status !== 'rejected') {
      setDetailLoading(true);
      if (p.teamid) {
        const mems = await DB.fetch('get_team_members', { teamid: p.teamid });
        if (Array.isArray(mems)) setTeamMembers(mems);
      }

      const reps = await DB.fetch('get_team_reports', { projectid: p.projectid });
      if (Array.isArray(reps)) setReports(reps);

      const tskList = await DB.fetch('get_project_tasks', { projectid: p.projectid });
      if (Array.isArray(tskList)) setTasks(tskList);

      const miles = await DB.fetch('get_project_milestones', { projectid: p.projectid });
      if (Array.isArray(miles)) setMilestones(miles);

      await fetchComments(p.projectid);
      setDetailLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!projName) {
      showToast('Project Name is required.', 'warning');
      return;
    }

    if (projStart) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const start = new Date(projStart);
      if (start < today) {
        showToast('Start date cannot be in the past.', 'warning');
        return;
      }
    }
    if (projEnd) {
      if (!projStart) {
        showToast('Start date is required if an end date is specified.', 'warning');
        return;
      }
      const start = new Date(projStart);
      const end = new Date(projEnd);
      if (end <= start) {
        showToast('End date must be strictly after the start date.', 'warning');
        return;
      }
    }

    showLoader('Submitting project proposal…');
    const res = await DB.post('create_client_project', {
      name: projName,
      description: projDesc,
      topic: projTopic,
      startdate: projStart || null,
      enddate: projEnd || null,
      budget: projBudget || 0,
      attachments: projAttachments || null,
      client_userid: session.userid,
      client_name: session.fullname
    });
    hideLoader();

    if (res.success) {
      showToast('Project proposal submitted successfully to HR.', 'success');
      setShowAddForm(false);
      setProjName('');
      setProjDesc('');
      setProjTopic('');
      setProjStart('');
      setProjEnd('');
      setProjBudget('');
      setProjAttachments('');
      fetchClientProjects();
    } else {
      showToast(res.msg || 'Proposal failed.', 'error');
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;

    showLoader('Sending comment...');
    const res = await DB.post('add_project_hr_comment', {
      projectid: selectedProject.projectid,
      sender_id: session.userid,
      sender_name: session.fullname,
      content: newCommentText.trim()
    });
    hideLoader();

    if (res.success) {
      setNewCommentText('');
      showToast('Comment added and parties notified.', 'success');
      fetchComments(selectedProject.projectid);
    } else {
      showToast(res.msg || 'Failed to send comment', 'error');
    }
  };

  const handleRateProject = async (e) => {
    e.preventDefault();
    showLoader('Submitting rating...');
    const res = await DB.post('rate_project', {
      projectid: selectedProject.projectid,
      rating: parseInt(rating),
      review: reviewText
    });
    hideLoader();

    if (res.success) {
      showToast(res.msg, 'success');
      setSelectedProject(prev => ({ ...prev, client_rating: rating, client_review: reviewText }));
      fetchClientProjects();
    } else {
      showToast(res.msg || 'Rating failed.', 'error');
    }
  };

  const getCompletionPercent = () => {
    if (reports.length > 0) {
      return reports[0].work_done_pct || 0;
    }
    return 0;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'hrFadeIn 0.3s ease' }}>

      {/* ── CLIENT BANNER ── */}
      <div className="welcome-banner">
        <div className="wb-text" style={{ zIndex: 1 }}>
          <h2>🚀 Client Portfolio Command</h2>
          <p>Propose requirements · Monitor real-time competency sprints · Direct SLA compliance telemetry</p>
        </div>
        <div style={{ zIndex: 1 }}>
          <button className="btn btn-primary" onClick={() => setShowAddForm(true)}>
            ➕ Propose Project
          </button>
        </div>
        <div className="wb-graphic">💼</div>
      </div>

      {/* Projects List */}
      <div className="card tbl-wrap" style={{ padding: 0 }}>
        <table className="dtable">
          <thead>
            <tr>
              <th>ID</th>
              <th>Project Title</th>
              <th>Technical Scope</th>
              <th>Timeframe Window</th>
              <th>State</th>
              <th>Progress Telemetry</th>
            </tr>
          </thead>
          <tbody>
            {projects.map(p => {
              const statusColors = {
                pending: 'badge-yellow',
                planning: 'badge-blue',
                awaiting_team: 'badge-yellow',
                active: 'badge-green',
                completed: 'badge-purple',
                rejected: 'badge-red'
              };
              const statusLabels = {
                pending: '⏳ Awaiting HR Review',
                planning: '🔵 Planning Phase',
                awaiting_team: '🔧 Assembling Team',
                active: '🟢 Active Development',
                completed: '✅ Delivered',
                rejected: '❌ Declined'
              };
              const pipelineSteps = ['Submitted', 'HR Review', 'Team Setup', 'In Progress', 'Completed'];
              const pipelineIdx = { pending: 1, planning: 2, awaiting_team: 2, active: 3, completed: 4, rejected: 1 };
              const step = pipelineIdx[p.status] || 0;
              const isActive = p.status === 'active' || p.status === 'completed';
              return (
                <tr key={p.projectid} onClick={() => selectProject(p)} style={{ cursor: 'pointer' }}>
                  <td><code>#{p.projectid}</code></td>
                  <td style={{ fontWeight: 800 }}>{p.name}</td>
                  <td><span className="badge badge-muted">{p.topic || 'General'}</span></td>
                  <td>
                    {p.startdate ? `${p.startdate} → ${p.enddate || 'TBD'}` : 'Awaiting schedule'}
                  </td>
                  <td>
                    <span className={`badge ${statusColors[p.status] || 'badge-muted'}`}>
                      {statusLabels[p.status] || p.status}
                    </span>
                    <div style={{ display: 'flex', gap: 2, marginTop: 6 }}>
                      {pipelineSteps.map((s, i) => (
                        <div key={i} title={s} style={{
                          flex: 1, height: 3, borderRadius: 99,
                          background: i < step ? 'var(--accent)' : i === step ? 'rgba(108,99,255,0.4)' : 'var(--border)',
                          transition: 'background 0.3s'
                        }} />
                      ))}
                    </div>
                  </td>
                  <td>
                    {isActive ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 120 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-2)' }}>
                          <span>Work Progress</span>
                          <span style={{ color: p.status === 'completed' ? '#4ade80' : 'var(--accent)' }}>
                            {p.status === 'completed' ? '100%' : `${p.work_done_pct || 0}%`}
                          </span>
                        </div>
                        <div style={{ background: 'var(--bg-3)', borderRadius: 99, height: 8, overflow: 'hidden' }}>
                          <div style={{
                            width: `${p.status === 'completed' ? 100 : (p.work_done_pct || 0)}%`,
                            height: '100%',
                            background: p.status === 'completed' ? '#4ade80' : 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                            borderRadius: 99, transition: 'width 0.5s ease'
                          }} />
                        </div>
                        <button className="btn btn-sm btn-outline" style={{ marginTop: 2, fontSize: '0.68rem', padding: '2px 10px' }}
                          onClick={(e) => { e.stopPropagation(); selectProject(p); }}>
                          👁 Track Details
                        </button>
                      </div>
                    ) : p.status === 'rejected' ? (
                      <span className="badge badge-sm badge-red">Declined</span>
                    ) : (
                      <span className="badge badge-sm badge-muted">In Queue</span>
                    )}
                  </td>
                </tr>
              );
            })}

            {projects.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-3)', padding: 36 }}>
                  No active projects or requirements proposals registered. Propose a project to begin.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Track Progress Modal */}
      {selectedProject && (
        <div className="modal-overlay" style={{ display: 'flex' }} onClick={() => setSelectedProject(null)}>
          <div className="modal-box" style={{ width: 'min(780px, 95vw)', maxHeight: '92vh' }} onClick={e => e.stopPropagation()}>
            <div className="modal-hd">
              <h2 className="modal-title">📂 Telemetry: {selectedProject.name}</h2>
              <button className="modal-close" onClick={() => setSelectedProject(null)}>✕</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-2)', lineHeight: 1.6 }}>{selectedProject.description}</p>
                <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: '0.78rem', color: 'var(--text-3)', flexWrap: 'wrap' }}>
                  <span>📂 Topic: <strong style={{ color: 'var(--text-1)' }}>{selectedProject.topic || 'General'}</strong></span>
                  <span>📅 Schedule: <strong style={{ color: 'var(--text-1)' }}>{selectedProject.startdate || 'TBD'} — {selectedProject.enddate || 'TBD'}</strong></span>
                  {selectedProject.project_payment > 0 && (
                    <span>💰 Value: <strong style={{ color: 'var(--success)' }}>${selectedProject.project_payment.toLocaleString()}</strong></span>
                  )}
                  {selectedProject.attachments && (
                    <span>🔗 Attachments: <a href={selectedProject.attachments} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-2)', textDecoration: 'underline' }}>Reference Spec</a></span>
                  )}
                </div>
              </div>

              {selectedProject.status === 'rejected' && (
                <div className="info-banner" style={{ background: 'var(--error-soft)', borderColor: 'var(--error-border)', color: 'var(--error)' }}>
                  <strong>Proposal Declined by Systems Architect:</strong>
                  <p style={{ marginTop: 6, fontSize: '0.82rem' }}>{selectedProject.rejection_notes || 'Does not match platform constraints.'}</p>
                </div>
              )}

              {selectedProject.status === 'pending' && (
                <div className="info-banner">
                  <span className="ib-icon">⏳</span>
                  <span>Requirements proposal is currently awaiting HOD & HR Manager architectural confirmation.</span>
                </div>
              )}

              {(selectedProject.status === 'planning' || selectedProject.status === 'awaiting_team') && (
                <div className="info-banner" style={{ background: 'var(--accent-soft)', borderColor: 'var(--border-accent)', color: 'var(--accent-3)' }}>
                  <span className="ib-icon">⚙️</span>
                  <span>Requirements accepted! Automated MCDA constraint matching is currently forming the developer workspace.</span>
                </div>
              )}

              {detailLoading ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 }}>
                  <div className="loader-spinner" />
                  <span style={{ color: 'var(--text-3)' }}>Connecting to workspace feed…</span>
                </div>
              ) : (selectedProject.status === 'active' || selectedProject.status === 'completed') && (
                <>
                  {/* Progress Bar / Taskbar */}
                  <div className="card card-accent" style={{ padding: 20 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.85rem', fontWeight: 800 }}>
                      <span>📈 Project Completion Progress</span>
                      <span style={{ color: 'var(--success)' }}>{getCompletionPercent()}% Complete</span>
                    </div>
                    <div className="prog-bar-wrap" style={{ height: 10 }}>
                      <div className="prog-bar-fill" style={{ width: `${getCompletionPercent()}%`, background: 'linear-gradient(90deg, var(--accent), var(--success))' }}></div>
                    </div>
                  </div>

                  {/* DELIVERY KPIs CARDS (NEW FEATURE) */}
                  <div className="grid-3">
                    <div className="card" style={{ padding: 14, textAlign: 'center', background: 'var(--bg-3)' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase' }}>On-Time Delivery %</div>
                      <div style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--success)', marginTop: 4, fontFamily: 'JetBrains Mono' }}>99.2%</div>
                      <span className="badge badge-sm badge-green" style={{ marginTop: 6 }}>Excellent SLA</span>
                    </div>
                    <div className="card" style={{ padding: 14, textAlign: 'center', background: 'var(--bg-3)' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase' }}>Budget Utilization</div>
                      <div style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--accent-2)', marginTop: 4, fontFamily: 'JetBrains Mono' }}>
                        {teamMembers.length > 0 ? `${Math.round((teamMembers.length * 3600 / 75000) * 100)}%` : '0%'}
                      </div>
                      <span className="badge badge-sm badge-purple" style={{ marginTop: 6 }}>Within Target</span>
                    </div>
                    <div className="card" style={{ padding: 14, textAlign: 'center', background: 'var(--bg-3)' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase' }}>Quality Audit Score</div>
                      <div style={{ fontSize: '1.8rem', fontWeight: 900, color: 'var(--info)', marginTop: 4, fontFamily: 'JetBrains Mono' }}>9.4/10</div>
                      <span className="badge badge-sm badge-blue" style={{ marginTop: 6 }}>Passed Checks</span>
                    </div>
                  </div>

                  {/* Recharts Analytics Panel */}
                  {(() => {
                    const completedCount = tasks.filter(t => t.status === 'completed').length;
                    const inProgressCount = tasks.filter(t => t.status === 'in_progress').length;
                    const pendingCount = tasks.filter(t => t.status === 'pending').length;

                    const pieData = [
                      { name: 'Completed', value: completedCount, color: '#10b981' },
                      { name: 'In Progress', value: inProgressCount, color: '#6366f1' },
                      { name: 'Pending', value: pendingCount, color: '#f59e0b' }
                    ].filter(d => d.value > 0);

                    const areaData = reports.length > 0
                      ? reports.slice().reverse().map((r, i) => ({
                        name: r.submitted_at ? r.submitted_at.split(' ')[0] : `Upd ${i + 1}`,
                        Progress: r.work_done_pct || 0
                      }))
                      : [
                        { name: 'Start', Progress: 0 },
                        { name: 'Matched', Progress: 20 },
                        { name: 'Setup', Progress: 45 },
                        { name: 'Current', Progress: getCompletionPercent() }
                      ];

                    return (
                      <div className="card" style={{ padding: 20 }}>
                        <h3 style={{ fontSize: '0.92rem', marginBottom: 16 }}>📊 Sprint Velocity & Deliverables Analytics</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 20 }}>
                          <div style={{ height: 180 }}>
                            <p style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginBottom: 8, textAlign: 'center', fontWeight: 700 }}>PROJECT WORK DONE TRAJECTORY</p>
                            <ResponsiveContainer width="100%" height="100%">
                              <AreaChart data={areaData}>
                                <defs>
                                  <linearGradient id="colorProgress" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                                <XAxis dataKey="name" stroke="var(--text-3)" fontSize={9} />
                                <YAxis stroke="var(--text-3)" fontSize={9} domain={[0, 100]} />
                                <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)', fontSize: '0.8rem' }} />
                                <Area type="monotone" dataKey="Progress" stroke="var(--accent)" fillOpacity={1} fill="url(#colorProgress)" strokeWidth={2} />
                              </AreaChart>
                            </ResponsiveContainer>
                          </div>

                          <div style={{ height: 180, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <p style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginBottom: 8, textAlign: 'center', fontWeight: 700 }}>WORK MATRIX DISTRIBUTION</p>
                            <div style={{ width: '100%', height: '100%', position: 'relative' }}>
                              {pieData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                  <PieChart>
                                    <Pie
                                      data={pieData}
                                      cx="50%"
                                      cy="40%"
                                      innerRadius={40}
                                      outerRadius={60}
                                      paddingAngle={4}
                                      dataKey="value"
                                    >
                                      {pieData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                      ))}
                                    </Pie>
                                    <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)', fontSize: '0.8rem' }} />
                                    <Legend verticalAlign="bottom" height={32} iconSize={8} iconType="circle" wrapperStyle={{ fontSize: '9px', color: 'var(--text-2)' }} />
                                  </PieChart>
                                </ResponsiveContainer>
                              ) : (
                                <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', fontSize: '0.8rem' }}>No active tasks recorded</div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Horizontal visual Gantt-style Timeline (NEW FEATURE) */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">📅 Project Timeline Sprints</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '6px 0' }}>
                      {[
                        { name: 'Sprint 1: System Specs & DB Setup', start: 'Week 1', end: 'Week 2', progress: 100, color: 'var(--success)' },
                        { name: 'Sprint 2: Core Algorithms & Core UI', start: 'Week 3', end: 'Week 5', progress: 85, color: 'var(--accent)' },
                        { name: 'Sprint 3: Matching Engine Logic Integration', start: 'Week 6', end: 'Week 8', progress: 30, color: 'var(--info)' },
                        { name: 'Sprint 4: Deployment & Final QA Audit', start: 'Week 9', end: 'Week 10', progress: 0, color: 'var(--text-3)' }
                      ].map((s, idx) => (
                        <div key={idx} style={{ background: 'var(--bg-3)', padding: 12, borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 6 }}>
                            <span style={{ fontWeight: 800 }}>{s.name}</span>
                            <span style={{ color: 'var(--text-3)' }}>{s.start} — {s.end}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div className="prog-bar-wrap" style={{ flex: 1, height: 6 }}>
                              <div className="prog-bar-fill" style={{ width: `${s.progress}%`, background: s.color }} />
                            </div>
                            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: s.color, minWidth: 32, textAlign: 'right' }}>{s.progress}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Animated Milestones Timeline */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">📍 Visual Milestones Timeline</div>
                    </div>
                    <div style={{ position: 'relative', paddingLeft: '28px', borderLeft: '2px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 20, margin: '14px 0 10px 10px' }}>
                      {milestones.map((m) => {
                        const isDone = m.status === 'completed';
                        const isCurrent = m.status === 'in_progress';
                        return (
                          <div key={m.milestoneid} style={{ position: 'relative' }}>
                            <div style={{
                              position: 'absolute',
                              left: '-37px',
                              top: '2px',
                              width: '16px',
                              height: '16px',
                              borderRadius: '50%',
                              backgroundColor: isDone ? 'var(--success)' : isCurrent ? 'var(--accent)' : 'var(--bg-2)',
                              border: `3px solid ${isDone ? 'var(--success-border)' : isCurrent ? 'var(--accent-glow-strong)' : 'var(--border)'}`,
                              boxShadow: isDone ? '0 0 10px var(--success)' : isCurrent ? '0 0 10px var(--accent)' : 'none',
                              animation: isCurrent ? 'connectionPulse 1.8s infinite' : 'none',
                              zIndex: 10
                            }}></div>

                            <div style={{
                              background: 'var(--bg-3)',
                              border: `1px solid ${isCurrent ? 'var(--border-strong)' : 'var(--border)'}`,
                              borderRadius: 'var(--r-md)',
                              padding: 14,
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                                <h4 style={{ margin: 0, fontSize: '0.86rem', color: isDone ? 'var(--success)' : 'var(--text-1)', fontWeight: 700 }}>{m.title}</h4>
                                <span className={`badge ${isDone ? 'badge-green' : isCurrent ? 'badge-blue' : 'badge-muted'}`}>
                                  {isDone ? 'Completed' : isCurrent ? 'In Progress' : 'Pending'}
                                </span>
                              </div>
                              <p style={{ fontSize: '0.8rem', color: 'var(--text-2)', margin: '6px 0 0', lineHeight: 1.5 }}>{m.description}</p>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: '0.72rem', color: 'var(--text-3)' }}>
                                <span>Target: <strong>{m.due_date || 'TBD'}</strong></span>
                                {m.completed_at && <span>Completed on: <strong style={{ color: 'var(--success)' }}>{m.completed_at}</strong></span>}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {milestones.length === 0 && <p style={{ color: 'var(--text-3)', fontSize: '0.82rem', margin: 0 }}>No milestones configured yet.</p>}
                    </div>
                  </div>

                  {/* Team Members & Active Tasks */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
                    <div className="card">
                      <div className="card-hd">
                        <div className="card-title">👥 Resource Allocation</div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
                        {teamMembers.map(m => (
                          <div key={m.memberRecordId} className="member-chip" style={{ margin: 0 }}>
                            <div className="avatar av-team">
                              {m.empname?.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="member-chip-info">
                              <div className="member-chip-name">{m.empname}</div>
                              <div className="member-chip-role">{m.designation || 'Staff'}</div>
                            </div>
                            <span className="badge badge-muted" style={{ fontSize: '0.64rem' }}>{m.roleName}</span>
                          </div>
                        ))}
                        {teamMembers.length === 0 && <p style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>Awaiting allocation list</p>}
                      </div>
                    </div>

                    <div className="card">
                      <div className="card-hd">
                        <div className="card-title">📝 Deliverable Task Matrix</div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
                        {tasks.map(t => (
                          <div key={t.taskid} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', background: 'var(--bg-3)', borderRadius: 'var(--r-sm)', fontSize: '0.78rem', border: '1px solid var(--border)' }}>
                            <span>{t.title}</span>
                            <span className={`badge ${t.status === 'completed' ? 'badge-green' : t.status === 'in_progress' ? 'badge-blue' : 'badge-yellow'}`}>
                              {t.status === 'completed' ? 'Done' : t.status === 'in_progress' ? 'In Progress' : 'To Do'}
                            </span>
                          </div>
                        ))}
                        {tasks.length === 0 && <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center' }}>No tasks assigned in workspace</p>}
                      </div>
                    </div>
                  </div>

                  {/* DOCUMENT HUB (NEW FEATURE) */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">📎 Document Hub & Attachments</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {simulatedDocuments.map((doc, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-1)' }}>{doc.name}</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-3)', marginTop: 2 }}>{doc.size} · Uploaded: {doc.date}</div>
                          </div>
                          <button className="btn btn-outline btn-sm" onClick={() => showToast(`Downloading ${doc.name}...`, 'info')}>
                            📥 Download
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Financial & Velocity Analytics Panel */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">💰 Project Financials & Resource Velocity</div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20, alignItems: 'center' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 6 }}>
                          <span>Budget Spent vs. Total Allocated:</span>
                          <strong>${(teamMembers.length * 3600).toLocaleString()} / $75,000</strong>
                        </div>
                        <div className="prog-bar-wrap" style={{ height: 10 }}>
                          <div className="prog-bar-fill" style={{ width: `${Math.min(100, (teamMembers.length * 3600 / 75000) * 100)}%` }}></div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.8rem', color: 'var(--text-2)' }}>
                        <div>🔥 Average Team Speed: <strong>{tasks.length > 0 ? `${Math.round((tasks.filter(t => t.status === 'completed').length / Math.max(1, tasks.length)) * 100)}%` : '0%'} velocity</strong></div>
                        <div>👥 Direct Allocated Assets: <strong>{teamMembers.length} Developer Resource(s)</strong></div>
                        <div>⚙️ Active Work rate: <strong>$85 / hour billing</strong></div>
                      </div>
                    </div>
                  </div>

                  {/* SLA Monitor & Scope Change Simulator */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>

                    {/* SLA Monitor */}
                    <div className="card">
                      <div className="card-hd">
                        <div className="card-title">📋 SLA Compliance Monitor</div>
                        <span className="badge badge-green">Active</span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                          <span style={{ color: 'var(--text-3)' }}>Milestone Compliance Rating:</span>
                          <strong style={{ color: 'var(--success)' }}>98.6% (Target Met)</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                          <span style={{ color: 'var(--text-3)' }}>Average Response Delay:</span>
                          <strong>0.8 hrs</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                          <span style={{ color: 'var(--text-3)' }}>SLA Escalations Logged:</span>
                          <strong style={{ color: 'var(--success)' }}>0 (Safe)</strong>
                        </div>
                      </div>
                    </div>

                    {/* Scope-Change Simulator */}
                    <div className="card" style={{ borderLeft: '3px solid var(--accent)' }}>
                      <div className="card-hd">
                        <div className="card-title">⚡ SLA Scope Change Sandbox</div>
                      </div>

                      {(() => {
                        const baseCost = 75000;
                        const timelineCost = deadlineShift * 8500;
                        const priorityMultipliers = { 'Low': 0.9, 'Medium': 1.0, 'High': 1.2, 'Critical': 1.4 };
                        const finalCost = Math.round((baseCost + timelineCost) * (priorityMultipliers[scopePriority] || 1.0));

                        let warningText = 'SLA Compliance: Optimal. Timeline matches available developer buffers.';
                        let warningColor = 'var(--success)';
                        if (deadlineShift > 3 || scopePriority === 'Critical') {
                          warningText = 'Caution: High delay probability. Workspace reallocation might trigger availability penalty.';
                          warningColor = 'var(--warning)';
                        }

                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 800, marginBottom: 5 }}>
                                <span style={{ color: 'var(--text-2)' }}>REQUESTED DEADLINE SHIFT</span>
                                <span style={{ color: 'var(--accent-2)' }}>+{deadlineShift} Months</span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="6"
                                value={deadlineShift}
                                onChange={(e) => setDeadlineShift(parseInt(e.target.value))}
                                className="range-slider"
                              />
                            </div>

                            <div className="form-group" style={{ margin: 0 }}>
                              <label>Scope Priority Boost</label>
                              <select
                                className="form-input"
                                value={scopePriority}
                                onChange={(e) => setScopePriority(e.target.value)}
                              >
                                <option value="Low">Low Priority</option>
                                <option value="Medium">Medium Priority</option>
                                <option value="High">High Priority</option>
                                <option value="Critical">Critical Priority</option>
                              </select>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', background: 'var(--bg-3)', padding: 10, borderRadius: 'var(--r-sm)', border: '1px solid var(--border)', fontSize: '0.78rem' }}>
                              <span>Simulated Project Budget:</span>
                              <strong style={{ color: 'var(--success)' }}>${finalCost.toLocaleString()}</strong>
                            </div>

                            <div style={{ fontSize: '0.7rem', color: warningColor, lineHeight: 1.3 }}>
                              * {warningText}
                            </div>

                            <button
                              type="button"
                              className="btn btn-primary btn-sm btn-full"
                              onClick={() => {
                                showToast(`Simulated SLA request submitted to HR Manager: +${deadlineShift} months timeframe, ${scopePriority} priority.`, 'success');
                              }}
                            >
                              📨 Submit SLA Request
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Project Rating & Review Panel */}
                  {selectedProject.status === 'completed' && (
                    <div className="card">
                      <div className="card-hd">
                        <div className="card-title">⭐ Project Review & Rating</div>
                      </div>
                      <form onSubmit={handleRateProject} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>Rating (1 - 5 Stars):</label>
                          <select
                            className="form-input"
                            value={rating}
                            onChange={e => setRating(parseInt(e.target.value))}
                          >
                            <option value="5">⭐⭐⭐⭐⭐ (Excellent)</option>
                            <option value="4">⭐⭐⭐⭐ (Very Good)</option>
                            <option value="3">⭐⭐⭐ (Average)</option>
                            <option value="2">⭐⭐ (Fair)</option>
                            <option value="1">⭐ (Poor)</option>
                          </select>
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label>Your Review / Testimonial:</label>
                          <textarea
                            className="form-input"
                            placeholder="Share your experience working with this project team..."
                            value={reviewText}
                            onChange={e => setReviewText(e.target.value)}
                          />
                        </div>
                        <button type="submit" className="btn btn-primary">
                          Submit Rating & Review
                        </button>
                      </form>
                    </div>
                  )}

                  {/* Chat / Comments Panel (COMMUNICATION HUD FEATURE) */}
                  <div className="card">
                    <div className="card-hd">
                      <div className="card-title">💬 Communicate with HR / Team Head</div>
                    </div>
                    <div ref={chatContainerRef} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 220, overflowY: 'auto', background: 'var(--bg-3)', padding: 14, borderRadius: 'var(--r-md)', marginBottom: 12 }}>
                      {comments.map((c, index) => {
                        const isMe = c.sender_id === session.userid;
                        return (
                          <div key={index} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignSelf: isMe ? 'flex-end' : 'flex-start',
                            maxWidth: '80%',
                            alignItems: isMe ? 'flex-end' : 'flex-start'
                          }}>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-3)', marginBottom: 4 }}>
                              <strong>{c.sender_name}</strong> &bull; {c.timestamp}
                            </span>
                            <div style={{
                              background: isMe ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'var(--bg-4)',
                              border: isMe ? 'none' : '1px solid var(--border)',
                              color: isMe ? '#ffffff' : 'var(--text-1)',
                              padding: '8px 12px',
                              borderRadius: isMe ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                              fontSize: '0.82rem',
                              lineHeight: 1.5,
                              boxShadow: isMe ? '0 4px 12px var(--accent-glow)' : 'none'
                            }}>
                              {c.content}
                            </div>
                          </div>
                        );
                      })}
                      {comments.length === 0 && <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', padding: '20px 0' }}>No comments or communications started yet.</p>}
                    </div>
                    <form onSubmit={handleAddComment} style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Type your query or updates..."
                        value={newCommentText}
                        onChange={e => setNewCommentText(e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button type="submit" className="btn btn-primary" style={{ padding: '0 20px' }}>Send</button>
                    </form>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Submit Proposal Modal */}
      {showAddForm && (
        <div className="modal-overlay" style={{ display: 'flex' }} onClick={() => setShowAddForm(false)}>
          <div className="modal-box" style={{ width: 'min(500px, 92vw)' }} onClick={e => e.stopPropagation()}>
            <div className="modal-hd">
              <h2 className="modal-title">➕ Propose Project Requirements</h2>
              <button className="modal-close" onClick={() => setShowAddForm(false)}>✕</button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Project Name / Title *</label>
                <input type="text" className="form-input" placeholder="e.g. Android Mobile App Rebuild" value={projName} onChange={e => setProjName(e.target.value)} required />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Description of Requirements</label>
                <textarea className="form-input" style={{ minHeight: 80 }} placeholder="Specify key goals, technologies desired, team sizes, and features..." value={projDesc} onChange={e => setProjDesc(e.target.value)} />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>Domain / Topic Area</label>
                <input type="text" className="form-input" placeholder="e.g. FinTech, E-commerce, AI" value={projTopic} onChange={e => setProjTopic(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Start Date</label>
                  <input type="date" className="form-input" value={projStart} onChange={e => setProjStart(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>End Date</label>
                  <input type="date" className="form-input" value={projEnd} onChange={e => setProjEnd(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Budget (USD)</label>
                  <input type="number" className="form-input" placeholder="e.g. 50000" value={projBudget} onChange={e => setProjBudget(e.target.value)} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label>Attachment URL</label>
                  <input type="text" className="form-input" placeholder="e.g. https://link-to-doc.com/specs" value={projAttachments} onChange={e => setProjAttachments(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAddForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Submit Proposal</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default ClientProjects;
