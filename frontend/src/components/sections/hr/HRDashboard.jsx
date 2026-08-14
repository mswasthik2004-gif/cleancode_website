// frontend/src/components/sections/hr/HRDashboard.jsx
// ══════════════════════════════════════════════════════════════
//  PROFESSIONAL HR MANAGER DASHBOARD — Industrial Grade
//  Full Workflow: Create → Cluster → Assign → Track
// ══════════════════════════════════════════════════════════════
import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import CalendarPanel from './CalendarPanel';
import WorkforceManagement from './WorkforceManagement';
import { DB } from '../../../utils/api';
import { useAuth } from '../../../context/AuthContext';
import { useUI } from '../../../context/UIContext';
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, Legend, AreaChart, Area, CartesianGrid
} from 'recharts';

// ── Design Tokens ──────────────────────────────────────────────
const C = {
  indigo: '#6c63ff', blue: '#38bdf8', green: '#4ade80',
  yellow: '#fbbf24', red: '#f87171', pink: '#ec4899',
  purple: '#a78bfa', teal: '#2dd4bf', orange: '#fb923c'
};
const PALETTE = [C.indigo, C.blue, C.green, C.yellow, C.red, C.purple, C.teal, C.orange];

// ── Shared UI Atoms ────────────────────────────────────────────
const Btn = ({ children, onClick, variant = 'primary', sm, style = {}, disabled, type = 'button' }) => {
  const v = {
    primary: { background: C.indigo, color: '#fff', border: 'none' },
    success: { background: C.green, color: '#0a1a0a', border: 'none' },
    danger: { background: C.red, color: '#fff', border: 'none' },
    warning: { background: C.yellow, color: '#0a0a00', border: 'none' },
    outline: { background: 'transparent', color: 'var(--text-1)', border: '1px solid var(--border)' },
    ghost: { background: 'var(--glass-hover)', color: 'var(--text-1)', border: '1px solid var(--border)' },
    teal: { background: C.teal, color: '#0a1a1a', border: 'none' },
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{
      ...v[variant], padding: sm ? '6px 14px' : '9px 20px',
      borderRadius: 8, fontSize: sm ? '0.75rem' : '0.83rem', fontWeight: 700,
      cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
      transition: 'all 0.18s', opacity: disabled ? 0.5 : 1, ...style
    }}>{children}</button>
  );
};

const Input = ({ label, ...props }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    {label && <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>}
    <input {...props} style={{
      background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 10,
      padding: '11px 14px', fontSize: '0.83rem', color: 'var(--text-1)',
      fontFamily: 'inherit', outline: 'none', transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.06)', ...props.style
    }} onFocus={e => {
      e.target.style.borderColor = C.indigo;
      e.target.style.boxShadow = `0 0 0 3px rgba(108, 99, 255, 0.15), inset 0 2px 4px rgba(0,0,0,0.06)`;
    }} onBlur={e => {
      e.target.style.borderColor = 'var(--border)';
      e.target.style.boxShadow = 'inset 0 2px 4px rgba(0,0,0,0.06)';
    }} />
  </div>
);

const TextArea = ({ label, ...props }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    {label && <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>}
    <textarea {...props} style={{
      background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 10,
      padding: '11px 14px', fontSize: '0.83rem', color: 'var(--text-1)',
      fontFamily: 'inherit', outline: 'none', resize: 'vertical',
      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.06)', ...props.style
    }} onFocus={e => {
      e.target.style.borderColor = C.indigo;
      e.target.style.boxShadow = `0 0 0 3px rgba(108, 99, 255, 0.15), inset 0 2px 4px rgba(0,0,0,0.06)`;
    }} onBlur={e => {
      e.target.style.borderColor = 'var(--border)';
      e.target.style.boxShadow = 'inset 0 2px 4px rgba(0,0,0,0.06)';
    }} />
  </div>
);

const Select = ({ label, children, ...props }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    {label && <label style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>}
    <select {...props} style={{
      background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 10,
      padding: '11px 14px', fontSize: '0.83rem', color: 'var(--text-1)',
      fontFamily: 'inherit', outline: 'none',
      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.06)', ...props.style
    }} onFocus={e => {
      e.target.style.borderColor = C.indigo;
      e.target.style.boxShadow = `0 0 0 3px rgba(108, 99, 255, 0.15), inset 0 2px 4px rgba(0,0,0,0.06)`;
    }} onBlur={e => {
      e.target.style.borderColor = 'var(--border)';
      e.target.style.boxShadow = 'inset 0 2px 4px rgba(0,0,0,0.06)';
    }}>{children}</select>
  </div>
);

const Card = ({ children, style = {}, noPad, gradient }) => (
  <div style={{
    background: gradient || 'var(--bg-2)', border: '1px solid var(--border)',
    borderRadius: 16, padding: noPad ? 0 : '20px',
    boxShadow: '0 4px 20px rgba(0,0,0,.2)', ...style
  }}>{children}</div>
);

const SH = ({ title, action }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-1)' }}>{title}</div>
    {action}
  </div>
);

const Badge = ({ status }) => {
  const m = {
    pending: { label: 'Pending Review', bg: 'rgba(56,189,248,.15)', c: C.blue },
    planning: { label: 'AI Analysis', bg: 'rgba(167,139,250,.15)', c: C.purple },
    awaiting_team: { label: 'Awaiting Team', bg: 'rgba(251,191,36,.15)', c: C.yellow },
    active: { label: 'Active', bg: 'rgba(74,222,128,.15)', c: C.green },
    completed: { label: 'Completed', bg: 'rgba(108,99,255,.15)', c: C.indigo },
    rejected: { label: 'Rejected', bg: 'rgba(248,113,113,.15)', c: C.red },
  };
  const s = m[status] || m.pending;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 99, fontSize: '0.71rem', fontWeight: 700, background: s.bg, color: s.c }}>
    <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.c, display: 'inline-block' }} />{s.label}
  </span>;
};

const KpiCard = ({ label, value, sub, color = C.indigo, onClick, icon = '📊' }) => (
  <div onClick={onClick} className="metric-card" style={{
    '--metric-color': color,
    cursor: onClick ? 'pointer' : 'default',
    background: 'var(--bg-2)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    padding: '1.35rem',
    position: 'relative',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    minHeight: 148,
    transition: 'all 0.18s ease',
    boxShadow: 'var(--admin-shadow)'
  }}
    onMouseEnter={e => onClick && (e.currentTarget.style.transform = 'translateY(-3px)')}
    onMouseLeave={e => onClick && (e.currentTarget.style.transform = 'none')}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <span className="metric-label" style={{ color: 'var(--text-3)', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</span>
      <span className="metric-icon" style={{
        width: 38, height: 38, borderRadius: 8, display: 'inline-grid', placeItems: 'center',
        background: `${color}18`, color: color, fontSize: '1rem', fontWeight: 800
      }}>{icon}</span>
    </div>
    <div>
      <div className="metric-value" style={{ fontSize: '1.95rem', fontWeight: 800, color: 'var(--text-1)', marginTop: '0.5rem', lineHeight: 1 }}>{value}</div>
      {sub && (
        <div className="metric-meta" style={{ display: 'flex', gap: '0.35rem', marginTop: '0.4rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-3)' }}>
          {sub}
        </div>
      )}
    </div>
  </div>
);

// Project Wizard Step Indicator
const StepBar = ({ step, steps }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 24, overflowX: 'auto', paddingBottom: 4 }}>
    {steps.map((s, i) => (
      <React.Fragment key={i}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 80 }}>
          <div style={{
            width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 900, fontSize: '0.75rem', transition: 'all 0.2s',
            background: i < step ? C.green : i === step ? C.indigo : 'var(--bg-3)',
            color: i <= step ? '#fff' : 'var(--text-3)',
            border: `2px solid ${i < step ? C.green : i === step ? C.indigo : 'var(--border)'}`,
            boxShadow: i === step ? `0 0 12px ${C.indigo}66` : 'none'
          }}>{i < step ? '✓' : i + 1}</div>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, color: i === step ? C.indigo : 'var(--text-3)', textAlign: 'center', maxWidth: 80 }}>{s}</div>
        </div>
        {i < steps.length - 1 && <div style={{ flex: 1, height: 2, background: i < step ? C.green : 'var(--border)', minWidth: 20, transition: 'background 0.3s' }} />}
      </React.Fragment>
    ))}
  </div>
);

// Modal
const Modal = ({ show, onClose, title, width = 700, startMaximized = false, children }) => {
  const [isMaximized, setIsMaximized] = useState(startMaximized);

  useEffect(() => {
    if (show) {
      setIsMaximized(startMaximized);
    }
  }, [show, startMaximized]);

  if (!show) return null;

  const modalStyle = isMaximized ? {
    background: 'var(--bg-2)', width: '100vw', height: '100vh',
    maxHeight: '100vh', display: 'flex', flexDirection: 'column',
    overflow: 'hidden', minHeight: 0,
    animation: 'hrFadeIn .2s ease'
  } : {
    background: 'var(--bg-2)', borderRadius: 20, width: '100%', maxWidth: width,
    border: '1px solid var(--border)', boxShadow: '0 32px 80px rgba(0,0,0,.7)',
    maxHeight: '85vh', display: 'flex', flexDirection: 'column',
    overflow: 'hidden', minHeight: 0,
    animation: 'hrFadeIn .2s ease'
  };

  const overlayStyle = isMaximized ? {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
    zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center',
    backdropFilter: 'blur(6px)'
  } : {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
    zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center',
    backdropFilter: 'blur(6px)', padding: 20
  };

  return createPortal(
    <div onClick={onClose} style={overlayStyle}>
      <div onClick={e => e.stopPropagation()} style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ fontWeight: 900, fontSize: '1rem', color: 'var(--text-1)' }}>{title}</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button onClick={() => setIsMaximized(!isMaximized)} title={isMaximized ? "Restore size" : "Fullscreen"} style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: 'var(--text-2)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}>
              {isMaximized ? '🗗' : '🗖'}
            </button>
            <button onClick={onClose} title="Close" style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', color: 'var(--text-2)', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}>✕</button>
          </div>
        </div>
        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
          {children}
          <div style={{ height: 20, flexShrink: 0 }}></div>
        </div>
      </div>
    </div>,
    document.body
  );
};

// Credential Card - shows login info prominently
const CredCard = ({ label, value, mono, color = C.indigo }) => (
  <div style={{ background: 'var(--bg-3)', borderRadius: 10, padding: '12px 16px', border: `1px solid ${color}22` }}>
    <div style={{ fontSize: '0.66rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>{label}</div>
    <div style={{ fontWeight: 700, fontSize: '0.9rem', color, fontFamily: mono ? 'monospace' : 'inherit' }}>{value || '—'}</div>
  </div>
);

// Progress ring
const PBar = ({ pct, color = C.green }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
    <div style={{ flex: 1, background: 'var(--bg-3)', borderRadius: 99, height: 6, overflow: 'hidden' }}>
      <div style={{ width: `${Math.min(pct, 100)}%`, height: '100%', background: color, borderRadius: 99, transition: 'width 0.4s ease' }} />
    </div>
    <span style={{ fontSize: '0.75rem', fontWeight: 700, color, minWidth: 36 }}>{pct}%</span>
  </div>
);

// ══════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ══════════════════════════════════════════════════════════════
const HRDashboard = ({ activeSection }) => {
  const { session, login } = useAuth();
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();

  const handleImpersonate = async (userid) => {
    const res = await DB.post('impersonate_user', { userid });
    if (res.success && res.session) {
      login(res.session);
      showToast(`Logged in successfully as ${userid}!`, 'success');
      setProjModal(null);
    } else {
      showToast('Failed to switch user.', 'error');
    }
  };

  const [tab, setTab] = useState('home');
  const [projTab, setProjTab] = useState('all');
  const [workTab, setWorkTab] = useState('employees');
  const [biTab, setBiTab] = useState('workforce');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeSection) return;
    if (activeSection === 'dashboard') {
      setTab('home');
    } else if (activeSection === 'hr-projects') {
      setTab('projects');
    } else if (activeSection === 'hr-workforce') {
      setTab('workforce');
    } else if (activeSection === 'hr-analytics') {
      setTab('analytics');
    } else if (activeSection === 'hr-calendar') {
      setTab('calendar');
    } else if (activeSection === 'hr-notifications') {
      setTab('notifications');
    }
  }, [activeSection]);

  // ── Data ──────────────────────────────────────────────────
  const [stats, setStats] = useState({});
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [teamHeads, setTeamHeads] = useState([]);
  const [benched, setBenched] = useState([]);
  const [teams, setTeams] = useState([]);
  const [requests, setRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);

  // ── Filters ───────────────────────────────────────────────
  const [empSearch, setEmpSearch] = useState('');
  const [projSearch, setProjSearch] = useState('');

  // ── Project Wizard Modal ───────────────────────────────────
  const [projModal, setProjModal] = useState(null);
  const [wizStep, setWizStep] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCandidates, setAiCandidates] = useState([]);
  const [selectedHead, setSelectedHead] = useState(null);
  const [maxEmp, setMaxEmp] = useState(10);
  const [assignNote, setAssignNote] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [projTasks, setProjTasks] = useState([]);
  const [projTeamMembers, setProjTeamMembers] = useState([]);
  const [commentText, setCommentText] = useState('');

  // ── Create Project Modal ───────────────────────────────────
  const [createOpen, setCreateOpen] = useState(false);
  const [cpForm, setCpForm] = useState({ name: '', client: '', description: '', topic: '', startdate: '', enddate: '', client_phone: '', client_email: '', client_address: '' });
  const [cpSaving, setCpSaving] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  // ── Employee Detail Modal ──────────────────────────────────
  const [empModal, setEmpModal] = useState(null);
  const [empProfiles, setEmpProfiles] = useState([]);

  // ── Broadcast ─────────────────────────────────────────────
  const [bcastTitle, setBcastTitle] = useState('');
  const [bcastMsg, setBcastMsg] = useState('');

  // ── Gantt Simulation States ────────────────────────────────
  const [simProjId, setSimProjId] = useState('');
  const [simProj, setSimProj] = useState(null);
  const [simShiftMonths, setSimShiftMonths] = useState(0);

  // ── Retention AI & Flight-Risk States ──────────────────────
  const [retentionBudget, setRetentionBudget] = useState(50000);
  const [trainingBudget, setTrainingBudget] = useState(20000);
  const [wellnessWeight, setWellnessWeight] = useState(50);
  const [selectedRetentionEmpId, setSelectedRetentionEmpId] = useState(null);

  // Talent Campaign States
  const [recruitedReact, setRecruitedReact] = useState(0);
  const [recruitedPython, setRecruitedPython] = useState(0);

  // ── AI Copilot Project Planner States ──
  const [plannerMode, setPlannerMode] = useState(false);
  const [aiPlannerStep, setAiPlannerStep] = useState('draft'); // 'draft' | 'preview'
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [selectedHeadEmpid, setSelectedHeadEmpid] = useState('');
  const [selectedDevEmpids, setSelectedDevEmpids] = useState([]);
  const [plannerSkills, setPlannerSkills] = useState([]);

  // ── Active Project Edit States ──
  const [editActiveOpen, setEditActiveOpen] = useState(false);
  const [editActiveForm, setEditActiveForm] = useState({ projectid: '', name: '', client: '', description: '', topic: '', startdate: '', enddate: '', status: '', team_head_empid: '' });
  const [editSelectedDevEmpids, setEditSelectedDevEmpids] = useState([]);

  // ── Clustering Animation & Success Popup states ──
  const [clusteringActive, setClusteringActive] = useState(false);
  const [clusteringStep, setClusteringStep] = useState(0);
  const [assignSuccessOpen, setAssignSuccessOpen] = useState(false);
  const [assignedTeamHead, setAssignedTeamHead] = useState(null);
  const [assignedProjectName, setAssignedProjectName] = useState('');

  // ── Inline Proposal Acceptance State ──────────────────────
  const [proposalForms, setProposalForms] = useState({}); // keyed by notifid
  const [proposalAnalysisResults, setProposalAnalysisResults] = useState({}); // keyed by projectid
  const [proposalAnalyzing, setProposalAnalyzing] = useState({});
  const [proposalActioning, setProposalActioning] = useState({});

  // ── Section sync ──────────────────────────────────────────
  useEffect(() => {
    if (!activeSection) return;
    if (activeSection === 'dashboard') setTab('home');
    else if (activeSection.startsWith('hr-projects') || activeSection.startsWith('hr-ai')) setTab('projects');
    else if (activeSection.startsWith('hr-workforce')) { setTab('workforce'); setWorkTab(activeSection.replace('hr-workforce-', '') || 'employees'); }
    else if (activeSection.startsWith('hr-analytics')) { setTab('analytics'); setBiTab(activeSection.replace('hr-analytics-', '') || 'workforce'); }
    else if (activeSection.startsWith('hr-monitoring')) setTab('tracking');
    else if (activeSection.startsWith('hr-profile')) setTab('settings');
    else if (activeSection === 'hr-calendar') setTab('calendar');
    else if (activeSection === 'hr-timeline') setTab('timeline');
    else if (activeSection === 'hr-notifications') setTab('notifications');
  }, [activeSection]);

  // ── Data Fetching ─────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    const [sR, pR, eR, hR, bR, tR, rR, nR, aR] = await Promise.all([
      DB.fetch('get_hr_stats'),
      DB.fetch('get_projects'),
      DB.fetch('get_employees'),
      DB.fetch('get_team_heads_directory'),
      DB.fetch('get_benched_employees'),
      DB.fetch('get_teams'),
      DB.fetch('get_requests'),
      DB.fetch('get_notifications', { userid: session.userid }),
      DB.fetch('get_hr_analytics'),
    ]);
    if (sR && !sR.msg) setStats(sR);
    if (Array.isArray(pR)) setProjects(pR);
    if (Array.isArray(eR)) setEmployees(eR);
    if (Array.isArray(hR)) setTeamHeads(hR);
    if (Array.isArray(bR)) setBenched(bR);
    if (Array.isArray(tR)) setTeams(tR);
    if (Array.isArray(rR)) setRequests(rR);
    if (Array.isArray(nR)) setNotifications(nR);
    if (aR && !aR.msg) setAnalyticsData(aR);
    setLoading(false);
  }, [session]);

  useEffect(() => { load(); }, [load]);

  const handleDeleteProject = (projid, projName, e) => {
    if (e) e.stopPropagation();
    confirmAction(`Are you sure you want to delete project "${projName}"?`, async () => {
      showLoader('Deleting project...');
      const res = await DB.post('delete_project', { projectid: projid });
      hideLoader();
      if (res.success) {
        showToast('Project deleted successfully.', 'success');
        if (projModal && projModal.projectid === projid) {
          setProjModal(null);
        }
        load();
      } else {
        showToast(res.msg || 'Failed to delete project.', 'error');
      }
    });
  };

  // ── Computed ──────────────────────────────────────────────
  const pendingCount = projects.filter(p => p.status === 'pending').length;
  const pendingReqs = requests.filter(r => r.status === 'pending').length;
  const unreadNotifs = notifications.filter(n => n.is_read == 0).length;

  const filteredProjects = projects.filter(p => {
    const ms = !projSearch || p.name?.toLowerCase().includes(projSearch.toLowerCase()) || (p.client || '').toLowerCase().includes(projSearch.toLowerCase());
    const mt =
      projTab === 'all' ? true :
        projTab === 'pending' ? p.status === 'pending' :
          projTab === 'planning' ? ['planning', 'awaiting_team'].includes(p.status) :
            projTab === 'active' ? p.status === 'active' :
              projTab === 'completed' ? p.status === 'completed' :
                projTab === 'rejected' ? p.status === 'rejected' : true;
    return ms && mt;
  });

  const filteredEmployees = employees.filter(e =>
    !empSearch || e.empname?.toLowerCase().includes(empSearch.toLowerCase()) ||
    (e.department || '').toLowerCase().includes(empSearch.toLowerCase())
  );

  // ── Wizard Steps mapping ──────────────────────────────────
  const getWizStep = (status) => {
    if (status === 'pending') return 0;
    if (status === 'planning') return 1;
    if (status === 'awaiting_team') return 2;
    if (status === 'active') return 3;
    return 4;
  };

  // ── Project Actions ───────────────────────────────────────
  const openProject = async (p) => {
    setProjModal(p);
    setWizStep(getWizStep(p.status));
    setAiCandidates([]); setSelectedHead(null);
    setMaxEmp(p.max_employees || 10);
    if (p.status === 'active' || p.status === 'completed') {
      const [logs, tasks, members] = await Promise.all([
        DB.fetch('get_project_audit_logs', { projectid: p.projectid }),
        DB.fetch('get_project_tasks', { projectid: p.projectid }),
        p.teamid ? DB.fetch('get_team_members', { teamid: p.teamid }) : Promise.resolve([])
      ]);
      if (Array.isArray(logs)) setAuditLogs(logs);
      if (Array.isArray(tasks)) setProjTasks(tasks);
      if (Array.isArray(members)) setProjTeamMembers(members);
    } else { setAuditLogs([]); setProjTasks([]); setProjTeamMembers([]); }
  };

  const handleAccept = async () => {
    confirmAction(`Accept project "${projModal.name}"?`, async () => {
      showLoader('Accepting project...');
      const res = await DB.post('accept_project', { projectid: projModal.projectid });
      hideLoader();
      if (res.success) {
        showToast('Project accepted! Starting AI requirements analysis.', 'success');
        setProjModal(null);
        load();
      } else {
        showToast(res.msg, 'error');
      }
    });
  };

  const handleReject = async () => {
    const reason = prompt('Reason for rejection:') || 'Does not meet current requirements';
    confirmAction(`Reject project "${projModal.name}"?`, async () => {
      showLoader('Rejecting project...');
      const res = await DB.post('reject_project', { projectid: projModal.projectid, notes: reason });
      hideLoader();
      if (res.success) {
        showToast('Project rejected.', 'success');
        setProjModal(null);
        load();
      } else {
        showToast(res.msg, 'error');
      }
    });
  };

  const handleRequestChanges = async () => {
    const remarks = prompt('Specify requested changes / feedback for the client:') || 'Please refine project details and deliverables.';
    confirmAction(`Request changes for "${projModal.name}"?`, async () => {
      showLoader('Submitting changes request...');
      const res = await DB.post('request_changes_project', { projectid: projModal.projectid, notes: remarks });
      hideLoader();
      if (res.success) {
        showToast('Changes request submitted to client.', 'success');
        setProjModal(null);
        load();
      } else {
        showToast(res.msg, 'error');
      }
    });
  };

  const handleAIAnalyze = async () => {
    if (!projModal) return;
    setAiLoading(true);
    setAiCandidates([]);
    setClusteringActive(true);
    setClusteringStep(0);

    // Simulate clustering visualization steps
    for (let i = 0; i < 4; i++) {
      setClusteringStep(i);
      await new Promise(resolve => setTimeout(resolve, 600));
    }

    // Call new analyze_project_for_teamhead — returns skill matrix + ranked TH candidates
    const res = await DB.post('analyze_project_for_teamhead', { projectid: projModal.projectid });
    setClusteringActive(false);
    setAiLoading(false);

    if (res.success && res.rankedHeads && res.rankedHeads.length > 0) {
      setAiCandidates(res.rankedHeads);
      setSelectedHead(res.rankedHeads[0]);
      // Store skill matrix in projModal for display
      setProjModal(prev => ({
        ...prev,
        analysis_result: JSON.stringify({
          complexity: res.matrix?.length > 3 ? 'High' : res.matrix?.length > 1 ? 'Medium' : 'Low',
          duration: `${Math.max(2, (res.matrix?.length || 2) * 6)} weeks`,
          teamSize: Math.max(3, res.matrix?.length + 1),
          confidence: Math.min(97, 70 + res.rankedHeads[0]?.techMatch * 5),
          techs: res.matrix?.map(m => m.techName) || [],
          skillMatrix: res.matrix || []
        })
      }));
      showToast(`AI analysis complete! ${res.rankedHeads.length} candidates ranked. Top pick: ${res.rankedHeads[0].empname}`, 'success');
    } else {
      showToast(res.msg || 'No eligible Team Head candidates found.', 'error');
    }
  };

  const handleAssignHead = async () => {
    if (!selectedHead) return showToast('Select a Team Head first', 'warning');
    const limit = parseInt(maxEmp);
    if (isNaN(limit) || limit < 2 || limit > 20) {
      return showToast('Maximum team size limit must be between 2 and 20 employees.', 'warning');
    }
    confirmAction(`Assign ${selectedHead.empname} as Team Head?`, async () => {
      showLoader('Assigning Team Head...');
      const res = await DB.post('assign_team_head', {
        projectid: projModal.projectid, empid: selectedHead.empid,
        limit: limit, reason: assignNote || 'AI-recommended selection'
      });
      hideLoader();
      if (res.success) {
        setAssignedTeamHead(selectedHead);
        setAssignedProjectName(projModal.name);
        setAssignSuccessOpen(true);
        setProjModal(null);
        load();
      }
      else showToast(res.msg, 'error');
    });
  };
  const handleResetPassword = async (empid) => {
    if (!empid) return;
    confirmAction('Reset Team Head password?', async () => {
      showLoader('Resetting password...');
      const res = await DB.post('reset_team_head_password', { empid });
      hideLoader();
      if (res.success) {
        showToast(`Password successfully reset! New temporary password: ${res.newPassword}`, 'success');
        load();
      } else {
        showToast(res.msg, 'error');
      }
    });
  };

  const handleComplete = async () => {
    confirmAction(`Mark "${projModal.name}" as COMPLETED?`, async () => {
      const res = await DB.post('complete_project', { projectid: projModal.projectid });
      if (res.success) { showToast('Project completed! Resources released.', 'success'); setProjModal(null); load(); }
      else showToast(res.msg, 'error');
    });
  };

  const handleComment = async () => {
    if (!commentText.trim()) return;
    const res = await DB.post('add_project_comment', { projectid: projModal.projectid, action: 'HR Note', details: commentText.trim() });
    if (res.success) {
      setCommentText('');
      const logs = await DB.fetch('get_project_audit_logs', { projectid: projModal.projectid });
      if (Array.isArray(logs)) setAuditLogs(logs);
    }
  };

  const validateProjectForm = () => {
    if (!cpForm.name || !cpForm.name.trim()) {
      showToast('Project Title is required.', 'warning');
      return false;
    }
    if (!cpForm.client || !cpForm.client.trim()) {
      showToast('Client / Company name is required.', 'warning');
      return false;
    }
    if (!cpForm.startdate) {
      showToast('Start Date is required.', 'warning');
      return false;
    }
    if (!cpForm.enddate) {
      showToast('Deadline (End Date) is required.', 'warning');
      return false;
    }

    const start = new Date(cpForm.startdate);
    const end = new Date(cpForm.enddate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      showToast('Please enter valid dates.', 'warning');
      return false;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (start < today) {
      showToast('Start Date cannot be in the past.', 'warning');
      return false;
    }
    if (end <= start) {
      showToast('Deadline must be after the Start Date.', 'warning');
      return false;
    }

    // Client email validation if provided
    if (cpForm.client_email && cpForm.client_email.trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cpForm.client_email.trim())) {
        showToast('Please enter a valid client email address.', 'warning');
        return false;
      }
    }

    // Client phone validation if provided (minimum length 10 digits/characters)
    if (cpForm.client_phone && cpForm.client_phone.trim() !== '') {
      const cleanPhone = cpForm.client_phone.replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        showToast('Please enter a valid phone number (at least 10 digits).', 'warning');
        return false;
      }
    }

    return true;
  };

  const handleAICopilotAnalyze = async () => {
    if (!validateProjectForm()) return;
    setAiLoading(true);
    showLoader('AI analyzing project details & recommending team structure...');
    const res = await DB.fetch('ai_copilot_analyze', {
      name: cpForm.name,
      topic: cpForm.topic,
      description: cpForm.description
    });
    hideLoader();
    setAiLoading(false);
    if (res.success) {
      setAiAnalysis(res);
      setPlannerSkills(res.matrix || []);
      if (res.teamHeads && res.teamHeads.length > 0) {
        setSelectedHeadEmpid(res.teamHeads[0].empid);
      } else {
        setSelectedHeadEmpid('');
      }

      // Auto select top benched developer for each role
      const autoDevs = [];
      if (res.matrix && res.developers) {
        res.matrix.forEach(m => {
          const key = `${m.roleid}_${m.techid}`;
          const devs = res.developers[key] || [];
          const availableDev = devs.find(d => d.availability === 'Available');
          if (availableDev) {
            autoDevs.push(availableDev.empid);
          } else if (devs.length > 0) {
            autoDevs.push(devs[0].empid);
          }
        });
      }
      setSelectedDevEmpids(autoDevs);
      setAiPlannerStep('preview');
      showToast('AI analysis completed successfully!', 'success');
    } else {
      showToast(res.msg || 'AI Analysis failed.', 'error');
    }
  };

  const handleAICopilotConfirm = async () => {
    if (!selectedHeadEmpid) {
      showToast('Please select a Team Head for the project.', 'warning');
      return;
    }
    setCpSaving(true);
    showLoader('Deploying project and lock-allocating team members...');
    const res = await DB.post('ai_copilot_confirm_project', {
      ...cpForm,
      team_head_empid: selectedHeadEmpid,
      skills: plannerSkills,
      developers: selectedDevEmpids
    });
    hideLoader();
    setCpSaving(false);
    if (res.success) {
      showToast(res.msg || 'Project & Team successfully deployed!', 'success');
      setCreateOpen(false);
      setPlannerMode(false);
      setAiPlannerStep('draft');
      setAiAnalysis(null);
      setSelectedFile(null);
      setCpForm({ name: '', client: '', description: '', topic: '', startdate: '', enddate: '', client_phone: '', client_email: '', client_address: '', auto_assign_head: false });
      load();
      setTab('projects'); setProjTab('active');
    } else {
      showToast(res.msg || 'Deployment failed.', 'error');
    }
  };

  const handleInstantOneClickDeploy = async () => {
    if (!validateProjectForm()) return;
    setCpSaving(true);
    showLoader('⚡ Executing Instant AI One-Click Deploy...');
    const res = await DB.post('ai_one_click_deploy', {
      ...cpForm
    });
    hideLoader();
    setCpSaving(false);
    if (res.success) {
      showToast(res.msg || 'One-Click Deployment successful!', 'success');
      setCreateOpen(false);
      setPlannerMode(false);
      setAiPlannerStep('draft');
      setAiAnalysis(null);
      setSelectedFile(null);
      setCpForm({ name: '', client: '', description: '', topic: '', startdate: '', enddate: '', client_phone: '', client_email: '', client_address: '', auto_assign_head: false });
      load();
      setTab('projects');
      setProjTab('active');
    } else {
      showToast(res.msg || 'One-Click Deployment failed.', 'error');
    }
  };

  const handleOpenActiveTeamEditor = () => {
    setEditActiveForm({
      projectid: projModal.projectid,
      name: projModal.name,
      client: projModal.client,
      description: projModal.description || '',
      topic: projModal.topic || '',
      startdate: projModal.startdate || '',
      enddate: projModal.enddate || '',
      status: projModal.status || 'active',
      team_head_empid: projModal.team_head_empid || ''
    });
    setEditSelectedDevEmpids(projTeamMembers.map(m => m.empid));
    setEditActiveOpen(true);
  };

  const handleSaveActiveTeam = async (e) => {
    e.preventDefault();
    if (!editActiveForm.name.trim() || !editActiveForm.client.trim() || !editActiveForm.team_head_empid) {
      showToast('Name, Client, and Team Head are required.', 'warning');
      return;
    }
    if (!editActiveForm.startdate) {
      showToast('Start Date is required.', 'warning');
      return;
    }
    if (!editActiveForm.enddate) {
      showToast('Deadline is required.', 'warning');
      return;
    }
    const start = new Date(editActiveForm.startdate);
    const end = new Date(editActiveForm.enddate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      showToast('Please enter valid dates.', 'warning');
      return;
    }
    if (end <= start) {
      showToast('Deadline must be after the Start Date.', 'warning');
      return;
    }
    showLoader('Updating project configuration and team members...');
    const res = await DB.post('ai_copilot_update_team', {
      ...editActiveForm,
      developers: editSelectedDevEmpids
    });
    hideLoader();
    if (res.success) {
      showToast(res.msg || 'Configuration updated successfully!', 'success');
      setEditActiveOpen(false);

      // Refresh current project
      const list = await DB.fetch('get_projects');
      if (Array.isArray(list)) {
        setProjects(list);
        const updatedProj = list.find(p => p.projectid === projModal.projectid);
        if (updatedProj) {
          openProject(updatedProj);
        } else {
          setProjModal(null);
        }
      }
      load();
    } else {
      showToast(res.msg || 'Failed to update team.', 'error');
    }
  };

  const handleCreateProject = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!validateProjectForm()) return;
    setCpSaving(true);
    const res = await DB.post('create_project', { ...cpForm });
    setCpSaving(false);
    if (res.success || res.projectid) {
      showToast(res.msg || 'Project created successfully!', 'success');
      setCreateOpen(false);
      setSelectedFile(null);
      setCpForm({ name: '', client: '', description: '', topic: '', startdate: '', enddate: '', client_phone: '', client_email: '', client_address: '', auto_assign_head: false });
      load();
      setTab('projects'); setProjTab('planning');
    } else showToast(res.msg || 'Failed to create project', 'error');
  };

  const handleApproveReq = async (reqid) => {
    confirmAction('Approve this request?', async () => {
      const res = await DB.post('approve_request', { reqid, notes: 'Approved by HR Manager' });
      if (res.success) { showToast('Approved!', 'success'); load(); }
      else showToast(res.msg, 'error');
    });
  };

  const handleRejectReq = async (reqid) => {
    const reason = prompt('Reason:') || 'Not meeting requirements';
    confirmAction('Reject this request?', async () => {
      const res = await DB.post('reject_request', { reqid, notes: reason });
      if (res.success) { showToast('Rejected.', 'success'); load(); }
      else showToast(res.msg, 'error');
    });
  };

  const handleBroadcast = async (e) => {
    e.preventDefault();
    const res = await DB.post('send_broadcast', { title: bcastTitle, content: bcastMsg, type: 'broadcast' });
    if (res.success) { showToast('Broadcast sent!', 'success'); setBcastTitle(''); setBcastMsg(''); }
    else showToast(res.msg, 'error');
  };

  const markNotifRead = async () => {
    await DB.fetch('mark_notifications_read', { userid: session.userid });
    setNotifications(prev => prev.map(n => ({ ...n, is_read: 1 })));
  };

  const openEmployee = async (emp) => {
    setEmpModal(emp);
    const profiles = await DB.fetch('get_employee_profiles', { empid: emp.empid });
    setEmpProfiles(Array.isArray(profiles) ? profiles : []);
  };

  // ── LOADING ───────────────────────────────────────────────
  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', flexDirection: 'column', gap: 16 }}>
      <div style={{ width: 48, height: 48, borderRadius: '50%', border: `3px solid var(--border)`, borderTopColor: C.indigo, animation: 'hrSpin 0.8s linear infinite' }} />
      <p style={{ color: 'var(--text-3)', fontSize: '0.85rem' }}>Loading HR Dashboard…</p>
    </div>
  );

  const WSTEPS = ['Review', 'AI Cluster', 'Team Head', 'Active', 'Done'];
  const statusColor = { pending: C.blue, planning: C.purple, awaiting_team: C.yellow, active: C.green, completed: C.indigo, rejected: C.red };

  // ════════════════════════════════════════════════════════════
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

      {/* ── TOP TAB BAR ─────────────────────────────────────── */}
      <div style={{
        display: 'flex', gap: 4, padding: '10px 20px',
        background: 'var(--bg-1)', borderBottom: '1px solid var(--border)',
        borderRadius: '14px 14px 0 0', flexWrap: 'wrap', alignItems: 'center',
        position: 'sticky', top: 0, zIndex: 100, backdropFilter: 'blur(12px)'
      }}>
        {[
          { k: 'home', label: 'Dashboard' },
          { k: 'projects', label: 'Projects', badge: pendingCount },
          { k: 'workforce', label: 'Workforce' },
          { k: 'tracking', label: 'Tracking' },
          { k: 'timeline', label: 'Ops Timeline' },
          { k: 'analytics', label: 'Analytics' },
          { k: 'retention', label: 'Retention AI' },
          { k: 'settings', label: 'Settings', badge: pendingReqs },
        ].map(t => (
          <button key={t.k} onClick={() => setTab(t.k)} style={{
            padding: '8px 18px', borderRadius: 10, border: 'none', cursor: 'pointer',
            fontFamily: 'inherit', fontSize: '0.82rem', fontWeight: 700,
            background: tab === t.k ? C.indigo : 'transparent',
            color: tab === t.k ? '#fff' : 'var(--text-2)',
            boxShadow: tab === t.k ? `0 4px 14px ${C.indigo}44` : 'none',
            transition: 'all 0.18s', position: 'relative'
          }}>
            {t.label}
            {t.badge > 0 && <span style={{ position: 'absolute', top: -4, right: -4, background: C.red, color: '#fff', fontSize: '0.6rem', fontWeight: 800, borderRadius: 99, padding: '2px 5px', lineHeight: 1 }}>{t.badge > 9 ? '9+' : t.badge}</span>}
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {unreadNotifs > 0 && <span style={{ fontSize: '0.73rem', color: C.yellow, fontWeight: 700 }}>
            {unreadNotifs} unread
          </span>}
          <Btn sm variant="primary" onClick={() => { setCreateOpen(true); }}>+ New Project</Btn>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', padding: '6px 12px', background: 'var(--bg-3)', borderRadius: 8 }}>
            {session.fullname}
          </div>
        </div>
      </div>

      {/* ── CONTENT ─────────────────────────────────────────── */}
      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 24 }}>

        {/* ════ TAB: HOME ════════════════════════════════════ */}
        {tab === 'home' && (
          <>
            {/* Welcome */}
            <div style={{
              background: `linear-gradient(135deg, rgba(108,99,255,.12), rgba(56,189,248,.06))`,
              border: `1px solid rgba(108,99,255,.25)`, borderRadius: 18, padding: '24px 28px',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
            }}>
              <div>
                <h1 style={{ fontSize: '1.4rem', fontWeight: 900, marginBottom: 6 }}>
                  Welcome back, {session.fullname}
                </h1>
                <p style={{ color: 'var(--text-2)', fontSize: '0.85rem' }}>
                  HR Executive Dashboard · {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Btn onClick={() => { setTab('projects'); setProjTab('pending'); }} variant="primary">Review Proposals ({pendingCount})</Btn>
                <Btn onClick={() => setCreateOpen(true)} variant="teal">+ Create Project</Btn>
                <Btn onClick={() => setTab('workforce')} variant="ghost">Workforce</Btn>
              </div>
            </div>

            {/* KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16, marginBottom: 10 }}>
              <KpiCard label="Total Employees" value={stats.totalEmp || 0} color={C.blue} icon="👥" onClick={() => setTab('workforce')} />
              <KpiCard label="Pending Proposals" value={stats.pendingProj || 0} color={C.yellow} icon="📥" onClick={() => { setTab('projects'); setProjTab('pending'); }} />
              <KpiCard label="In Planning" value={stats.awaitingTeam || 0} color={C.purple} icon="📋" onClick={() => { setTab('projects'); setProjTab('planning'); }} />
              <KpiCard label="Active Projects" value={stats.activeProj || 0} color={C.green} icon="⚡" onClick={() => { setTab('projects'); setProjTab('active'); }} />
              <KpiCard label="Completed" value={stats.completedProj || 0} color={C.indigo} icon="✅" onClick={() => { setTab('projects'); setProjTab('completed'); }} />
              <KpiCard label="Benched Talent" value={stats.benchedEmp || 0} sub="Available" color={C.teal} icon="⏳" onClick={() => { setTab('workforce'); setWorkTab('benched'); }} />
              <KpiCard label="Pending Requests" value={stats.pendingRequests || 0} color={C.red} icon="🔔" onClick={() => setTab('settings')} />
              <KpiCard label="Active Teams" value={stats.totalTeams || 0} color={C.pink} icon="🤝" onClick={() => { setTab('workforce'); setWorkTab('teams'); }} />
            </div>

            {/* Pipeline Kanban */}
            <Card style={{ padding: '24px' }}>
              <SH title="Enterprise Workflow Pipeline" action={<Btn sm variant="outline" onClick={() => setTab('projects')}>All Projects →</Btn>} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14, overflowX: 'auto', paddingBottom: 6 }}>
                {[
                  { label: 'New Proposals', color: C.blue, bg: 'rgba(56,189,248,0.03)', items: projects.filter(p => p.status === 'pending') },
                  { label: 'AI Analysis', color: C.purple, bg: 'rgba(167,139,250,0.03)', items: projects.filter(p => p.status === 'planning') },
                  { label: 'Awaiting Team', color: C.yellow, bg: 'rgba(251,191,36,0.03)', items: projects.filter(p => p.status === 'awaiting_team') },
                  { label: 'Active', color: C.green, bg: 'rgba(74,222,128,0.03)', items: projects.filter(p => p.status === 'active') },
                  { label: 'Completed', color: C.indigo, bg: 'rgba(108,99,255,0.03)', items: projects.filter(p => p.status === 'completed') },
                ].map((col, i) => (
                  <div key={i} style={{ background: col.bg, border: '1px solid var(--border)', borderRadius: 10, padding: 12, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 240 }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 800, color: col.color, paddingBottom: 8, borderBottom: `2px solid ${col.color}44`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>{col.label}</span>
                      <span style={{ background: `${col.color}15`, color: col.color, borderRadius: 99, padding: '2px 8px', fontSize: '0.68rem', fontWeight: 800 }}>{col.items.length}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                      {col.items.slice(0, 3).map(p => (
                        <div key={p.projectid} onClick={() => { setTab('projects'); openProject(p); }}
                          style={{
                            padding: '12px',
                            background: 'var(--bg-2)',
                            borderRadius: 8,
                            cursor: 'pointer',
                            border: '1px solid var(--border)',
                            borderLeft: `3px solid ${col.color}`,
                            boxShadow: 'var(--admin-shadow)',
                            transition: 'all 0.16s ease'
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.transform = 'translateY(-2px)';
                            e.currentTarget.style.borderColor = col.color;
                            e.currentTarget.style.boxShadow = 'var(--admin-shadow-lg)';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.transform = 'none';
                            e.currentTarget.style.borderColor = 'var(--border)';
                            e.currentTarget.style.boxShadow = 'var(--admin-shadow)';
                          }}
                        >
                          <div style={{ fontWeight: 700, color: 'var(--text-1)', fontSize: '0.78rem', marginBottom: 4, lineHeight: 1.3 }}>{p.name}</div>
                          <div style={{ color: 'var(--text-3)', fontSize: '0.68rem', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>{p.client}</span>
                            {p.priority && (
                              <span style={{
                                width: 6, height: 6, borderRadius: '50%',
                                background: p.priority === 'High' ? C.red : (p.priority === 'Medium' ? C.orange : C.green)
                              }} />
                            )}
                          </div>
                        </div>
                      ))}
                      {col.items.length === 0 && (
                        <div style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1px dashed var(--border)',
                          borderRadius: 8,
                          minHeight: 80,
                          color: 'var(--text-3)',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em'
                        }}>
                          Empty
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Visual Intelligence Graphs Row */}
            {analyticsData && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 18, margin: '6px 0 10px 0' }}>
                <Card style={{ display: 'flex', flexDirection: 'column' }}>
                  <SH title="Talent Utilization Rate" />
                  <div style={{ flex: 1, minHeight: '180px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analyticsData.availability || []} cx="50%" cy="50%" innerRadius={50} outerRadius={70} paddingAngle={3} dataKey="value" nameKey="name">
                          {(analyticsData.availability || []).map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                        </Pie>
                        <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 6, fontSize: '0.72rem', marginTop: 10 }}>
                    {(analyticsData.availability || []).map((av, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: PALETTE[idx % PALETTE.length] }} />
                        <span style={{ color: 'var(--text-3)' }}>{av.name}: <strong>{av.value}</strong></span>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card style={{ display: 'flex', flexDirection: 'column' }}>
                  <SH title="Project Performance Timeline" />
                  <div style={{ flex: 1, minHeight: '210px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analyticsData.monthlyCompletion || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                        <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)' }} />
                        <Legend wrapperStyle={{ fontSize: '0.74rem' }} />
                        <Area type="monotone" dataKey="completed" name="Completed Projects" stroke={C.green} fill={`${C.green}22`} strokeWidth={2} />
                        <Area type="monotone" dataKey="active" name="Active Production" stroke={C.indigo} fill={`${C.indigo}22`} strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>
            )}

            {/* Bottom grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 18 }}>
              <Card>
                <SH title="Recent Activity" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                  {(stats.recentActivity || []).length === 0 && <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>No recent activity</div>}
                  {(stats.recentActivity || []).map((a, i) => (
                    <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: '0.78rem' }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-1)' }}>{a.action}</div>
                      <div style={{ color: 'var(--text-3)', marginTop: 2, fontSize: '0.7rem' }}>{a.projectName || '—'} · {a.timestamp?.split(' ')[0]}</div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <SH title="Upcoming Deadlines" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(stats.upcomingDeadlines || []).length === 0 && <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>No upcoming deadlines</div>}
                  {(stats.upcomingDeadlines || []).map((d, i) => {
                    const days = Math.ceil((new Date(d.enddate) - new Date()) / 86400000);
                    const uc = days <= 3 ? C.red : days <= 7 ? C.yellow : C.green;
                    return (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <div>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>{d.name}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-3)' }}>{d.client}</div>
                        </div>
                        <span style={{ background: `${uc}22`, color: uc, borderRadius: 99, padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700 }}>{days}d</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
              <Card>
                <SH title={`Notifications (${unreadNotifs} new)`} action={unreadNotifs > 0 && <Btn sm variant="ghost" onClick={markNotifRead}>Mark Read</Btn>} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                  {notifications.length === 0 && <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>No notifications</div>}
                  {notifications.slice(0, 6).map(n => (
                    <div key={n.notifid} style={{ padding: '8px 10px', borderRadius: 8, background: n.is_read == 0 ? `rgba(108,99,255,.07)` : 'transparent', borderLeft: n.is_read == 0 ? `3px solid ${C.indigo}` : '3px solid transparent', fontSize: '0.75rem' }}>
                      <div style={{ fontWeight: 700 }}>{n.title}</div>
                      <div style={{ color: 'var(--text-3)', marginTop: 2, fontSize: '0.68rem' }}>{n.timestamp?.split(' ')[0]}</div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </>
        )}

        {/* ════ TAB: PROJECTS ════════════════════════════════ */}
        {tab === 'projects' && (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
              {[
                { k: 'all', label: 'All Projects', count: projects.length },
                { k: 'pending', label: 'New Proposals', count: projects.filter(p => p.status === 'pending').length },
                { k: 'planning', label: 'In Planning', count: projects.filter(p => ['planning', 'awaiting_team'].includes(p.status)).length },
                { k: 'active', label: 'Active', count: projects.filter(p => p.status === 'active').length },
                { k: 'completed', label: 'Completed', count: projects.filter(p => p.status === 'completed').length },
                { k: 'rejected', label: 'Rejected', count: projects.filter(p => p.status === 'rejected').length },
              ].map(t => (
                <button key={t.k} onClick={() => setProjTab(t.k)} style={{
                  padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontSize: '0.78rem', fontWeight: 700, fontFamily: 'inherit', transition: 'all 0.15s',
                  background: projTab === t.k ? C.indigo : 'var(--bg-3)',
                  color: projTab === t.k ? '#fff' : 'var(--text-2)',
                }}>
                  {t.label} {t.count > 0 && <span style={{ opacity: 0.8 }}>({t.count})</span>}
                </button>
              ))}
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
                <Input placeholder="Search projects..." value={projSearch} onChange={e => setProjSearch(e.target.value)} style={{ width: 200 }} />
                <Btn variant="primary" onClick={() => setCreateOpen(true)}>+ Create Project</Btn>
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-3)' }}>
                <div style={{ fontSize: '3rem', marginBottom: 12 }}>📭</div>
                <div style={{ fontWeight: 700 }}>No projects in this category</div>
                <Btn style={{ marginTop: 16 }} onClick={() => setCreateOpen(true)}>Create First Project</Btn>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px,1fr))', gap: 16 }}>
                {filteredProjects.map(p => {
                  const sc = statusColor[p.status] || C.blue;
                  return (
                    <div key={p.projectid} onClick={() => openProject(p)} style={{
                      background: 'var(--bg-2)', border: `1px solid var(--border)`, borderRadius: 16,
                      padding: 20, cursor: 'pointer', transition: 'all 0.2s',
                      borderLeft: `3px solid ${sc}`,
                    }}
                      onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.boxShadow = `0 12px 30px rgba(0,0,0,.3)`; }}
                      onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.95rem', marginBottom: 2 }}>{p.name}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>Client: {p.client}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <Badge status={p.status} />
                          <button
                            title="Delete Project"
                            onClick={(e) => handleDeleteProject(p.projectid, p.name, e)}
                            style={{
                              background: 'rgba(239,68,68,0.1)',
                              border: '1px solid rgba(239,68,68,0.3)',
                              color: 'var(--red, #ef4444)',
                              cursor: 'pointer',
                              padding: '2px 6px',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              transition: 'all 0.2s'
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.25)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-2)', lineHeight: 1.5, marginBottom: 12, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {p.description || 'No description provided.'}
                      </p>
                      <div style={{ display: 'flex', gap: 12, fontSize: '0.71rem', color: 'var(--text-3)', flexWrap: 'wrap', marginBottom: 8 }}>
                        {p.topic && <span>Topic: {p.topic}</span>}
                        {p.startdate && <span>Start: {p.startdate}</span>}
                        {p.enddate && <span>Due: {p.enddate}</span>}
                        {p.teamHeadName && <span style={{ color: C.green, fontWeight: 700 }}>TH: {p.teamHeadName}</span>}
                        {p.max_employees && <span>Max: {p.max_employees} emp</span>}
                      </div>
                      {/* Workflow progress bar */}
                      <div style={{ display: 'flex', gap: 4 }}>
                        {['pending', 'planning', 'awaiting_team', 'active', 'completed'].map((s, i) => {
                          const ci = ['pending', 'planning', 'awaiting_team', 'active', 'completed'].indexOf(p.status);
                          return <div key={s} style={{ flex: 1, height: 3, borderRadius: 99, background: i <= ci ? (statusColor[s] || C.blue) : 'var(--bg-3)', transition: 'background 0.3s' }} />;
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ════ TAB: WORKFORCE ═══════════════════════════════ */}
        {tab === 'workforce' && (
          <>
            <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--border)', paddingBottom: 12, flexWrap: 'wrap' }}>
              {[
                { k: 'employees', label: 'All Employees', count: employees.length },
                { k: 'heads', label: 'Team Heads', count: teamHeads.length },
                { k: 'benched', label: 'Available', count: benched.length },
                { k: 'teams', label: 'Active Teams', count: teams.length },
                { k: 'requests', label: 'Requests', count: requests.filter(r => r.status === 'pending').length },
                { k: 'resumes', label: 'ATS CV Parser' },
                { k: 'training', label: 'AI Skills Allocator' },
                { k: 'certs', label: 'Certs Review' }
              ].map(t => (
                <button key={t.k} onClick={() => setWorkTab(t.k)} style={{
                  padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontSize: '0.78rem', fontWeight: 700, fontFamily: 'inherit',
                  background: workTab === t.k ? C.indigo : 'var(--bg-3)',
                  color: workTab === t.k ? '#fff' : 'var(--text-2)',
                }}>{t.label} ({t.count})</button>
              ))}
              {workTab === 'employees' && (
                <div style={{ marginLeft: 'auto' }}>
                  <Input placeholder="Search..." value={empSearch} onChange={e => setEmpSearch(e.target.value)} style={{ width: 200 }} />
                </div>
              )}
            </div>

            {/* All Employees */}
            {workTab === 'employees' && (
              <Card>
                <SH title={`Employee Directory (${filteredEmployees.length})`} />
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.83rem' }}>
                    <thead>
                      <tr>{['Name', 'Dept', 'Designation', 'Email', 'DOJ', 'Skills', ''].map(h => (
                        <th key={h} style={{ padding: '8px 14px', textAlign: 'left', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--border)' }}>{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map(e => (
                        <tr key={e.empid} style={{ transition: 'background 0.1s' }}
                          onMouseEnter={e2 => e2.currentTarget.style.background = 'var(--glass-hover)'}
                          onMouseLeave={e2 => e2.currentTarget.style.background = 'transparent'}
                        >
                          <td style={{ padding: '10px 14px', fontWeight: 700 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ width: 32, height: 32, borderRadius: '50%', background: `linear-gradient(135deg,${C.indigo},${C.blue})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.7rem', fontWeight: 900, flexShrink: 0 }}>
                                {(e.empname || 'E').slice(0, 2).toUpperCase()}
                              </div>
                              {e.empname}
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px', color: 'var(--text-2)' }}>{e.department || '—'}</td>
                          <td style={{ padding: '10px 14px', color: 'var(--text-2)' }}>{e.designation || '—'}</td>
                          <td style={{ padding: '10px 14px', fontSize: '0.75rem', color: 'var(--text-3)' }}>{e.email || '—'}</td>
                          <td style={{ padding: '10px 14px', fontSize: '0.72rem', color: 'var(--text-3)' }}>{e.doj || '—'}</td>
                          <td style={{ padding: '10px 14px', fontSize: '0.75rem', color: C.teal, fontWeight: 700 }}>{e.skillCount || 0} skills</td>
                          <td style={{ padding: '10px 14px' }}>
                            <Btn sm variant="outline" onClick={() => openEmployee(e)}>Profile</Btn>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredEmployees.length === 0 && <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)' }}>No employees found</div>}
                </div>
              </Card>
            )}

            {/* Team Heads */}
            {workTab === 'heads' && (
              <Card>
                <SH title={`Team Heads (${teamHeads.length})`} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px,1fr))', gap: 14 }}>
                  {teamHeads.map(h => (
                    <div key={h.empid} style={{ background: 'var(--bg-3)', borderRadius: 12, padding: 16, border: `1px solid ${C.purple}22`, borderLeft: `3px solid ${C.purple}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                        <div style={{ width: 42, height: 42, borderRadius: '50%', background: `linear-gradient(135deg,${C.purple},${C.indigo})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900 }}>
                          {(h.empname || '').slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{h.empname}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>{h.designation}</div>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: '0.72rem' }}>
                        <div style={{ background: 'var(--bg-2)', borderRadius: 6, padding: '6px 8px' }}>
                          <div style={{ color: 'var(--text-3)' }}>Dept</div>
                          <div style={{ fontWeight: 600 }}>{h.department || '—'}</div>
                        </div>
                        <div style={{ background: 'var(--bg-2)', borderRadius: 6, padding: '6px 8px' }}>
                          <div style={{ color: 'var(--text-3)' }}>Score</div>
                          <div style={{ fontWeight: 600, color: C.green }}>{Number(h.rating || 8.5).toFixed(1)}/10</div>
                        </div>
                        <div style={{ background: 'var(--bg-2)', borderRadius: 6, padding: '6px 8px' }}>
                          <div style={{ color: 'var(--text-3)' }}>Login ID</div>
                          <div style={{ fontWeight: 600, fontFamily: 'monospace', color: C.blue, fontSize: '0.7rem' }}>{`emp_${String(h.empid).padStart(3, '0')}`}</div>
                        </div>
                        <div style={{ background: 'var(--bg-2)', borderRadius: 6, padding: '6px 8px' }}>
                          <div style={{ color: 'var(--text-3)' }}>Status</div>
                          <div style={{ fontWeight: 700, color: h.workload ? C.red : C.green, fontSize: '0.72rem' }}>{h.workload ? 'Busy' : 'Available'}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {teamHeads.length === 0 && <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)', gridColumn: '1/-1' }}>No team heads found</div>}
                </div>
              </Card>
            )}

            {/* Benched */}
            {workTab === 'benched' && (
              <Card>
                <SH title={`Available Talent Pool (${benched.length})`} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px,1fr))', gap: 14 }}>
                  {benched.map(e => (
                    <div key={e.empid} style={{ background: 'var(--bg-3)', borderRadius: 12, padding: 16, border: `1px solid ${C.green}22`, borderLeft: `3px solid ${C.green}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                        <div style={{ width: 38, height: 38, borderRadius: '50%', background: `linear-gradient(135deg,${C.green}88,${C.teal}88)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900, fontSize: '0.8rem' }}>
                          {(e.empname || '').slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{e.empname}</div>
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-3)' }}>{e.designation}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 10, fontSize: '0.71rem', color: 'var(--text-3)' }}>
                        <span>{e.department || '—'}</span>
                        <span>{e.skillCount || 0} skills</span>
                        <span>{e.certCount || 0} certs</span>
                      </div>
                    </div>
                  ))}
                  {benched.length === 0 && <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)', gridColumn: '1/-1' }}>All employees are allocated to projects</div>}
                </div>
              </Card>
            )}

            {/* Active Teams with credentials */}
            {workTab === 'teams' && (
              <Card>
                <SH title={`Active Teams (${teams.length})`} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px,1fr))', gap: 16 }}>
                  {teams.map(t => (
                    <div key={t.teamid} style={{ background: 'var(--bg-3)', borderRadius: 14, padding: 18, border: `1px solid ${C.blue}22`, borderLeft: `3px solid ${C.blue}` }}>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem', marginBottom: 12, color: 'var(--text-1)' }}>{t.teamname}</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
                        <div style={{ background: 'var(--bg-2)', borderRadius: 8, padding: '10px 12px' }}>
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>Project</div>
                          <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{t.projectName || '—'}</div>
                        </div>
                        <div style={{ background: 'var(--bg-2)', borderRadius: 8, padding: '10px 12px' }}>
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>Members</div>
                          <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{t.memberCount || 0} members</div>
                        </div>
                      </div>
                      {/* Team Login Credentials */}
                      <div style={{ background: 'rgba(56,189,248,.08)', borderRadius: 10, padding: 12, border: `1px solid ${C.blue}22`, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: C.blue, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Team Login Credentials</span>
                          <button
                            onClick={() => handleImpersonate(t.team_username)}
                            style={{ background: C.blue, color: '#051d2d', border: 'none', borderRadius: 4, padding: '2px 6px', fontSize: '0.65rem', fontWeight: 800, cursor: 'pointer' }}
                          >
                            Login
                          </button>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.78rem' }}>
                          <div>
                            <span style={{ color: 'var(--text-3)' }}>User ID: </span>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: C.green }}>{t.team_username || '—'}</span>
                          </div>
                          <div>
                            <span style={{ color: 'var(--text-3)' }}>Password: </span>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: C.yellow }}>{t.plain_password || '****'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {teams.length === 0 && <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)', gridColumn: '1/-1' }}>No teams formed yet</div>}
                </div>
              </Card>
            )}

            {/* Requests */}
            {workTab === 'requests' && (
              <Card>
                <SH title={`Employee Requests (${requests.filter(r => r.status === 'pending').length} pending)`} />
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.83rem' }}>
                    <thead>
                      <tr>{['Employee', 'Type', 'Details', 'Date', 'Status', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '8px 14px', textAlign: 'left', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', borderBottom: '1px solid var(--border)' }}>{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody>
                      {requests.map(r => {
                        let payload = {};
                        try { payload = JSON.parse(r.data || '{}'); } catch { }
                        return (
                          <tr key={r.reqid} onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-hover)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                            <td style={{ padding: '10px 14px', fontWeight: 700 }}>{r.empname}</td>
                            <td style={{ padding: '10px 14px', color: C.blue, fontWeight: 600, textTransform: 'capitalize' }}>{r.type}</td>
                            <td style={{ padding: '10px 14px', color: 'var(--text-3)', fontSize: '0.75rem' }}>{payload.name || payload.role || '—'}</td>
                            <td style={{ padding: '10px 14px', fontSize: '0.72rem', color: 'var(--text-3)' }}>{r.submittedAt?.split(' ')[0]}</td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ color: r.status === 'pending' ? C.yellow : r.status === 'approved' ? C.green : C.red, fontWeight: 700, fontSize: '0.75rem' }}>{r.status}</span>
                            </td>
                            <td style={{ padding: '10px 14px' }}>
                              {r.status === 'pending' && (
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <Btn sm variant="success" onClick={() => handleApproveReq(r.reqid)}>Approve</Btn>
                                  <Btn sm variant="danger" onClick={() => handleRejectReq(r.reqid)}>Reject</Btn>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {requests.length === 0 && <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)' }}>No requests</div>}
                </div>
              </Card>
            )}

            {workTab === 'resumes' && <WorkforceManagement activeTab="hr-workforce-resumes" />}
            {workTab === 'training' && <WorkforceManagement activeTab="hr-workforce-training" />}
            {workTab === 'certs' && <WorkforceManagement activeTab="hr-workforce-certs" />}
          </>
        )}

        {/* ════ TAB: TRACKING ════════════════════════════════ */}
        {tab === 'tracking' && (
          <>
            <SH title="Live Project Tracking Dashboard" action={<Btn sm variant="outline" onClick={load}>Refresh</Btn>} />
            {projects.filter(p => ['active', 'awaiting_team'].includes(p.status)).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-3)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>No active projects to track</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {projects.filter(p => ['active', 'awaiting_team'].includes(p.status)).map(p => {
                  const sc = statusColor[p.status];
                  const projTeam = teams.find(t => t.teamid === p.teamid);
                  return (
                    <Card key={p.projectid} style={{ borderLeft: `4px solid ${sc}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
                        <div>
                          <div style={{ fontWeight: 900, fontSize: '1rem', marginBottom: 4 }}>{p.name}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}>
                            Client: <strong>{p.client}</strong> {p.topic && `· Topic: ${p.topic}`}
                          </div>
                          {(p.client_phone || p.client_email || p.client_address) && (
                            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 6, fontSize: '0.75rem', color: 'var(--text-2)' }}>
                              {p.client_phone && <span>📞 {p.client_phone}</span>}
                              {p.client_email && <span>✉️ {p.client_email}</span>}
                              {p.client_address && <span>📍 {p.client_address}</span>}
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <Badge status={p.status} />
                          <Btn sm variant="outline" onClick={() => openProject(p)}>Open Wizard</Btn>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px,1fr))', gap: 12, marginBottom: 16 }}>
                        {/* Team Head Credentials */}
                        <div style={{ background: 'rgba(108,99,255,.07)', borderRadius: 10, padding: 14, border: `1px solid ${C.indigo}22`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                          <div>
                            <div style={{ fontSize: '0.68rem', fontWeight: 800, color: C.indigo, textTransform: 'uppercase', marginBottom: 8 }}>Team Head</div>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>{p.teamHeadName || 'Not Assigned'}</div>
                            {p.teamHeadUserId && <div style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: C.green, fontWeight: 700 }}>Login: {p.teamHeadUserId}</div>}
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', marginTop: 4 }}>Portal: Staff → Team Head</div>
                          </div>
                          {p.teamHeadUserId && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleImpersonate(p.teamHeadUserId); }}
                              style={{ marginTop: 8, width: '100%', background: C.indigo, color: '#fff', border: 'none', borderRadius: 6, padding: '5px 8px', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', transition: 'opacity 0.2s' }}
                              onMouseEnter={e => e.currentTarget.style.opacity = 0.9}
                              onMouseLeave={e => e.currentTarget.style.opacity = 1}
                            >
                              Login as Head
                            </button>
                          )}
                        </div>

                        {/* Team Credentials */}
                        {projTeam && (
                          <div style={{ background: 'rgba(56,189,248,.07)', borderRadius: 10, padding: 14, border: `1px solid ${C.blue}22`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                            <div>
                              <div style={{ fontSize: '0.68rem', fontWeight: 800, color: C.blue, textTransform: 'uppercase', marginBottom: 8 }}>Team Login</div>
                              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>{projTeam.teamname}</div>
                              <div style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: C.yellow, fontWeight: 700 }}>ID: {projTeam.team_username}</div>
                              <div style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: C.teal, fontWeight: 700 }}>Pass: {projTeam.plain_password || '****'}</div>
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleImpersonate(projTeam.team_username); }}
                              style={{ marginTop: 8, width: '100%', background: C.blue, color: '#051d2d', border: 'none', borderRadius: 6, padding: '5px 8px', fontSize: '0.7rem', fontWeight: 800, cursor: 'pointer', transition: 'opacity 0.2s' }}
                              onMouseEnter={e => e.currentTarget.style.opacity = 0.9}
                              onMouseLeave={e => e.currentTarget.style.opacity = 1}
                            >
                              Login as Member
                            </button>
                          </div>
                        )}

                        {/* Timeline */}
                        <div style={{ background: 'rgba(74,222,128,.07)', borderRadius: 10, padding: 14, border: `1px solid ${C.green}22` }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: C.green, textTransform: 'uppercase', marginBottom: 8 }}>Timeline</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-2)' }}>Start: {p.startdate || '—'}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-2)' }}>Due: {p.enddate || '—'}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-2)' }}>Max Team: {p.max_employees} emp</div>
                        </div>
                      </div>

                      {/* Team Members */}
                      {projTeam && teams.find(t => t.teamid === p.teamid)?.memberCount > 0 && (
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-2)', marginBottom: 8 }}>Team Members</div>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {/* Member avatars placeholder */}
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', fontStyle: 'italic' }}>
                              {teams.find(t => t.teamid === p.teamid)?.memberCount} member(s) — open project to see details
                            </div>
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ════ TAB: ANALYTICS ═══════════════════════════════ */}
        {tab === 'analytics' && analyticsData && (
          <>
            <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
              {['workforce', 'projects', 'performance'].map(k => (
                <button key={k} onClick={() => setBiTab(k)} style={{
                  padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 700, textTransform: 'capitalize',
                  background: biTab === k ? C.indigo : 'var(--bg-3)', color: biTab === k ? '#fff' : 'var(--text-2)',
                }}>{k} Analytics</button>
              ))}
            </div>
            {biTab === 'workforce' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                <Card>
                  <SH title="Employee Availability" />
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart><Pie data={analyticsData.availability || []} cx="50%" cy="50%" innerRadius={60} outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                      {(analyticsData.availability || []).map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                    </Pie><Tooltip /></PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card>
                  <SH title="Department Distribution" />
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={analyticsData.deptDist || []}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-3)' }} /><YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} /><Tooltip /><Bar dataKey="value" fill={C.indigo} radius={[4, 4, 0, 0]} /></BarChart>
                  </ResponsiveContainer>
                </Card>
              </div>
            )}
            {biTab === 'projects' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                <Card>
                  <SH title="Project Status Distribution" />
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart><Pie data={analyticsData.projectStatus || []} cx="50%" cy="50%" innerRadius={60} outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                      {(analyticsData.projectStatus || []).map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                    </Pie><Tooltip /></PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card>
                  <SH title="Monthly Project Completions" />
                  <ResponsiveContainer width="100%" height={240}>
                    <AreaChart data={analyticsData.monthlyCompletion || []}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--text-3)' }} /><YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} /><Tooltip /><Area type="monotone" dataKey="count" stroke={C.indigo} fill={`${C.indigo}22`} strokeWidth={2} /></AreaChart>
                  </ResponsiveContainer>
                </Card>
              </div>
            )}
            {biTab === 'performance' && (
              <Card>
                <SH title="Employee Performance Scores" />
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={(analyticsData.skillDist || []).slice(0, 8)}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-3)' }} /><YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} /><Tooltip /><Bar dataKey="value" fill={C.green} radius={[4, 4, 0, 0]} /></BarChart>
                </ResponsiveContainer>
              </Card>
            )}
          </>
        )}

        {/* ════ TAB: SETTINGS ════════════════════════════════ */}
        {tab === 'settings' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <Card style={{ gridColumn: '1/-1' }}>
              <SH title="Pending Approval Requests" />
              {requests.filter(r => r.status === 'pending').length === 0 ? (
                <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)' }}>No pending requests</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {requests.filter(r => r.status === 'pending').map(r => {
                    let payload = {}; try { payload = JSON.parse(r.data || '{}'); } catch { }
                    return (
                      <div key={r.reqid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: 'var(--bg-3)', borderRadius: 10, border: `1px solid var(--border)` }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{r.empname} — <span style={{ color: C.blue, textTransform: 'capitalize' }}>{r.type}</span></div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 2 }}>{payload.name || payload.role || '—'} · {r.submittedAt?.split(' ')[0]}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Btn sm variant="success" onClick={() => handleApproveReq(r.reqid)}>Approve</Btn>
                          <Btn sm variant="danger" onClick={() => handleRejectReq(r.reqid)}>Reject</Btn>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card>
              <SH title="Send Broadcast Announcement" />
              <form onSubmit={handleBroadcast} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Input label="Title" placeholder="e.g. New Policy Update" value={bcastTitle} onChange={e => setBcastTitle(e.target.value)} required />
                <TextArea label="Message" rows={4} placeholder="Write your announcement..." value={bcastMsg} onChange={e => setBcastMsg(e.target.value)} required />
                <Btn type="submit" variant="primary">Send to All Employees</Btn>
              </form>
            </Card>

            <Card>
              <SH title="HR Manager Profile" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 60, height: 60, borderRadius: '50%', background: `linear-gradient(135deg,${C.indigo},${C.blue})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.4rem', fontWeight: 900 }}>
                    {session.fullname.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{session.fullname}</div>
                    <div style={{ color: 'var(--text-3)', fontSize: '0.8rem', marginTop: 2 }}>HR Manager</div>
                    <div style={{ color: C.blue, fontSize: '0.78rem', fontFamily: 'monospace' }}>{session.userid}</div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {[
                    { label: 'Total Projects', value: projects.length },
                    { label: 'Active Teams', value: teams.length },
                    { label: 'Employees Managed', value: employees.length },
                    { label: 'Pending Reviews', value: pendingCount },
                  ].map(f => (
                    <div key={f.label} style={{ background: 'var(--bg-3)', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase' }}>{f.label}</div>
                      <div style={{ fontWeight: 800, fontSize: '1.2rem', color: C.indigo, marginTop: 3 }}>{f.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ════ TAB: RETENTION AI & FLIGHT-RISK DIAGNOSTICS ════ */}
        {tab === 'retention' && (
          <div className="tab-pane" style={{ animation: 'hrFadeIn 0.3s ease', display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Intro and Sliders */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>

              {/* Strategic Control Center */}
              <Card>
                <SH title="🛡️ Tactical Flight-Risk Control Center" />
                <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', lineHeight: 1.5, marginBottom: '20px' }}>
                  Adjust corporate wellness weights, resource allocations, and retention bonus structures in real-time. The AI diagnostics engine will dynamically recalculate developer flight-risk scores across the department.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Retention Budget slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 800 }}>
                      <span style={{ color: 'var(--text-2)' }}>RETENTION BONUS FUND (PER EMP)</span>
                      <span style={{ color: C.indigo }}>₹{retentionBudget.toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="10000"
                      max="100000"
                      step="5000"
                      value={retentionBudget}
                      onChange={(e) => setRetentionBudget(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: C.indigo, cursor: 'pointer' }}
                    />
                  </div>

                  {/* Training Budget slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 800 }}>
                      <span style={{ color: 'var(--text-2)' }}>UP-SKILLING & TRAINING BUDGET</span>
                      <span style={{ color: C.blue }}>₹{trainingBudget.toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="5000"
                      max="50000"
                      step="2500"
                      value={trainingBudget}
                      onChange={(e) => setTrainingBudget(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: C.blue, cursor: 'pointer' }}
                    />
                  </div>

                  {/* Wellness Program slider */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 800 }}>
                      <span style={{ color: 'var(--text-2)' }}>WELLNESS & WORK-LIFE RATING</span>
                      <span style={{ color: C.green }}>{wellnessWeight}/100</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      step="5"
                      value={wellnessWeight}
                      onChange={(e) => setWellnessWeight(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: C.green, cursor: 'pointer' }}
                    />
                  </div>
                </div>
              </Card>

              {/* Aggregated AI Insights */}
              <Card>
                <SH title="📊 Succession Integrity Scoreboard" />
                {(() => {
                  let totalRisk = 0;
                  let highRiskCount = 0;
                  employees.forEach(emp => {
                    const base = ((emp.empid * 13) % 45) + 30;
                    const rB = (retentionBudget - 50000) / 2500;
                    const tB = (trainingBudget - 20000) / 1000;
                    const wP = (wellnessWeight - 50) / 5;
                    const finalRisk = Math.max(5, Math.min(95, Math.round(base - rB - tB - wP)));
                    totalRisk += finalRisk;
                    if (finalRisk > 65) highRiskCount++;
                  });

                  const avgRisk = employees.length > 0 ? Math.round(totalRisk / employees.length) : 0;
                  const wellnessIndex = Math.min(100, Math.round(wellnessWeight * 1.1));

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div style={{ background: 'var(--bg-3)', padding: 14, borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-3)', fontWeight: 800, textTransform: 'uppercase' }}>AVERAGE FLIGHT RISK</div>
                          <strong style={{ fontSize: '1.8rem', color: avgRisk > 60 ? C.red : (avgRisk > 40 ? C.yellow : C.green), display: 'block', marginTop: 4 }}>
                            {avgRisk}%
                          </strong>
                        </div>
                        <div style={{ background: 'var(--bg-3)', padding: 14, borderRadius: 10, border: '1px solid var(--border)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.66rem', color: 'var(--text-3)', fontWeight: 800, textTransform: 'uppercase' }}>CRITICAL ALERTS</div>
                          <strong style={{ fontSize: '1.8rem', color: highRiskCount > 0 ? C.red : C.green, display: 'block', marginTop: 4 }}>
                            {highRiskCount} Emps
                          </strong>
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-3)', padding: '14px', borderRadius: '10px', border: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-2)', lineHeight: 1.4 }}>
                        <strong style={{ color: C.indigo, display: 'block', marginBottom: 4 }}>✓ AI SUCCESSION ADVISORY</strong>
                        {highRiskCount > 0
                          ? `There are currently ${highRiskCount} developers flagged with high departure indicators. Adjust standard bonus parameters or increase up-skilling budgets to stabilize retention.`
                          : 'Talent departure risk is mitigated. Current organizational buffers and budget settings are sufficient.'
                        }
                      </div>
                    </div>
                  );
                })()}
              </Card>

            </div>

            {/* Employee Flight Risk Grid */}
            <Card>
              <SH title="👥 Workforce Departure Risk Diagnostics" />
              <div style={{ overflowX: 'auto' }}>
                <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)', paddingBottom: '10px' }}>
                      <th style={{ padding: '10px' }}>Employee</th>
                      <th style={{ padding: '10px' }}>Designation</th>
                      <th style={{ padding: '10px' }}>Current Department</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>Computed Flight Risk</th>
                      <th style={{ padding: '10px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map(emp => {
                      const base = ((emp.empid * 13) % 45) + 30;
                      const rB = (retentionBudget - 50000) / 2500;
                      const tB = (trainingBudget - 20000) / 1000;
                      const wP = (wellnessWeight - 50) / 5;
                      const finalRisk = Math.max(5, Math.min(95, Math.round(base - rB - tB - wP)));

                      let statusBadge = 'badge-green';
                      let statusText = 'Low Risk';
                      if (finalRisk > 65) {
                        statusBadge = 'badge-red';
                        statusText = 'High Risk';
                      } else if (finalRisk > 40) {
                        statusBadge = 'badge-yellow';
                        statusText = 'Moderate';
                      }

                      return (
                        <tr key={emp.empid} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '12px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div className="avatar av-emp" style={{ width: '28px', height: '28px', background: C.indigo, color: '#fff', fontSize: '0.74rem', fontWeight: 800 }}>
                              {emp.empname.substring(0, 2).toUpperCase()}
                            </div>
                            <strong style={{ color: 'var(--text-1)' }}>{emp.empname}</strong>
                          </td>
                          <td style={{ padding: '12px 10px', color: 'var(--text-2)' }}>{emp.designation}</td>
                          <td style={{ padding: '12px 10px', color: 'var(--text-2)' }}>{emp.department}</td>
                          <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                              <span className={`badge ${statusBadge}`} style={{ fontSize: '0.72rem', padding: '3px 8px', fontWeight: 800 }}>
                                {statusText}
                              </span>
                              <span style={{ fontWeight: 'bold', color: 'var(--text-1)' }}>{finalRisk}%</span>
                            </div>
                          </td>
                          <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                            <Btn variant="outline" sm onClick={() => setSelectedRetentionEmpId(emp.empid)}>
                              ⚡ AI Playbook
                            </Btn>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Playbook Drawer / Panel */}
            {selectedRetentionEmpId && (() => {
              const emp = employees.find(e => e.empid === selectedRetentionEmpId);
              if (!emp) return null;

              const base = ((emp.empid * 13) % 45) + 30;
              const rB = (retentionBudget - 50000) / 2500;
              const tB = (trainingBudget - 20000) / 1000;
              const wP = (wellnessWeight - 50) / 5;
              const finalRisk = Math.max(5, Math.min(95, Math.round(base - rB - tB - wP)));

              return (
                <Card style={{ borderLeft: `4px solid ${finalRisk > 65 ? C.red : (finalRisk > 40 ? C.yellow : C.green)}`, animation: 'hrFadeIn 0.25s ease' }}>
                  <SH
                    title={`🛠️ AI Retention Playbook: ${emp.empname}`}
                    action={<Btn sm variant="ghost" onClick={() => setSelectedRetentionEmpId(null)}>Close</Btn>}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', fontSize: '0.84rem', marginTop: 10 }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', fontWeight: 800, textTransform: 'uppercase' }}>Talent Assessment Indicators</div>
                      <div style={{ marginTop: '8px', lineHeight: 1.5, color: 'var(--text-2)' }}>
                        - Current designation: <strong>{emp.designation}</strong><br />
                        - Target retention bonus multiplier: <strong>1.25x</strong><br />
                        - Performance average index: <strong>{(8.5 - (emp.empid % 3) * 0.5).toFixed(1)}/10</strong><br />
                        - Departure Risk Category: <span style={{ color: finalRisk > 65 ? C.red : (finalRisk > 40 ? C.yellow : C.green), fontWeight: 'bold' }}>{finalRisk > 65 ? 'High departure threat' : (finalRisk > 40 ? 'Moderate departure indicators' : 'Safe/Retained')}</span>
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', fontWeight: 800, textTransform: 'uppercase' }}>Recommended Actions</div>
                      <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <Btn sm variant="success" onClick={() => {
                          showToast(`Retention bonus of ₹${(retentionBudget * 1.5).toLocaleString()} processed for ${emp.empname}.`, 'success');
                          setSelectedRetentionEmpId(null);
                        }}>
                          💰 Process Promotion & Salary Increment
                        </Btn>
                        <Btn sm variant="teal" onClick={() => {
                          showToast(`One-on-one career mapping meeting scheduled with ${emp.empname}.`, 'success');
                          setSelectedRetentionEmpId(null);
                        }}>
                          🗓️ Schedule 1-on-1 Feedback Session
                        </Btn>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })()}

            {/* Enterprise Workforce Bench Strength Card */}
            <Card style={{ marginTop: 20 }}>
              <SH title="📊 Enterprise Competency Bench Strength & Deficits" />
              <p style={{ fontSize: '0.8rem', color: 'var(--text-2)', lineHeight: 1.4, margin: '8px 0 16px' }}>
                Allocated vs. available technical resources categorized by primary engineering stacks. Deficits trigger direct pipeline alerts.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {[
                    { stack: 'React Frontend Arch', allocated: 4, benched: 2 + recruitedReact, total: 6 + recruitedReact },
                    { stack: 'Node.js Backend Dev', allocated: 5, benched: 1, total: 6 },
                    { stack: 'Python Algorithms', allocated: 6, benched: recruitedPython, total: 6 + recruitedPython },
                    { stack: 'AWS Cloud Infrastructure', allocated: 3, benched: 3, total: 6 }
                  ].map((s, idx) => {
                    const benchPercent = Math.round((s.benched / Math.max(1, s.total)) * 100);
                    return (
                      <div key={idx} style={{ background: 'var(--bg-3)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                          <strong>{s.stack}</strong>
                          {s.benched === 0 && (
                            <span style={{ fontSize: '0.64rem', background: 'rgba(239,68,68,0.12)', color: '#f87171', padding: '2px 8px', borderRadius: 99, fontWeight: 700 }}>Critical Shortage</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 4 }}>
                          <span>Bench Pool: {s.benched} benched / {s.allocated} active</span>
                          <strong>{benchPercent}% available</strong>
                        </div>
                        <div style={{ background: 'var(--bg-1)', height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 6 }}>
                          <div style={{ width: `${benchPercent}%`, background: s.benched === 0 ? '#f87171' : C.indigo, height: '100%' }}></div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h4 style={{ margin: 0, fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-1)' }}>⚡ Talent Sourcing & Hiring Pipeline Simulator</h4>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-2)', lineHeight: 1.4, margin: 0 }}>
                    In case of bench deficits (e.g. benched experts = 0), trigger mock recruitment campaigns to immediately add fresh candidate profiles to the benched resources pool.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                    <Btn sm variant="outline" onClick={() => {
                      setRecruitedReact(prev => prev + 2);
                      showToast('Recruitment Campaign deployed: +2 Frontend candidates added to bench.', 'success');
                    }}>
                      ⚡ Recruit React Frontend Candidates (+2)
                    </Btn>
                    <Btn sm variant="outline" onClick={() => {
                      setRecruitedPython(prev => prev + 2);
                      showToast('Recruitment Campaign deployed: +2 Python candidates added to bench.', 'success');
                    }}>
                      ⚡ Recruit Python ML Candidates (+2)
                    </Btn>
                    {(recruitedReact > 0 || recruitedPython > 0) && (
                      <Btn sm variant="ghost" style={{ color: C.red }} onClick={() => {
                        setRecruitedReact(0);
                        setRecruitedPython(0);
                        showToast('Simulated pipelines reset.', 'info');
                      }}>
                        Reset Campaign Pools
                      </Btn>
                    )}
                  </div>
                </div>
              </div>
            </Card>

          </div>
        )}

        {tab === 'timeline' && (
          <div className="tab-pane" style={{ animation: 'hrFadeIn 0.3s ease', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Intro */}
            <Card>
              <SH title="📅 Interactive Operations Timeline & Resource Gantt" />
              <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', lineHeight: 1.5, margin: 0 }}>
                This Gantt view visualizes active project pipelines mapped over 2026 operational windows.
                Use the simulator below to forecast risks associated with deadline shifts and project lifecycle extensions.
              </p>
            </Card>

            {/* Gantt Grid */}
            <Card style={{ padding: 24, overflowX: 'auto' }}>
              <div style={{ minWidth: 800 }}>
                {/* Grid Header */}
                <div style={{ display: 'grid', gridTemplateColumns: '180px repeat(12, 1fr)', gap: 8, paddingBottom: 10, borderBottom: '1px solid var(--border)', fontWeight: 800, fontSize: '0.74rem', textTransform: 'uppercase', color: 'var(--text-3)' }}>
                  <div style={{ paddingLeft: 4 }}>Project / Timeline</div>
                  {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(m => (
                    <div key={m} style={{ textAlign: 'center' }}>{m}</div>
                  ))}
                </div>

                {/* Timeline Grid Body */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
                  {projects.filter(p => ['active', 'planning', 'awaiting_team'].includes(p.status)).map(p => {
                    const startMonth = p.startdate ? new Date(p.startdate).getMonth() : 0;
                    const endMonth = p.enddate ? new Date(p.enddate).getMonth() : 11;
                    const duration = Math.max(1, endMonth - startMonth + 1);

                    // Match team info
                    const projTeam = teams.find(t => t.teamid === p.teamid);
                    const memberCount = projTeam ? projTeam.memberCount || 0 : 0;
                    const sc = statusColor[p.status] || C.blue;

                    return (
                      <div key={p.projectid} style={{ display: 'grid', gridTemplateColumns: '180px repeat(12, 1fr)', gap: 8, alignItems: 'center' }}>
                        {/* Title col */}
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingLeft: 4 }}>
                          <span style={{ color: sc, marginRight: 6 }}>●</span>
                          {p.name}
                        </div>

                        {/* Timeline bar */}
                        <div style={{
                          gridColumnStart: startMonth + 2,
                          gridColumnEnd: startMonth + 2 + duration,
                          background: `linear-gradient(90deg, ${sc}dd, ${sc}88)`,
                          color: '#fff',
                          borderRadius: 8,
                          padding: '6px 12px',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          textAlign: 'center',
                          boxShadow: `0 4px 12px ${sc}22`,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          position: 'relative'
                        }} title={`${p.name} (Client: ${p.client})`}>
                          {p.client} ({memberCount} allocated)
                        </div>
                      </div>
                    );
                  })}
                  {projects.filter(p => ['active', 'planning', 'awaiting_team'].includes(p.status)).length === 0 && (
                    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: '0.8rem' }}>No active projects scheduled in 2026 timeline.</div>
                  )}
                </div>
              </div>
            </Card>

            {/* Timeline Shift Simulator */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <Card>
                <SH title="🔄 AI Timeline Shift Simulator" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-3)' }}>Select Target Project</label>
                    <select className="form-input" style={{ width: '100%', padding: 8, background: 'var(--bg-3)', color: 'var(--text-1)', border: '1px solid var(--border)', borderRadius: 8 }} onChange={(e) => {
                      const pid = e.target.value;
                      setSimProjId(pid);
                      const proj = projects.find(p => p.projectid == pid);
                      setSimProj(proj || null);
                      setSimShiftMonths(0);
                    }}>
                      <option value="">— Choose Project —</option>
                      {projects.filter(p => ['active', 'planning', 'awaiting_team'].includes(p.status)).map(p => (
                        <option key={p.projectid} value={p.projectid}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  {simProj && (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700 }}>
                          <span>Delay / Extension Duration</span>
                          <strong style={{ color: C.yellow }}>{simShiftMonths} Month(s)</strong>
                        </div>
                        <input type="range" min="-3" max="6" value={simShiftMonths} onChange={e => setSimShiftMonths(Number(e.target.value))} style={{ cursor: 'pointer' }} />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: '0.78rem' }}>
                        <div style={{ background: 'var(--bg-3)', padding: 8, borderRadius: 8 }}>
                          <span style={{ color: 'var(--text-3)', fontSize: '0.66rem' }}>Original Due Month</span>
                          <div style={{ fontWeight: 700, marginTop: 2 }}>{simProj.enddate ? new Date(simProj.enddate).toLocaleString('en-US', { month: 'short', year: 'numeric' }) : '—'}</div>
                        </div>
                        <div style={{ background: 'var(--bg-3)', padding: 8, borderRadius: 8 }}>
                          <span style={{ color: 'var(--text-3)', fontSize: '0.66rem' }}>Simulated Due Month</span>
                          <div style={{ fontWeight: 700, color: C.blue, marginTop: 2 }}>
                            {(() => {
                              if (!simProj.enddate) return '—';
                              const d = new Date(simProj.enddate);
                              d.setMonth(d.getMonth() + simShiftMonths);
                              return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
                            })()}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </Card>

              <Card>
                <SH title="📊 Simulated Risk & Resource Assessment" />
                {simProj ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Dynamic Risk Gauge */}
                    {(() => {
                      let risk = 'Low Risk';
                      let color = C.green;
                      let desc = 'The extended schedule provides ample buffer. Task load per developer is optimal.';

                      if (simShiftMonths < 0) {
                        risk = 'High Risk (Timeline Compression)';
                        color = C.red;
                        desc = 'Compressing the schedule will create immediate task blockages. Developer burnout index increases by 45%. Recommending 2 additional benched engineers.';
                      } else if (simShiftMonths > 3) {
                        risk = 'Medium Risk (Resource Lock-in)';
                        color = C.yellow;
                        desc = 'Extending this project beyond 3 months locks assigned developers in the pipeline, reducing benched talent availability for new client proposals.';
                      }

                      return (
                        <div style={{ background: 'var(--bg-3)', padding: 14, borderRadius: 12, borderLeft: `4px solid ${color}`, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ color, fontSize: '0.86rem' }}>{risk}</strong>
                            <span style={{ fontSize: '0.72rem', background: `${color}15`, color, padding: '2px 8px', borderRadius: 99, fontWeight: 800 }}>AI Assessment</span>
                          </div>
                          <p style={{ fontSize: '0.76rem', color: 'var(--text-2)', margin: '4px 0 0', lineHeight: 1.4 }}>{desc}</p>
                        </div>
                      );
                    })()}

                    {/* Recommendation details */}
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', marginBottom: 6 }}>Suggested Actions:</div>
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--text-2)' }}>
                        <li>{simShiftMonths < 0 ? '⚠️ High Risk: Add 2 benched React/Node developers immediately to absorb the timeline compression.' : '✅ Optimal Load: No immediate staff reallocation needed.'}</li>
                        <li>Maintain core Team Head credentials locks to avoid leadership disruption.</li>
                        <li>Update Operations calendar parameters to broadcast timeline changes.</li>
                      </ul>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '120px', color: 'var(--text-3)', fontSize: '0.8rem' }}>
                    Select a project on the left to run timeline simulations.
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'calendar' && (
          <div className="tab-pane">
            <CalendarPanel />
          </div>
        )}

        {tab === 'notifications' && (
          <div className="tab-pane">
            <div className="card glass-card">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>📋 System Notifications ({notifications.length})</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {unreadNotifs > 0 && (
                    <button
                      className="btn btn-sm btn-outline"
                      onClick={async () => {
                        showLoader('Marking all notifications as read...');
                        await DB.post('mark_notifications_read', { userid: session.userid });
                        hideLoader();
                        showToast('All notifications marked as read.', 'success');
                        load();
                      }}
                    >
                      Mark All Read
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      className="btn btn-sm btn-outline"
                      style={{ color: C.red, borderColor: C.red }}
                      onClick={async () => {
                        confirmAction('Are you sure you want to clear all notifications?', async () => {
                          showLoader('Clearing notifications...');
                          await DB.post('clear_notifications', { userid: session.userid });
                          hideLoader();
                          showToast('All notifications cleared.', 'success');
                          load();
                        });
                      }}
                    >
                      Clear All
                    </button>
                  )}
                </div>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '600px', overflowY: 'auto' }}>
                {notifications.length === 0 && <div style={{ color: 'var(--text-3)', padding: 20, textAlign: 'center' }}>No notifications found.</div>}
                {notifications.map(n => {
                  let isProposal = n.type === 'project_proposal';
                  let proposalData = null;
                  if (isProposal) {
                    try { proposalData = JSON.parse(n.content); } catch (e) { isProposal = false; }
                  }
                  const pForm = proposalForms[n.notifid] || { enddate: '', maxEmp: 10 };
                  const pAnalysis = proposalAnalysisResults[proposalData?.projectid];
                  const isActioning = proposalActioning[n.notifid];
                  const isAnalyzing = proposalAnalyzing[n.notifid];

                  return (
                    <div key={n.notifid} style={{
                      padding: 16,
                      background: n.is_read ? 'var(--bg-3)' : 'rgba(108, 99, 255, 0.08)',
                      borderRadius: 12,
                      borderLeft: `4px solid ${isProposal ? C.green : (n.is_read ? 'var(--border)' : C.indigo)}`,
                      fontSize: '0.85rem',
                      display: 'flex', flexDirection: 'column', gap: '10px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700 }}>
                        <span>{n.title}</span>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 500 }}>{n.timestamp}</span>
                          {!n.is_read && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                const res = await DB.post('mark_notification_read', { notifid: n.notifid });
                                if (res.success) {
                                  showToast('Notification marked as read.', 'success');
                                  load();
                                }
                              }}
                              title="Mark as read"
                              style={{
                                background: 'none', border: `1px solid ${C.indigo}`, color: C.indigo,
                                borderRadius: '6px', padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700,
                                cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap'
                              }}
                            >
                              ✓ Read
                            </button>
                          )}
                        </div>
                      </div>
                      <p style={{ color: 'var(--text-2)', margin: 0, lineHeight: 1.5 }}>
                        {isProposal ? proposalData?.msg : n.content}
                      </p>

                      {isProposal && proposalData && !n.is_read && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--bg-2)', borderRadius: 10, padding: '14px 16px', border: `1px solid ${C.green}33` }}>
                          <div style={{ fontWeight: 800, fontSize: '0.75rem', color: C.green, textTransform: 'uppercase', letterSpacing: '0.04em' }}>⚡ Quick Decision Panel</div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase' }}>Project Deadline *</label>
                              <input type="date" value={pForm.enddate}
                                onChange={e => setProposalForms(prev => ({ ...prev, [n.notifid]: { ...pForm, enddate: e.target.value } }))}
                                style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: '0.82rem', color: 'var(--text-1)', fontFamily: 'inherit' }} />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase' }}>Max Team Size</label>
                              <input type="number" min={2} max={30} value={pForm.maxEmp}
                                onChange={e => setProposalForms(prev => ({ ...prev, [n.notifid]: { ...pForm, maxEmp: parseInt(e.target.value) || 10 } }))}
                                style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: '0.82rem', color: 'var(--text-1)', fontFamily: 'inherit' }} />
                            </div>
                          </div>

                          {/* AI Analyze Section */}
                          {pAnalysis && (
                            <div style={{ background: 'var(--bg-3)', borderRadius: 10, padding: 12, border: `1px solid ${C.purple}33` }}>
                              <div style={{ fontWeight: 800, fontSize: '0.72rem', color: C.purple, marginBottom: 8 }}>🤖 AI TEAM HEAD CANDIDATES</div>
                              {pAnalysis.rankedHeads?.slice(0, 3).map((h, i) => (
                                <div key={h.empid} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: i < 2 ? '1px solid var(--border)' : 'none' }}>
                                  <div style={{ width: 24, height: 24, borderRadius: '50%', background: i === 0 ? C.green : 'var(--bg-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 800, color: i === 0 ? '#0a1a0a' : 'var(--text-2)', flexShrink: 0 }}>#{i + 1}</div>
                                  <div style={{ flex: 1 }}>
                                    <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{h.empname} <span style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>{h.designation}</span></div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-3)' }}>Tech Match: {h.techMatch} | Certs: {h.certsCount} | Score: {h.score}</div>
                                  </div>
                                  {i === 0 && <span style={{ fontSize: '0.65rem', background: `${C.green}22`, color: C.green, padding: '2px 8px', borderRadius: 20, fontWeight: 700 }}>AI Pick</span>}
                                </div>
                              ))}
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <Btn sm variant="teal" disabled={isAnalyzing}
                              onClick={async () => {
                                setProposalAnalyzing(prev => ({ ...prev, [n.notifid]: true }));
                                const r = await DB.post('analyze_project_for_teamhead', { projectid: proposalData.projectid });
                                setProposalAnalyzing(prev => ({ ...prev, [n.notifid]: false }));
                                if (r.success) {
                                  setProposalAnalysisResults(prev => ({ ...prev, [proposalData.projectid]: r }));
                                  showToast(`Analysis done! Top candidate: ${r.rankedHeads?.[0]?.empname}`, 'success');
                                } else showToast(r.msg || 'Analysis failed', 'error');
                              }}>
                              {isAnalyzing ? '⏳ Analyzing...' : '🔍 Analyze & Rank'}
                            </Btn>
                            <Btn sm variant="success" disabled={isActioning || !pForm.enddate}
                              onClick={async () => {
                                if (!pForm.enddate) return showToast('Please set a project deadline before accepting.', 'warning');
                                setProposalActioning(prev => ({ ...prev, [n.notifid]: true }));
                                const r = await DB.post('accept_client_project', {
                                  projectid: proposalData.projectid,
                                  notifid: n.notifid,
                                  enddate: pForm.enddate,
                                  max_employees: pForm.maxEmp || 10
                                });
                                setProposalActioning(prev => ({ ...prev, [n.notifid]: false }));
                                if (r.success) { showToast(r.msg, 'success'); load(); }
                                else showToast(r.msg, 'error');
                              }}>
                              {isActioning ? '⏳ Processing...' : '✅ Accept Project'}
                            </Btn>
                            <Btn sm variant="danger" disabled={isActioning}
                              onClick={async () => {
                                const reason = prompt('Reason for rejection (optional):') || 'Does not meet current criteria.';
                                setProposalActioning(prev => ({ ...prev, [n.notifid]: true }));
                                const r = await DB.post('reject_client_project', {
                                  projectid: proposalData.projectid,
                                  notifid: n.notifid,
                                  notes: reason
                                });
                                setProposalActioning(prev => ({ ...prev, [n.notifid]: false }));
                                if (r.success) { showToast('Project rejected.', 'success'); load(); }
                                else showToast(r.msg, 'error');
                              }}>
                              {isActioning ? '⏳...' : '❌ Reject'}
                            </Btn>
                            <Btn sm variant="outline"
                              onClick={async () => {
                                showLoader('Loading project details...');
                                const projsList = await DB.fetch('get_projects');
                                const targetProj = projsList?.find(p => p.projectid == proposalData.projectid);
                                hideLoader();
                                if (targetProj) openProject(targetProj);
                                else showToast('Project not found.', 'warning');
                              }}>
                              📂 Full Details
                            </Btn>
                          </div>
                        </div>
                      )}

                      {(isProposal && n.is_read) && (
                        <span style={{ fontSize: '0.72rem', color: C.green, fontWeight: 700 }}>✅ Decision already made for this proposal.</span>
                      )}
                    </div>
                  );
                })}
                {notifications.length === 0 && (
                  <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-3)' }}>No notifications found.</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ════════ PROJECT WIZARD MODAL ════════════════════ */}
      <Modal show={!!projModal} onClose={() => setProjModal(null)} title={projModal?.name || 'Project'} width={800} startMaximized={true}>
        {projModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Step Indicator */}
            <StepBar step={wizStep} steps={WSTEPS} />

            {/* Project Meta */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10 }}>
              {[
                { label: 'Client', value: projModal.client },
                { label: 'Status', value: projModal.status?.replace('_', ' ') },
                { label: 'Topic', value: projModal.topic || '—' },
                { label: 'Start', value: projModal.startdate || '—' },
                { label: 'Due', value: projModal.enddate || '—' },
                { label: 'Max Team', value: projModal.max_employees ? `${projModal.max_employees} emp` : '—' },
              ].map(f => <CredCard key={f.label} label={f.label} value={f.value} color={C.indigo} />)}
            </div>

            {/* Client Contacts */}
            <div style={{ background: 'var(--bg-3)', borderRadius: 12, padding: '14px 18px', border: `1px solid var(--border)`, fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: '0.75rem', color: C.blue, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Client Contact Details</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div>
                  <span style={{ color: 'var(--text-3)' }}>📞 Phone: </span>
                  <span style={{ fontWeight: 700 }}>{projModal.client_phone || '—'}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-3)' }}>✉️ Email: </span>
                  <a href={`mailto:${projModal.client_email}`} style={{ fontWeight: 700, color: C.indigo, textDecoration: 'none' }}>{projModal.client_email || '—'}</a>
                  {projModal.client_email && (
                    <a
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${projModal.client_email}&su=CleanCode Club Project Status: ${projModal.name}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Compose draft in Gmail directly"
                      style={{
                        marginLeft: 8, display: 'inline-flex', alignItems: 'center', gap: 4,
                        fontSize: '0.68rem', background: 'rgba(234, 67, 53, 0.1)', color: '#ea4335',
                        border: '1px solid rgba(234, 67, 53, 0.25)', padding: '1px 6px', borderRadius: 4,
                        textDecoration: 'none', fontWeight: 800, verticalAlign: 'middle', transition: 'all 0.15s'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = '#ea4335'; e.currentTarget.style.color = '#fff'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(234, 67, 53, 0.1)'; e.currentTarget.style.color = '#ea4335'; }}
                    >
                      ✉️ Gmail Direct
                    </a>
                  )}
                </div>
                <div>
                  <span style={{ color: 'var(--text-3)' }}>📍 Address: </span>
                  <span style={{ fontWeight: 600 }}>{projModal.client_address || '—'}</span>
                </div>
              </div>
            </div>

            {projModal.description && (
              <div style={{ background: 'var(--bg-3)', borderRadius: 10, padding: '14px 16px', fontSize: '0.83rem', lineHeight: 1.6, color: 'var(--text-2)' }}>
                {projModal.description}
              </div>
            )}

            {/* AI Requirement Analysis Output display (Step 2) */}
            {(() => {
              let analysis = null;
              try {
                if (projModal.analysis_result) {
                  analysis = JSON.parse(projModal.analysis_result);
                }
              } catch (e) { }

              if (analysis) {
                return (
                  <div style={{ background: 'var(--bg-3)', borderRadius: 12, padding: 16, border: `1px solid ${C.purple}22`, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.8rem', color: C.purple, textTransform: 'uppercase', letterSpacing: '0.04em' }}>🤖 AI Requirement Analysis Output</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                      <div style={{ background: 'var(--bg-2)', padding: 8, borderRadius: 8 }}>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>Complexity</div>
                        <div style={{ fontWeight: 700, color: C.yellow }}>{analysis.complexity}</div>
                      </div>
                      <div style={{ background: 'var(--bg-2)', padding: 8, borderRadius: 8 }}>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>Est. Duration</div>
                        <div style={{ fontWeight: 700, color: C.blue }}>{analysis.duration}</div>
                      </div>
                      <div style={{ background: 'var(--bg-2)', padding: 8, borderRadius: 8 }}>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>Rec. Team Size</div>
                        <div style={{ fontWeight: 700, color: C.green }}>{analysis.teamSize} members</div>
                      </div>
                      <div style={{ background: 'var(--bg-2)', padding: 8, borderRadius: 8 }}>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>AI Confidence</div>
                        <div style={{ fontWeight: 700, color: C.teal }}>{analysis.confidence}%</div>
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-2)', marginBottom: 6 }}>Technology Stack:</div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {analysis.techs?.map(t => (
                          <span key={t} style={{ background: 'var(--bg-2)', padding: '4px 10px', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600 }}>{t}</span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-2)', marginBottom: 6 }}>Skill Requirement Matrix:</div>
                      <div className="tbl-wrap">
                        <table className="dtable" style={{ width: '100%', fontSize: '0.78rem' }}>
                          <thead>
                            <tr>
                              <th style={{ textAlign: 'left', color: 'var(--text-2)' }}>Role</th>
                              <th style={{ textAlign: 'left', color: 'var(--text-2)' }}>Technology</th>
                              <th style={{ textAlign: 'center', color: 'var(--text-2)' }}>Count</th>
                              <th style={{ textAlign: 'center', color: 'var(--text-2)' }}>Min Exp</th>
                            </tr>
                          </thead>
                          <tbody>
                            {analysis.matrix?.map((row, idx) => (
                              <tr key={idx}>
                                <td style={{ fontWeight: 700 }}>{row.role}</td>
                                <td style={{ color: C.blue, fontWeight: 600 }}>{row.tech}</td>
                                <td style={{ textAlign: 'center', fontWeight: 700 }}>{row.count}</td>
                                <td style={{ textAlign: 'center' }}>{row.exp} yrs</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              }
              return null;
            })()}

            {/* ── STEP 0: PENDING — Accept/Reject/Request Changes ── */}
            {projModal.status === 'pending' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ padding: '14px 16px', background: `rgba(56,189,248,.08)`, borderRadius: 10, border: `1px solid ${C.blue}33`, fontSize: '0.83rem', color: 'var(--text-2)' }}>
                  <strong style={{ color: C.blue }}>Action Required:</strong> Review the project proposal and decide to Accept (starts AI analysis), Reject, or Request Changes with comments.
                </div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <Btn variant="success" onClick={handleAccept} style={{ flex: 1, padding: 12, minWidth: 160 }}>Accept Proposal</Btn>
                  <Btn variant="ghost" onClick={handleRequestChanges} style={{ flex: 1, padding: 12, minWidth: 160 }}>Request Changes</Btn>
                  <Btn variant="danger" onClick={handleReject} style={{ flex: 1, padding: 12, minWidth: 160 }}>Reject Proposal</Btn>
                </div>
              </div>
            )}

            {/* ── STEP 1: PLANNING — AI Analysis & Team Head ── */}
            {projModal.status === 'planning' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {clusteringActive ? (
                  <div style={{
                    background: 'var(--bg-3)',
                    borderRadius: 16,
                    padding: '24px 18px',
                    border: `1px solid ${C.purple}44`,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 16,
                    minHeight: 420,
                    justifyContent: 'center',
                    animation: 'hrFadeIn 0.3s ease'
                  }}>
                    <div style={{ fontWeight: 800, fontSize: '0.8rem', color: C.purple, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      🤖 AI Real-Time Clustering & Match Engine
                    </div>

                    {/* STUNNING ANIMATED NODE CONTAINER */}
                    <div style={{
                      position: 'relative',
                      width: '100%',
                      height: 220,
                      background: 'rgba(0,0,0,0.12)',
                      borderRadius: 14,
                      border: '1px solid var(--border)',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      {/* Concentric rings */}
                      <div style={{
                        position: 'absolute',
                        width: 100,
                        height: 100,
                        borderRadius: '50%',
                        border: `1.5px dashed ${C.purple}33`,
                        animation: 'hrSpin 16s linear infinite'
                      }} />
                      <div style={{
                        position: 'absolute',
                        width: 170,
                        height: 170,
                        borderRadius: '50%',
                        border: `1px dashed ${C.blue}22`,
                        animation: 'hrSpinReverse 24s linear infinite'
                      }} />

                      {/* Connecting visual beam lines */}
                      {clusteringStep >= 1 && [
                        { top: 50, left: '26%', angle: '40deg', width: 75 },
                        { top: 50, left: '54%', angle: '-40deg', width: 75 },
                        { top: 160, left: '26%', angle: '-40deg', width: 75 },
                        { top: 160, left: '54%', angle: '40deg', width: 75 }
                      ].map((beam, bIdx) => (
                        <div key={bIdx} style={{
                          position: 'absolute',
                          top: beam.top,
                          left: beam.left,
                          width: beam.width,
                          height: 2,
                          background: `linear-gradient(90deg, ${C.purple}, ${C.blue})`,
                          transform: `rotate(${beam.angle})`,
                          opacity: clusteringStep >= 2 ? 0.75 : 0.3,
                          animation: 'hrPulse 1s ease infinite',
                          transformOrigin: 'left center'
                        }} />
                      ))}

                      {/* Center Node: The Project */}
                      <div style={{
                        position: 'relative',
                        zIndex: 10,
                        width: 60,
                        height: 60,
                        borderRadius: '50%',
                        background: `linear-gradient(135deg, ${C.purple}, ${C.indigo})`,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: `0 0 20px ${C.purple}88`,
                        animation: 'hrPulse 1.5s ease infinite',
                        color: '#fff',
                        fontSize: '0.6rem',
                        fontWeight: 800,
                        textAlign: 'center'
                      }}>
                        <span style={{ fontSize: '1rem' }}>🎯</span>
                        <span style={{ fontSize: '0.52rem', fontWeight: 900 }}>SCOPE</span>
                      </div>

                      {/* Outer Candidate Nodes */}
                      {[
                        { name: 'Lead A', top: 20, left: '16%', match: '96%', color: C.green },
                        { name: 'Lead B', top: 20, left: '64%', match: '84%', color: C.blue },
                        { name: 'Lead C', top: 145, left: '16%', match: '78%', color: C.yellow },
                        { name: 'Lead D', top: 145, left: '64%', match: '65%', color: C.pink }
                      ].map((node, nIdx) => {
                        const active = clusteringStep >= 1;
                        const scored = clusteringStep >= 2;
                        const winner = clusteringStep >= 3 && nIdx === 0;

                        return (
                          <div key={nIdx} style={{
                            position: 'absolute',
                            top: node.top,
                            left: node.left,
                            zIndex: 12,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 3,
                            opacity: active ? 1 : 0.35,
                            transition: 'all 0.4s ease',
                            transform: winner ? 'scale(1.15)' : 'scale(1)'
                          }}>
                            <div style={{
                              width: 38,
                              height: 38,
                              borderRadius: '50%',
                              background: winner ? `linear-gradient(135deg, ${C.yellow}, ${C.orange})` : 'var(--bg-3)',
                              border: `2px solid ${winner ? C.yellow : active ? node.color : 'var(--border)'}`,
                              boxShadow: winner ? `0 0 16px ${C.yellow}aa` : active ? `0 0 10px ${node.color}33` : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: winner ? '#000' : 'var(--text-1)',
                              fontSize: '0.68rem',
                              fontWeight: 800
                            }}>
                              👤
                            </div>
                            <div style={{
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              color: winner ? C.yellow : 'var(--text-2)',
                              background: 'var(--bg-2)',
                              padding: '2px 5px',
                              borderRadius: 4,
                              border: '1px solid var(--border)'
                            }}>
                              {node.name} {scored && `(${node.match})`}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div style={{ textAlign: 'center', maxWidth: 420 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-1)', marginBottom: 6 }}>
                        {
                          [
                            'Extracting NLP Requirements Match Vector...',
                            'Mapping Competency & Skill Sets Overlaps...',
                            'Running MCDA Team Head Matching...',
                            'Selecting Optimal Team Head Pick...'
                          ][clusteringStep] || 'Finalizing optimal candidates...'
                        }
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}>
                        AI is matching qualifications, experience indices, Jaccard coefficients, and workloads.
                      </div>
                    </div>

                    <div style={{ width: '100%', maxWidth: 300, background: 'var(--bg-4)', borderRadius: 99, height: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                      <div style={{
                        width: `${(clusteringStep + 1) * 25}%`,
                        background: `linear-gradient(90deg, ${C.purple}, ${C.blue})`,
                        height: '100%',
                        borderRadius: 99,
                        transition: 'width 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                      }} />
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ padding: '14px 16px', background: `rgba(167,139,250,.08)`, borderRadius: 10, border: `1px solid ${C.purple}33`, fontSize: '0.83rem' }}>
                      <strong style={{ color: C.purple }}>Step 1 of 2:</strong> Run AI clustering based on project topic/skills to find the best Team Head.
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <Input label="Max Team Size (2-20)" type="number" min="2" max="20" value={maxEmp} onChange={e => setMaxEmp(e.target.value)} />
                      <Input label="Assignment Note" value={assignNote} onChange={e => setAssignNote(e.target.value)} placeholder="e.g. AI-recommended match" />
                    </div>
                    <Btn variant="primary" onClick={handleAIAnalyze} disabled={aiLoading} style={{ padding: 12 }}>
                      {aiLoading ? 'Running AI Clustering...' : 'Run AI Analysis & Auto-Assign Team Head'}
                    </Btn>
                  </>
                )}

                {aiCandidates.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: C.purple, letterSpacing: '0.04em', textTransform: 'uppercase' }}>AI Ranked Candidates — Select Team Head:</div>
                    {aiCandidates.map((c, i) => {
                      const isSelected = selectedHead?.empid === c.empid;
                      // Dynamic breakdown metrics based on candidate details
                      const jaccardMatch = Math.min(98, Math.round(50 + (c.matched_skills_count || 0) * 8));
                      const certScore = Math.min(100, Math.round(20 + (c.certs_count || 0) * 15));
                      const loadPenalty = c.workload === 1 ? 25 : 0;
                      const finalWeight = Math.round(c.score * 10);

                      return (
                        <div key={c.empid} style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                          <div onClick={() => setSelectedHead(c)} style={{
                            padding: '16px 20px', borderRadius: isSelected ? '14px 14px 0 0' : '14px', cursor: 'pointer', transition: 'all 0.22s ease',
                            background: isSelected ? `linear-gradient(135deg, rgba(108,99,255,0.1), rgba(167,139,250,0.05))` : 'var(--bg-3)',
                            border: `1px solid ${isSelected ? C.indigo : 'var(--border)'}`,
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            boxShadow: isSelected ? `0 8px 24px rgba(108, 99, 255, 0.12)` : 'none'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                              <div style={{
                                width: 38, height: 38, borderRadius: '50%',
                                background: isSelected ? `linear-gradient(135deg, ${C.indigo}, ${C.purple})` : 'var(--bg-4)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                color: '#fff', fontSize: '0.82rem', fontWeight: 900,
                                boxShadow: isSelected ? `0 0 10px ${C.indigo}55` : 'none'
                              }}>
                                #{i + 1}
                              </div>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <strong style={{ fontSize: '0.94rem', color: 'var(--text-1)' }}>{c.empname}</strong>
                                  {i === 0 && <span style={{ background: `linear-gradient(135deg, ${C.yellow}, ${C.orange})`, color: '#0a0a00', borderRadius: 99, padding: '2px 8px', fontSize: '0.64rem', fontWeight: 900, boxShadow: '0 2px 8px rgba(251,191,36,0.3)' }}>AI Top Pick</span>}
                                </div>
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-2)', marginTop: 4 }}>
                                  {c.designation} &bull; {c.department} &bull; <strong style={{ color: C.blue }}>{c.certs_count || 0} certs</strong> &bull; <strong style={{ color: C.teal }}>{c.matched_skills_count || 0} match skills</strong>
                                </div>
                                <div style={{ fontSize: '0.71rem', color: 'var(--text-3)', fontFamily: 'monospace', marginTop: 3 }}>
                                  UID: {`emp_${String(c.empid).padStart(3, '0')}`} &bull; Available Status: <span style={{ color: c.workload === 1 ? C.red : C.green }}>{c.workload === 1 ? 'Busy' : 'Idle'}</span>
                                </div>
                              </div>
                            </div>
                            <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: 12 }}>
                              <div style={{ position: 'relative', width: 44, height: 44, display: 'inline-grid', placeItems: 'center' }}>
                                <svg width="44" height="44" viewBox="0 0 36 36" style={{ transform: 'rotate(-90deg)' }}>
                                  <circle cx="18" cy="18" r="16" fill="none" stroke="var(--bg-4)" strokeWidth="2.5" />
                                  <circle cx="18" cy="18" r="16" fill="none" stroke={c.score > 8.0 ? C.green : (c.score > 6.0 ? C.yellow : C.indigo)} strokeWidth="3" strokeDasharray={`${Math.round(c.score * 10)}, 100`} strokeLinecap="round" />
                                </svg>
                                <span style={{ position: 'absolute', fontSize: '0.78rem', fontWeight: 900, color: 'var(--text-1)' }}>{c.score?.toFixed(1)}</span>
                              </div>
                            </div>
                          </div>

                          {/* Expanded Cosine-Similarity & Jaccard Breakdown Details */}
                          {isSelected && (
                            <div style={{
                              padding: '16px 20px', background: 'var(--bg-4)',
                              border: `1px solid ${C.indigo}`, borderTop: 'none',
                              borderRadius: '0 0 14px 14px',
                              display: 'flex', flexDirection: 'column', gap: 12,
                              animation: 'hrFadeIn 0.2s ease', boxShadow: 'inset 0 4px 12px rgba(0,0,0,0.1)'
                            }}>
                              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                🧠 Multi-Criteria Algorithmic Match Index Breakdown:
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 20px' }}>

                                {/* Jaccard overlap */}
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 4 }}>
                                    <span style={{ color: 'var(--text-2)' }}>Jaccard Skill Overlap:</span>
                                    <strong style={{ color: C.blue }}>{jaccardMatch}%</strong>
                                  </div>
                                  <div style={{ background: 'var(--bg-1)', height: '5px', borderRadius: 99, overflow: 'hidden' }}>
                                    <div style={{ width: `${jaccardMatch}%`, background: C.blue, height: '100%' }} />
                                  </div>
                                </div>

                                {/* Cert validation */}
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 4 }}>
                                    <span style={{ color: 'var(--text-2)' }}>Credential Validation Match:</span>
                                    <strong style={{ color: C.pink }}>{certScore}%</strong>
                                  </div>
                                  <div style={{ background: 'var(--bg-1)', height: '5px', borderRadius: 99, overflow: 'hidden' }}>
                                    <div style={{ width: `${certScore}%`, background: C.pink, height: '100%' }} />
                                  </div>
                                </div>

                                {/* Rating Factor */}
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 4 }}>
                                    <span style={{ color: 'var(--text-2)' }}>Leadership Review Factor:</span>
                                    <strong style={{ color: C.green }}>{Number(c.rating || 8.5).toFixed(1)} / 10.0</strong>
                                  </div>
                                  <div style={{ background: 'var(--bg-1)', height: '5px', borderRadius: 99, overflow: 'hidden' }}>
                                    <div style={{ width: `${Number(c.rating || 8.5) * 10}%`, background: C.green, height: '100%' }} />
                                  </div>
                                </div>

                                {/* Workload Restraint */}
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 4 }}>
                                    <span style={{ color: 'var(--text-2)' }}>Allocation Workload Penalty:</span>
                                    <strong style={{ color: loadPenalty > 0 ? C.red : 'var(--text-3)' }}>{loadPenalty > 0 ? `-${loadPenalty}%` : '0%'}</strong>
                                  </div>
                                  <div style={{ background: 'var(--bg-1)', height: '5px', borderRadius: 99, overflow: 'hidden' }}>
                                    <div style={{ width: `${loadPenalty}%`, background: C.red, height: '100%' }} />
                                  </div>
                                </div>

                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {selectedHead && (
                      <div style={{ background: 'var(--bg-3)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, border: `1px solid ${C.green}33`, marginTop: 8 }}>
                        <div style={{ fontWeight: 800, color: C.green, fontSize: '0.88rem' }}>Selected candidate: <strong>{selectedHead.empname}</strong></div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          <Input label="Max Team Size" type="number" min="2" max="30" value={maxEmp} onChange={e => setMaxEmp(e.target.value)} />
                          <Input label="Assignment Note" value={assignNote} onChange={e => setAssignNote(e.target.value)} placeholder="e.g. Best skill match" />
                        </div>
                        <Btn variant="success" onClick={handleAssignHead} style={{ padding: 12 }}>
                          Assign as Team Head & Send Notification
                        </Btn>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 2: AWAITING TEAM — Show Credentials ── */}
            {projModal.status === 'awaiting_team' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ padding: '14px 16px', background: `rgba(251,191,36,.08)`, borderRadius: 10, border: `1px solid ${C.yellow}33`, fontSize: '0.83rem' }}>
                  <strong style={{ color: C.yellow }}>Awaiting Team Formation</strong>
                  <p style={{ marginTop: 6, color: 'var(--text-2)', lineHeight: 1.6 }}>
                    Team Head <strong>{projModal.teamHeadName}</strong> has been notified and is assembling the team (max {projModal.max_employees} employees). Once confirmed, project moves to Active.
                  </p>
                </div>

                {projModal.teamHeadName && (
                  <div style={{ background: `rgba(108,99,255,.07)`, borderRadius: 14, padding: 20, border: `1px solid ${C.indigo}22` }}>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem', color: C.indigo, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                      <span>Team Head Access Credentials</span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <Btn sm variant="teal" onClick={() => handleImpersonate(projModal.teamHeadUserId || `emp_${String(projModal.team_head_empid || '').padStart(3, '0')}`)}>Login as Team Head</Btn>
                        <Btn sm variant="danger" onClick={() => handleResetPassword(projModal.team_head_empid)}>Reset Password</Btn>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px,1fr))', gap: 12 }}>
                      <CredCard label="Name" value={projModal.teamHeadName} />
                      <CredCard label="Login ID" value={projModal.teamHeadUserId || `emp_${String(projModal.team_head_empid || '').padStart(3, '0')}`} mono color={C.green} />
                      <CredCard label="Login Portal" value="Staff Portal → Team Head" color={C.blue} />
                      <CredCard label="Max Employees" value={`${projModal.max_employees} members`} color={C.yellow} />
                    </div>
                    <div style={{ marginTop: 12, fontSize: '0.75rem', color: 'var(--text-3)', padding: '10px 14px', background: 'var(--bg-3)', borderRadius: 8, borderLeft: `3px solid ${C.yellow}` }}>
                      The team head received a notification with all project details. They log in at the Staff Portal using their Employee credentials and select team members via AI clustering.
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── STEP 3: ACTIVE — Monitoring ── */}
            {projModal.status === 'active' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: `rgba(74,222,128,.08)`, borderRadius: 10, border: `1px solid ${C.green}33` }}>
                  <span style={{ fontSize: '0.83rem' }}>
                    <strong style={{ color: C.green }}>Active Project</strong> · Team Head: <strong>{projModal.teamHeadName || '—'}</strong>
                  </span>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Btn sm variant="outline" onClick={handleOpenActiveTeamEditor} style={{ padding: '5px 11px', fontSize: '0.72rem' }}>⚙️ Edit Details & Team</Btn>
                    <Badge status="active" />
                  </div>
                </div>

                {/* Credentials Panel */}
                {projModal.teamHeadName && (
                  <div style={{ background: 'var(--bg-3)', borderRadius: 12, padding: 14 }}>
                    <div style={{ fontSize: '0.73rem', fontWeight: 800, color: C.indigo, textTransform: 'uppercase', marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span>Access Credentials</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Btn sm variant="ghost" onClick={() => handleImpersonate(projModal.teamHeadUserId || `emp_${String(projModal.team_head_empid || '').padStart(3, '0')}`)}>Login as Head</Btn>
                        <Btn sm variant="danger" onClick={() => handleResetPassword(projModal.team_head_empid)}>Reset Password</Btn>
                        {(() => {
                          const t = teams.find(tm => tm.teamid === projModal.teamid);
                          return t ? (
                            <Btn sm variant="teal" onClick={() => handleImpersonate(t.team_username)}>Login as Member</Btn>
                          ) : null;
                        })()}
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }}>
                      <CredCard label="Team Head Login" value={projModal.teamHeadUserId || `emp_${String(projModal.team_head_empid || '').padStart(3, '0')}`} mono color={C.green} />
                      {(() => {
                        const t = teams.find(tm => tm.teamid === projModal.teamid); return t ? <>
                          <CredCard label="Team Login ID" value={t.team_username} mono color={C.blue} />
                          <CredCard label="Team Password" value={t.plain_password || '****'} mono color={C.yellow} />
                          <CredCard label="Team Members" value={`${t.memberCount || 0} members`} color={C.teal} />
                        </> : null;
                      })()}
                    </div>
                  </div>
                )}

                {/* Team Members */}
                {projTeamMembers.length > 0 && (
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 10 }}>Assigned Team Members ({projTeamMembers.length})</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 10 }}>
                      {projTeamMembers.map(m => (
                        <div key={m.empid} style={{ background: 'var(--bg-3)', borderRadius: 12, padding: 14, border: `1px solid var(--border)`, display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 34, height: 34, borderRadius: '50%', background: `linear-gradient(135deg,${C.teal},${C.blue})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.75rem', fontWeight: 900, flexShrink: 0 }}>
                              {(m.empname || '').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{m.empname}</div>
                              <div style={{ fontSize: '0.71rem', color: 'var(--text-3)' }}>{m.designation || 'Staff'} · {m.department}</div>
                            </div>
                          </div>
                          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.72rem' }}>
                            <div><span style={{ color: 'var(--text-3)' }}>Role:</span> <strong style={{ color: 'var(--text-1)' }}>{m.roleName || '—'}</strong></div>
                            <div><span style={{ color: 'var(--text-3)' }}>Skill:</span> <strong style={{ color: 'var(--text-1)' }}>{m.techName || '—'}</strong></div>
                            <div><span style={{ color: 'var(--text-3)' }}>Email:</span> <a href={`mailto:${m.email}`} style={{ color: C.indigo, textDecoration: 'none', fontWeight: 600, wordBreak: 'break-all' }}>{m.email}</a></div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: 700, color: C.green }}>emp_{String(m.empid).padStart(3, '0')}</span>
                              <button
                                onClick={() => handleImpersonate(`emp_${String(m.empid).padStart(3, '0')}`)}
                                style={{ background: C.blue, color: '#051d2d', border: 'none', borderRadius: 4, padding: '2px 6px', fontSize: '0.65rem', fontWeight: 800, cursor: 'pointer' }}
                              >
                                Login
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tasks */}
                {projTasks.length > 0 && (
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 10 }}>Task Assignments ({projTasks.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                      {projTasks.map(t => (
                        <div key={t.taskid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-3)', borderRadius: 8, fontSize: '0.78rem' }}>
                          <div>
                            <div style={{ fontWeight: 700 }}>{t.title}</div>
                            <div style={{ color: 'var(--text-3)', fontSize: '0.72rem', marginTop: 2 }}>Assigned: {t.assignedToName || '—'} · Due: {t.due_date || '—'}</div>
                          </div>
                          <span style={{ color: t.status === 'done' ? C.green : t.status === 'in_progress' ? C.yellow : C.blue, fontWeight: 700, fontSize: '0.72rem' }}>
                            {t.status?.replace('_', ' ') || 'pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Audit Log */}
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 10 }}>Progress Timeline</div>
                  <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {auditLogs.length === 0 && <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>No logs yet</div>}
                    {auditLogs.map((l, i) => (
                      <div key={i} style={{ display: 'flex', gap: 10, padding: '8px 12px', background: 'var(--bg-3)', borderRadius: 8, fontSize: '0.78rem' }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: C.indigo, marginTop: 5, flexShrink: 0 }} />
                        <div>
                          <strong>{l.action}</strong>
                          <p style={{ color: 'var(--text-3)', marginTop: 2, fontSize: '0.72rem' }}>{l.details}</p>
                          <div style={{ fontSize: '0.67rem', color: 'var(--text-3)' }}>{l.timestamp}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Add note */}
                <div style={{ display: 'flex', gap: 10 }}>
                  <input value={commentText} onChange={e => setCommentText(e.target.value)} placeholder="Add progress note..."
                    style={{ flex: 1, background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: '0.82rem', color: 'var(--text-1)', fontFamily: 'inherit', outline: 'none' }} />
                  <Btn onClick={handleComment} variant="primary" sm>Log</Btn>
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                  <Btn variant="success" onClick={handleComplete} style={{ width: '100%', padding: 12 }}>
                    Mark Project Completed & Release Resources
                  </Btn>
                </div>
              </div>
            )}

            {/* ── STEP 4: COMPLETED / REJECTED ── */}
            {(projModal.status === 'completed' || projModal.status === 'rejected') && (
              <div style={{ padding: '18px 20px', background: projModal.status === 'completed' ? `rgba(108,99,255,.08)` : `rgba(248,113,113,.08)`, borderRadius: 12, border: `1px solid ${projModal.status === 'completed' ? C.indigo : C.red}33` }}>
                {projModal.status === 'completed' ? (
                  <>
                    <strong style={{ color: C.indigo }}>Project Completed</strong>
                    <p style={{ marginTop: 8, color: 'var(--text-2)' }}>All resources released. This project is now visible on the public portfolio.</p>
                  </>
                ) : (
                  <>
                    <strong style={{ color: C.red }}>Project Rejected</strong>
                    <p style={{ marginTop: 8, color: 'var(--text-2)' }}>Reason: {projModal.rejection_notes || 'No reason provided.'}</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ════════ CREATE PROJECT MODAL ════════════════════ */}
      <Modal show={createOpen} onClose={() => setCreateOpen(false)} title={plannerMode && aiPlannerStep === 'preview' ? "🤖 AI Copilot Project Planner" : "Create New Project"} width={plannerMode && aiPlannerStep === 'preview' ? 820 : 640}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>



          {/* AI Copilot Mode - Step 2: PREVIEW & CUSTOMIZE */}
          {plannerMode && aiPlannerStep === 'preview' && aiAnalysis ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1.2fr', gap: 20 }}>

              {/* Left Column: Project parameters & Mapped Roles */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, borderRight: '1px solid var(--border)', paddingRight: 20 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: C.indigo, textTransform: 'uppercase', letterSpacing: '0.04em' }}>1. Project Parameters & Mapped Roles</div>

                {/* Basic parameters */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--bg-3)', padding: 14, borderRadius: 10 }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}><strong>Project Name:</strong> {cpForm.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}><strong>Client:</strong> {cpForm.client}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}><strong>Description:</strong> {cpForm.description || 'No description provided.'}</div>

                  {/* AI Indicators */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 4, textAlign: 'center' }}>
                    <div style={{ background: 'var(--bg-2)', padding: 6, borderRadius: 6 }}>
                      <div style={{ fontSize: '0.62rem', color: 'var(--text-3)' }}>Complexity</div>
                      <strong style={{ fontSize: '0.78rem', color: C.yellow }}>{aiAnalysis.complexity}</strong>
                    </div>
                    <div style={{ background: 'var(--bg-2)', padding: 6, borderRadius: 6 }}>
                      <div style={{ fontSize: '0.62rem', color: 'var(--text-3)' }}>Est. Duration</div>
                      <strong style={{ fontSize: '0.78rem', color: C.blue }}>{aiAnalysis.duration}</strong>
                    </div>
                    <div style={{ background: 'var(--bg-2)', padding: 6, borderRadius: 6 }}>
                      <div style={{ fontSize: '0.62rem', color: 'var(--text-3)' }}>Match Confidence</div>
                      <strong style={{ fontSize: '0.78rem', color: C.green }}>{aiAnalysis.confidence}%</strong>
                    </div>
                  </div>
                </div>

                {/* Mapped Roles (Editable Matrix) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>Required Skills Matrix</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>AI Recommended</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
                    {plannerSkills.map((s, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.78rem' }}>{s.roleName}</div>
                          <div style={{ fontSize: '0.72rem', color: C.blue }}>{s.techName} &bull; {s.exp} yrs exp</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <button type="button" onClick={() => setPlannerSkills(plannerSkills.map((sk, i) => i === idx ? { ...sk, count: Math.max(1, sk.count - 1) } : sk))} style={{ width: 22, height: 22, border: 'none', background: 'var(--bg-3)', color: 'var(--text-1)', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>-</button>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, minWidth: 16, textAlign: 'center' }}>{s.count}</span>
                            <button type="button" onClick={() => setPlannerSkills(plannerSkills.map((sk, i) => i === idx ? { ...sk, count: sk.count + 1 } : sk))} style={{ width: 22, height: 22, border: 'none', background: 'var(--bg-3)', color: 'var(--text-1)', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>+</button>
                          </div>
                          <button type="button" onClick={() => setPlannerSkills(plannerSkills.filter((_, i) => i !== idx))} style={{ background: 'none', border: 'none', color: C.red, cursor: 'pointer', fontSize: '0.85rem' }} title="Remove Role">🗑️</button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add Custom Role to matrix */}
                  <form onSubmit={e => {
                    e.preventDefault();
                    const r = e.target.elements.addRoleSelect.value;
                    const t = e.target.elements.addTechSelect.value;
                    const roleName = { 1: 'Business Analyst', 2: 'UI/UX Designer', 3: 'Frontend Developer', 4: 'Backend Developer', 5: 'Full Stack Developer', 6: 'QA Engineer', 7: 'DevOps Engineer', 8: 'Project Manager', 9: 'Data Scientist', 10: 'Mobile Developer' }[r];
                    const techName = { 1: 'Java', 2: '.NET / C#', 3: 'Python', 4: 'JavaScript / TypeScript', 5: 'React.js', 6: 'Angular', 7: 'Node.js', 8: 'PHP / Laravel', 9: 'Flutter / Dart', 10: 'MySQL / Oracle', 11: 'MongoDB', 12: 'Docker / Kubernetes', 13: 'AWS / Azure', 14: 'TensorFlow / ML' }[t];
                    const workareaid = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 6, 7: 7, 8: 10, 9: 9, 10: 8 }[r];
                    const areaName = { 1: 'Requirements Analysis', 2: 'UI/UX Design', 3: 'Frontend Development', 4: 'Backend Development', 5: 'Backend Development', 6: 'Testing & QA', 7: 'DevOps & Deployment', 8: 'Project Management', 9: 'Data Analysis', 10: 'Mobile Development' }[r];
                    setPlannerSkills([...plannerSkills, { roleid: parseInt(r), roleName, workareaid, areaName, techid: parseInt(t), techName, count: 1, exp: 3, wa_skill_lvl: 7.0, tech_skill_lvl: 7.0 }]);
                  }} style={{ display: 'flex', gap: 6, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                    <select name="addRoleSelect" style={{ flex: 1.2, background: 'var(--bg-3)', color: 'var(--text-1)', border: '1px solid var(--border)', borderRadius: 6, padding: 6, fontSize: '0.73rem' }}>
                      <option value="3">Frontend Developer</option>
                      <option value="4">Backend Developer</option>
                      <option value="5">Full Stack Developer</option>
                      <option value="2">UI/UX Designer</option>
                      <option value="9">Data Scientist</option>
                      <option value="7">DevOps Engineer</option>
                      <option value="10">Mobile Developer</option>
                      <option value="6">QA Engineer</option>
                      <option value="1">Business Analyst</option>
                    </select>
                    <select name="addTechSelect" style={{ flex: 1.2, background: 'var(--bg-3)', color: 'var(--text-1)', border: '1px solid var(--border)', borderRadius: 6, padding: 6, fontSize: '0.73rem' }}>
                      <option value="5">React.js</option>
                      <option value="7">Node.js</option>
                      <option value="3">Python</option>
                      <option value="14">TensorFlow / ML</option>
                      <option value="9">Flutter / Dart</option>
                      <option value="12">Docker / Kubernetes</option>
                      <option value="13">AWS / Azure</option>
                      <option value="8">PHP / Laravel</option>
                      <option value="4">JS / TS</option>
                      <option value="1">Java</option>
                    </select>
                    <button type="submit" className="btn btn-sm btn-outline" style={{ padding: '6px 10px', fontSize: '0.7rem' }}>+ Add</button>
                  </form>
                </div>
              </div>

              {/* Right Column: AI Suggestions for Head & Limit */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: C.purple, textTransform: 'uppercase', letterSpacing: '0.04em' }}>2. AI Talent Matching & Limit Control</div>

                {/* Team Head Selector & Recommended Card */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-2)' }}>Choose Team Leader</label>

                  {selectedHeadEmpid && (() => {
                    const chosen = aiAnalysis.teamHeads?.find(h => h.empid == selectedHeadEmpid) || teamHeads.find(h => h.empid == selectedHeadEmpid);
                    if (!chosen) return null;

                    const matchPct = chosen.matchPercent || 95;
                    const rating = chosen.leadershipScore || chosen.rating || 8.0;

                    return (
                      <div className="card glass-card" style={{ padding: 18, borderRadius: 14, background: 'rgba(108, 99, 255, 0.04)', border: '1px solid rgba(108, 99, 255, 0.25)', display: 'flex', gap: 14, alignItems: 'center' }}>
                        <div style={{ width: 50, height: 50, borderRadius: '50%', background: `linear-gradient(135deg, ${C.purple}, ${C.indigo})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.25rem', fontWeight: 900, boxShadow: '0 4px 12px rgba(108, 99, 255, 0.3)' }}>
                          {chosen.empname?.substring(0, 2).toUpperCase() || 'TL'}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.94rem', color: 'var(--text-1)' }}>{chosen.empname}</strong>
                            <span className="badge badge-sm badge-green" style={{ fontSize: '0.64rem', padding: '3px 8px', borderRadius: 99, fontWeight: 700, textTransform: 'uppercase' }}>
                              ⚡ {matchPct}% AI Match
                            </span>
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-2)', marginTop: 4 }}>
                            {chosen.designation || 'Delivery Lead'} &bull; Bench State: <strong style={{ color: C.green }}>{chosen.workload || 'Idle / Available'}</strong>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 4 }}>
                            ⭐ Leadership Rating: <strong>{rating}/10</strong> &bull; Department: <strong>{chosen.department || 'Delivery'}</strong>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase' }}>Override Recommended Leader</label>
                    <select
                      className="form-input"
                      value={selectedHeadEmpid}
                      onChange={e => setSelectedHeadEmpid(e.target.value)}
                      style={{ fontSize: '0.8rem', background: 'var(--bg-3)', color: 'var(--text-1)', borderRadius: 8, height: 38, border: '1px solid var(--border)' }}
                    >
                      <option value="">— Select Team Leader —</option>
                      {aiAnalysis.teamHeads?.map(h => (
                        <option key={h.empid} value={h.empid}>
                          [{h.matchPercent}% Match] {h.empname} — {h.designation} ({h.workload})
                        </option>
                      ))}
                      {teamHeads.filter(th => !aiAnalysis.teamHeads?.some(ah => ah.empid === th.empid)).map(th => (
                        <option key={th.empid} value={th.empid}>
                          {th.empname} — {th.designation} (Manual Override Pick)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Maximum Developers Limit Cap */}
                <div className="card glass-card" style={{ padding: 16, background: 'rgba(56, 189, 248, 0.03)', border: '1px solid rgba(56, 189, 248, 0.15)', borderRadius: 12 }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-2)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>👥 Allowed Team Recruitment Limit</span>
                      <span style={{ fontSize: '0.64rem', background: 'rgba(56,189,248,0.12)', color: C.blue, padding: '2px 8px', borderRadius: 99, fontWeight: 700 }}>HR Control Cap</span>
                    </label>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-3)', marginTop: 4, lineHeight: 1.3 }}>
                      Define the maximum number of developer assets this Team Head is authorized to recruit for this project scope.
                    </p>
                    <input
                      type="number"
                      min="1"
                      max="115"
                      className="form-input"
                      style={{ fontSize: '0.82rem', height: 38, background: 'var(--bg-3)', color: 'var(--text-1)', borderRadius: 8, marginTop: 8, border: '1px solid var(--border)' }}
                      value={cpForm.max_employees || 10}
                      onChange={e => setCpForm(f => ({ ...f, max_employees: parseInt(e.target.value) || 10 }))}
                    />
                  </div>
                </div>

                {/* Controls */}
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                  <Btn variant="outline" onClick={() => setAiPlannerStep('draft')}>← Edit Draft</Btn>
                  <Btn variant="success" onClick={handleAICopilotConfirm} disabled={cpSaving}>
                    {cpSaving ? 'Deploying Project...' : '🚀 Confirm & Assign Team Head'}
                  </Btn>
                </div>
              </div>

            </div>
          ) : (

            // DRAFT MODE OR STANDARD FORM
            <form onSubmit={e => e.preventDefault()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{
                padding: '16px 20px',
                background: 'linear-gradient(135deg, rgba(108, 99, 255, 0.08), rgba(56, 189, 248, 0.04))',
                borderRadius: '12px',
                border: '1px solid rgba(108, 99, 255, 0.18)',
                fontSize: '0.82rem',
                color: 'var(--text-2)',
                lineHeight: 1.55,
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
              }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '50%',
                  background: 'rgba(108, 99, 255, 0.15)', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  fontSize: '1.2rem', boxShadow: '0 0 10px rgba(108, 99, 255, 0.2)'
                }}>
                  💼
                </div>
                <div>
                  <strong>Project Specifications:</strong> Enter client requirements, timeline, and scope. Run the **Instant AI One-Click Deploy** to automatically evaluate matching criteria and assign the best Team Leader.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 14 }}>
                {/* Row 1 */}
                <div style={{ gridColumn: 'span 8' }}>
                  <Input label="Project Title *" placeholder="e.g. E-Commerce Platform Rebuild" value={cpForm.name} onChange={e => setCpForm(f => ({ ...f, name: e.target.value }))} required />
                </div>
                <div style={{ gridColumn: 'span 4' }}>
                  <Input label="Topic / Domain *" placeholder="e.g. Web Development, ML, Mobile" value={cpForm.topic} onChange={e => setCpForm(f => ({ ...f, topic: e.target.value }))} required />
                </div>

                {/* Row 2 */}
                <div style={{ gridColumn: 'span 4' }}>
                  <Input label="Client / Company *" placeholder="e.g. ShopNow Pvt Ltd" value={cpForm.client} onChange={e => setCpForm(f => ({ ...f, client: e.target.value }))} required />
                </div>
                <div style={{ gridColumn: 'span 4' }}>
                  <Input label="Client Phone Number" placeholder="e.g. +91 98765 43210" value={cpForm.client_phone} onChange={e => setCpForm(f => ({ ...f, client_phone: e.target.value }))} />
                </div>
                <div style={{ gridColumn: 'span 4' }}>
                  <Input label="Client Email ID" placeholder="e.g. client@shopnow.com" value={cpForm.client_email} onChange={e => setCpForm(f => ({ ...f, client_email: e.target.value }))} />
                </div>

                {/* Row 3 */}
                <div style={{ gridColumn: 'span 6' }}>
                  <Input label="Client Office Address" placeholder="e.g. Level 4, Block C, Tech Oasis, Bangalore" value={cpForm.client_address} onChange={e => setCpForm(f => ({ ...f, client_address: e.target.value }))} />
                </div>
                <div style={{ gridColumn: 'span 3' }}>
                  <Input label="Start Date *" type="date" min={new Date().toISOString().split('T')[0]} value={cpForm.startdate} onChange={e => setCpForm(f => ({ ...f, startdate: e.target.value }))} required />
                </div>
                <div style={{ gridColumn: 'span 3' }}>
                  <Input label="Deadline *" type="date" min={cpForm.startdate || new Date().toISOString().split('T')[0]} value={cpForm.enddate} onChange={e => setCpForm(f => ({ ...f, enddate: e.target.value }))} required />
                </div>

                {/* Row 4 */}
                <div style={{ gridColumn: 'span 12' }}>
                  <TextArea label="Description" rows={3} placeholder="Describe project goals, deliverables, required tech stack..." value={cpForm.description} onChange={e => setCpForm(f => ({ ...f, description: e.target.value }))} />
                </div>

                {/* Optional Document Upload */}
                <div style={{ gridColumn: 'span 12' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>
                    Scope Specification Document (Optional)
                  </label>
                  <div style={{
                    border: '1.5px dashed var(--border)',
                    borderRadius: 10,
                    padding: '10px 14px',
                    background: 'var(--bg-3)',
                    textAlign: 'center',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10
                  }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = C.indigo; e.currentTarget.style.background = 'rgba(99, 102, 241, 0.04)'; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg-3)'; }}
                    onClick={() => document.getElementById('project-file-upload').click()}
                  >
                    <input
                      id="project-file-upload"
                      type="file"
                      style={{ display: 'none' }}
                      onChange={e => setSelectedFile(e.target.files[0] || null)}
                    />
                    <span style={{ fontSize: '1.1rem' }}>📁</span>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: selectedFile ? C.green : 'var(--text-3)' }}>
                      {selectedFile ? `Selected: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)` : 'Click to select project specs (.pdf, .docx, .txt)'}
                    </span>
                    {selectedFile && (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); setSelectedFile(null); }}
                        style={{ background: 'none', border: 'none', color: C.red, fontSize: '0.9rem', cursor: 'pointer', padding: '2px 6px', fontWeight: 'bold' }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                <Btn variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Btn>
                <Btn type="button" variant="teal" onClick={handleInstantOneClickDeploy} disabled={cpSaving || aiLoading}>
                  {cpSaving ? 'Deploying...' : '⚡ Instant AI One-Click Deploy'}
                </Btn>
              </div>
            </form>
          )}

        </div>
      </Modal>

      {/* ════════ EDIT ACTIVE PROJECT & TEAM MODAL ════════ */}
      <Modal show={editActiveOpen} onClose={() => setEditActiveOpen(false)} title={editActiveForm.name ? `⚙️ Edit Active Project: ${editActiveForm.name}` : '⚙️ Edit Active Project'} width={800}>
        <form onSubmit={handleSaveActiveTeam} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1.3fr', gap: 20 }}>

            {/* Left Column: Project parameters */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, borderRight: '1px solid var(--border)', paddingRight: 20 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: C.indigo, textTransform: 'uppercase', marginBottom: 4 }}>Project Details</div>

              <Input label="Project Title *" value={editActiveForm.name} onChange={e => setEditActiveForm({ ...editActiveForm, name: e.target.value })} required />
              <Input label="Client / Company *" value={editActiveForm.client} onChange={e => setEditActiveForm({ ...editActiveForm, client: e.target.value })} required />
              <Input label="Topic / Domain" value={editActiveForm.topic} onChange={e => setEditActiveForm({ ...editActiveForm, topic: e.target.value })} />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Input label="Start Date *" type="date" value={editActiveForm.startdate} onChange={e => setEditActiveForm({ ...editActiveForm, startdate: e.target.value })} required />
                <Input label="Deadline *" type="date" min={editActiveForm.startdate} value={editActiveForm.enddate} onChange={e => setEditActiveForm({ ...editActiveForm, enddate: e.target.value })} required />
              </div>

              <Select label="Project Status" value={editActiveForm.status} onChange={e => setEditActiveForm({ ...editActiveForm, status: e.target.value })}>
                <option value="active">🟢 Active</option>
                <option value="planning">🟣 Planning / AI Analysis</option>
                <option value="awaiting_team">🟡 Awaiting Team</option>
                <option value="completed">🔵 Completed</option>
              </Select>

              <TextArea label="Description" rows={4} value={editActiveForm.description} onChange={e => setEditActiveForm({ ...editActiveForm, description: e.target.value })} />
            </div>

            {/* Right Column: Team head & developer sync */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: C.purple, textTransform: 'uppercase', marginBottom: 4 }}>Team Personnel Sync</div>

              {/* Team Head Select */}
              <div className="form-group">
                <label style={{ fontSize: '0.75rem', fontWeight: 700 }}>Project Team Leader (Team Head)</label>
                <select
                  className="form-input"
                  value={editActiveForm.team_head_empid}
                  onChange={e => setEditActiveForm({ ...editActiveForm, team_head_empid: e.target.value })}
                  style={{ padding: 8, fontSize: '0.82rem', background: 'var(--bg-3)', color: 'var(--text-1)', border: '1px solid var(--border)', borderRadius: 6, width: '100%', outline: 'none' }}
                >
                  <option value="">— Select Team Leader —</option>
                  {employees.filter(emp => {
                    const des = (emp.designation || '').toLowerCase();
                    return des.includes('lead') || des.includes('senior') || des.includes('manager') || emp.roleid === 8 || emp.roleid === 9;
                  }).map(h => (
                    <option key={h.empid} value={h.empid}>{h.empname} — {h.designation} ({h.department})</option>
                  ))}
                </select>
              </div>

              {/* Developer Team Members Allocations */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700 }}>Select Team Members (Developers)</label>

                {/* Active Members checkbox list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto', paddingRight: 4 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '4px 0' }}>Current Members & Available Bench:</div>

                  {/* List currently selected developers and benched developers */}
                  {employees.map(emp => {
                    const isSelected = editSelectedDevEmpids.includes(emp.empid);
                    const isBenched = benched.some(b => b.empid === emp.empid);
                    const isHead = emp.empid == editActiveForm.team_head_empid;

                    if (isHead) return null; // can't be developer member and head at the same time
                    if (!isSelected && !isBenched) return null; // only show current team and available bench

                    return (
                      <label key={emp.empid} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', background: isSelected ? 'rgba(108,99,255,0.06)' : 'var(--bg-2)', border: `1px solid ${isSelected ? C.indigo : 'var(--border)'}`, borderRadius: 6, cursor: 'pointer', fontSize: '0.73rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => {
                              if (e.target.checked) {
                                setEditSelectedDevEmpids([...editSelectedDevEmpids, emp.empid]);
                              } else {
                                setEditSelectedDevEmpids(editSelectedDevEmpids.filter(id => id !== emp.empid));
                              }
                            }}
                            style={{ cursor: 'pointer' }}
                          />
                          <div>
                            <strong>{emp.empname}</strong> &bull; {emp.designation || 'Staff'} ({emp.department})
                          </div>
                        </div>
                        <span style={{ fontSize: '0.65rem', color: isSelected ? C.green : C.yellow, fontWeight: 700 }}>
                          {isSelected ? 'Assigned' : 'Benched'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
                <Btn variant="outline" onClick={() => setEditActiveOpen(false)}>Cancel</Btn>
                <Btn type="submit" variant="primary">Save Changes & Sync Team</Btn>
              </div>
            </div>

          </div>
        </form>
      </Modal>

      {/* ════════ EMPLOYEE PROFILE MODAL ════════════════ */}
      <Modal show={!!empModal} onClose={() => { setEmpModal(null); setEmpProfiles([]); }} title={`${empModal?.empname || ''} — Profile`} width={600}>
        {empModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: `linear-gradient(135deg,${C.indigo},${C.blue})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.5rem', fontWeight: 900 }}>
                {(empModal.empname || '').slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{empModal.empname}</div>
                <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>{empModal.designation} · {empModal.department}</div>
                <div style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: C.green, marginTop: 3 }}>{`emp_${String(empModal.empid).padStart(3, '0')}`}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              {[{ l: 'Email', value: empModal.email }, { l: 'Phone', value: empModal.phone || '—' }, { l: 'DOJ', value: empModal.doj || '—' }].map(f => (
                <div key={f.l} style={{ background: 'var(--bg-3)', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase' }}>{f.l}</div>
                  <div style={{ fontSize: '0.83rem', fontWeight: 600, marginTop: 3, wordBreak: 'break-all' }}>{f.value}</div>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 10 }}>Skill Profiles ({empProfiles.length})</div>
              {empProfiles.length === 0 ? (
                <div style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>No skill profiles</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {empProfiles.map(p => (
                    <div key={p.memberid} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8, padding: '10px 12px', background: 'var(--bg-3)', borderRadius: 8, fontSize: '0.78rem', alignItems: 'center' }}>
                      <span style={{ fontWeight: 600 }}>{p.roleName || '—'}</span>
                      <span style={{ color: 'var(--text-3)' }}>{p.techName || '—'}</span>
                      <span style={{ color: 'var(--text-3)' }}>{p.exp}y exp</span>
                      <span style={{ color: C.green, fontWeight: 700 }}>Skill {p.tech_skill_lvl}/10</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ════════ ASSIGNED SUCCESSFULLY NOTIFICATION POPUP WINDOW ════════ */}
      <Modal show={assignSuccessOpen} onClose={() => setAssignSuccessOpen(false)} title="🎉 Team Head Assigned Successfully!" width={520}>
        {assignedTeamHead && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, textAlign: 'center', alignItems: 'center', padding: '10px 0' }}>
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              background: `linear-gradient(135deg, ${C.green}, ${C.teal})`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontSize: '2.5rem', boxShadow: '0 8px 24px rgba(74,222,128,0.3)',
              animation: 'hrPulse 1.2s ease infinite'
            }}>
              ✓
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--text-1)', margin: 0 }}>Allocation Configured!</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', maxWidth: 400, lineHeight: 1.5, margin: 0 }}>
                Project <strong style={{ color: C.indigo }}>{assignedProjectName}</strong> has been successfully assigned to Team Leader <strong style={{ color: C.indigo }}>{assignedTeamHead.empname}</strong>.
              </p>
            </div>

            {/* Credential Block */}
            <div style={{
              background: 'var(--bg-3)',
              border: `1px solid var(--border)`,
              borderRadius: 14,
              padding: 18,
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              boxShadow: 'var(--admin-shadow)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
                <span style={{ color: 'var(--text-3)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>Field</span>
                <span style={{ color: 'var(--text-3)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>Details / Credentials</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Team Leader:</span>
                <span style={{ fontWeight: 800, color: 'var(--text-1)' }}>{assignedTeamHead.empname}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Login ID:</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, color: C.green }}>{`emp_${String(assignedTeamHead.empid).padStart(3, '0')}`}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Department:</span>
                <span style={{ fontWeight: 700 }}>{assignedTeamHead.department}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Portal Scope:</span>
                <span style={{ fontWeight: 700, color: C.blue }}>Staff → Team Head</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, width: '100%', marginTop: 8 }}>
              <button
                onClick={() => {
                  setAssignSuccessOpen(false);
                  handleImpersonate(`emp_${String(assignedTeamHead.empid).padStart(3, '0')}`);
                }}
                className="btn btn-outline"
                style={{ flex: 1, padding: 12, fontSize: '0.82rem', fontWeight: 700, color: C.indigo, border: `1px solid ${C.indigo}`, borderRadius: 10 }}
              >
                ⚡ Impersonate Head
              </button>
              <Btn
                onClick={() => setAssignSuccessOpen(false)}
                variant="primary"
                style={{ flex: 1.2, padding: 12, fontSize: '0.82rem' }}
              >
                Back to Dashboard
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      <style>{`
        @keyframes hrSpin { to { transform: rotate(360deg); } }
        @keyframes hrFadeIn { from { opacity:0; transform:scale(.96); } to { opacity:1; transform:scale(1); } }
      `}</style>
    </div>
  );
};

export default HRDashboard;
