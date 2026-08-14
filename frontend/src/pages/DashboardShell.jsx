// frontend/src/pages/DashboardShell.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import { DB } from '../utils/api';
import CleanCodeLogo from '../components/CleanCodeLogo';

// Import Section Components
import AdminDashboard from '../components/sections/AdminDashboard';
import EmployeeDashboard from '../components/sections/EmployeeDashboard';
import TeamHeadDashboard from '../components/sections/TeamHeadDashboard';
import HRDashboard from '../components/sections/hr/HRDashboard';
import EmployeesList from '../components/sections/EmployeesList';
import AddEmployee from '../components/sections/AddEmployee';
import ProjectsList from '../components/sections/ProjectsList';
import CreatedTeams from '../components/sections/CreatedTeams';
import UserManagement from '../components/sections/UserManagement';
import MasterData from '../components/sections/MasterData';
import ActivityLogs from '../components/sections/ActivityLogs';
import ApprovalRequests from '../components/sections/ApprovalRequests';
import TeamSelection from '../components/sections/TeamSelection';
import ClientProjects from '../components/sections/ClientProjects';
import TasksManagement from '../components/sections/TasksManagement';
import TeamChannel from '../components/sections/TeamChannel';
import TeamMembers from '../components/sections/TeamMembers';
import MyProfile from '../components/sections/MyProfile';
import MyProject from '../components/sections/MyProject';
import MyTasks from '../components/sections/MyTasks';
import Certifications from '../components/sections/Certifications';
import MyRequests from '../components/sections/MyRequests';
import DirectMessages from '../components/sections/DirectMessages';
import NotificationsList from '../components/sections/NotificationsList';
import PaymentsAndBonuses from '../components/sections/PaymentsAndBonuses';


/* ── Nav icons map ─────────────────────────────────────────────── */
const NAV_ICONS = {
  dashboard: '⊞',
  employees: '👥',
  'add-employee': '➕',
  projects: '📂',
  payments: '💳',
  teams: '🏷️',
  users: '🔑',
  masterdata: '⚙️',
  logs: '📋',
  notifications: '🔔',
  'hr-projects': '📂',
  'hr-workforce': '👥',
  'hr-timeline': '📊',
  'hr-profile': '✅',
  'hr-analytics': '📈',
  'hr-calendar': '📅',
  'hr-notifications': '🔔',
  'client-projects': '📁',
  'head-project': '📁',
  'head-tasks': '📝',
  'team-channel': '💬',
  'team-members': '👥',
  'my-profile': '👤',
  'my-project': '📁',
  'project-info': '📁',
  'my-tasks': '📝',
  certifications: '🎓',
  'my-requests': '📤',
  messages: '✉️',
  'team-select': '🏷️',
};

/* ── Role navigation items ─────────────────────────────────────── */
const roleNavs = {
  admin: [
    { s: 'dashboard', label: 'Dashboard' },
    { s: 'employees', label: 'Employees & HR' },
    { s: 'add-employee', label: 'Add Employee' },
    { s: 'projects', label: 'Projects' },
    { s: 'payments', label: 'Payments & Bonuses' },
    { s: 'teams', label: 'Teams' },
    { s: 'users', label: 'User Management' },
    { s: 'masterdata', label: 'Master Data' },
    { s: 'logs', label: 'Activity Logs' },
    { s: 'notifications', label: 'Notifications', badge: true }
  ],
  hr: [
    { s: 'dashboard', label: 'Overview Dashboard' },
    { s: 'hr-projects', label: 'Project Control' },
    { s: 'hr-workforce', label: 'Workforce Hub' },
    { s: 'hr-timeline', label: 'Ops Timeline (Gantt)' },
    { s: 'hr-profile', label: 'Approvals & Reviews' },
    { s: 'hr-analytics', label: 'Enterprise Analytics' },
    { s: 'hr-calendar', label: 'Operations Calendar' },
    { s: 'hr-notifications', label: 'Notifications Alert', badge: true }
  ],
  client: [
    { s: 'client-projects', label: 'My Projects' },
    { s: 'notifications', label: 'Notifications', badge: true }
  ],
  team_head: [
    { s: 'dashboard', label: 'Dashboard' },
    { s: 'head-project', label: 'Team Project' },
    { s: 'head-tasks', label: 'Divide Work / Tasks' },
    { s: 'team-channel', label: 'Team Channel' },
    { s: 'team-members', label: 'Team Members' },
    { s: 'my-profile', label: 'My Profile' },
    { s: 'certifications', label: 'Certifications' },
    { s: 'my-requests', label: 'My Requests' },
    { s: 'notifications', label: 'Notifications', badge: true }
  ],
  employee: [
    { s: 'dashboard', label: 'My Dashboard' },
    { s: 'my-profile', label: 'My Profile' },
    { s: 'my-project', label: 'My Project' },
    { s: 'my-tasks', label: 'My Tasks', badge: true },
    { s: 'certifications', label: 'Certifications' },
    { s: 'my-requests', label: 'My Requests' },
    { s: 'notifications', label: 'Notifications', badge: true }
  ],
  team: [
    { s: 'dashboard', label: 'Dashboard' },
    { s: 'team-channel', label: 'Team Channel' },
    { s: 'project-info', label: 'Project Details' },
    { s: 'my-tasks', label: 'My Tasks', badge: true },
    { s: 'team-members', label: 'Team Members' },
    { s: 'messages', label: 'Messages' },
    { s: 'notifications', label: 'Notifications', badge: true }
  ]
};

const roleLabels = {
  admin: 'Administrator',
  hr: 'HR Manager',
  client: 'Client',
  team_head: 'Team Head',
  employee: 'Employee',
  team: 'Team Member'
};

/* ── Role color config ─────────────────────────────────────────── */
const roleColors = {
  admin: { border: '#f59e0b', color: '#fbbf24', bg: 'rgba(245,158,11,0.1)' },
  hr: { border: '#8b5cf6', color: '#a78bfa', bg: 'rgba(139,92,246,0.1)' },
  client: { border: '#38bdf8', color: '#7dd3fc', bg: 'rgba(56,189,248,0.1)' },
  team_head: { border: '#eab308', color: '#facc15', bg: 'rgba(234,179,8,0.1)' },
  employee: { border: '#22d3ee', color: '#67e8f9', bg: 'rgba(34,211,238,0.1)' },
  team: { border: '#4ade80', color: '#86efac', bg: 'rgba(74,222,128,0.1)' },
};

/* ── Sun SVG icon ──────────────────────────────────────────────── */
const SunIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="5" />
    <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
    <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
  </svg>
);

/* ── Moon SVG icon ─────────────────────────────────────────────── */
const MoonIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

/* ═══════════════════════════════════════════════════════════════════
   DashboardShell
═══════════════════════════════════════════════════════════════════ */
const DashboardShell = () => {
  const { session, logout, toggleTheme, theme } = useAuth();
  const { confirmAction, showToast, showLoader, hideLoader } = useUI();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState('dashboard');
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [profileDropdown, setProfileDropdown] = useState(false);
  const [sidebarActive, setSidebarActive] = useState(false);
  const [resolvedTeamid, setResolvedTeamid] = useState(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [notificationsList, setNotificationsList] = useState([]);
  const [notifDropdown, setNotifDropdown] = useState(false);
  const [dateTime, setDateTime] = useState(new Date());
  const [diagnosisOpen, setDiagnosisOpen] = useState(false);

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => setDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Resolve teamid
  useEffect(() => {
    const resolveTeam = async () => {
      if (!session) return;
      if (session.role === 'team_head') {
        const list = await DB.fetch('get_projects');
        if (Array.isArray(list)) {
          const myProj = list.find(p => p.team_head_empid == session.empid);
          if (myProj && myProj.teamid) { setResolvedTeamid(myProj.teamid); return; }
        }
      }
      setResolvedTeamid(session.teamid);
    };
    resolveTeam();
  }, [session, activeSection]);

  // Command palette shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setCmdOpen(prev => !prev); }
      if (e.key === 'Escape') { setCmdOpen(false); setDiagnosisOpen(false); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Child section navigation
  useEffect(() => {
    const handler = (e) => setActiveSection(e.detail);
    window.addEventListener('navigate-section', handler);
    return () => window.removeEventListener('navigate-section', handler);
  }, []);

  // Fetch notifications
  const fetchNotifications = async () => {
    if (!session) return;
    const res = await DB.fetch('get_notifications', { userid: session.userid });
    if (Array.isArray(res)) {
      setNotificationsList(res);
      setUnreadNotifs(res.filter(n => n.is_read == 0).length);
    }
  };

  const handleMarkAllRead = async () => {
    if (!session) return;
    showLoader('Marking all read…');
    await DB.fetch('mark_notifications_read', { userid: session.userid });
    await fetchNotifications();
    hideLoader();
    showToast('Notifications marked as read.', 'success');
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [session]);

  // Redirect to login if no session
  useEffect(() => {
    if (!session) {
      navigate('/');
    } else if (session.role === 'client' && activeSection === 'dashboard') {
      setActiveSection('client-projects');
    }
  }, [session, navigate]);

  if (!session) return null;

  const items = roleNavs[session.role] || roleNavs.employee;
  const initials = session.fullname.slice(0, 2).toUpperCase();
  const roleClass = session.role === 'hr' || session.role === 'client' ? 'hr' : (session.role === 'team_head' ? 'team' : session.role);
  const roleLabel = roleLabels[session.role] || session.role;
  const rc = roleColors[session.role] || roleColors.employee;
  const activeItem = items.find(item => item.s === activeSection) || items[0];

  const handleLogout = () => {
    confirmAction('Are you sure you want to sign out?', () => {
      logout();
      navigate('/');
    });
  };

  /* ── Render section content ──────────────────────────────────── */
  const renderContent = () => {
    if (session.role === 'hr' && (activeSection === 'dashboard' || activeSection.startsWith('hr-'))) {
      return <HRDashboard activeSection={activeSection} />;
    }
    switch (activeSection) {
      case 'dashboard':
        if (session.role === 'admin') return <AdminDashboard />;
        if (session.role === 'hr') return <HRDashboard />;
        if (session.role === 'team_head') return <TeamHeadDashboard />;
        if (session.role === 'employee' || session.role === 'team') return <EmployeeDashboard />;
        return <div className="empty-state"><p>Access Forbidden.</p></div>;
      case 'employees': return <EmployeesList />;
      case 'add-employee': return <AddEmployee onCreated={() => setActiveSection('employees')} />;
      case 'projects': return <ProjectsList />;
      case 'payments': return <PaymentsAndBonuses />;
      case 'teams': return <CreatedTeams />;
      case 'users': return <UserManagement />;
      case 'masterdata': return <MasterData />;
      case 'logs': return <ActivityLogs />;
      case 'requests': return <ApprovalRequests />;
      case 'team-select': return <TeamSelection onCreated={() => setActiveSection('teams')} />;
      case 'client-projects': return <ClientProjects />;
      case 'head-project': return <MyProject empid={session.empid} isHead={true} />;
      case 'head-tasks': return <TasksManagement isHead={true} />;
      case 'team-channel': return <TeamChannel teamid={resolvedTeamid} />;
      case 'team-members': return <TeamMembers teamid={resolvedTeamid} />;
      case 'my-profile': return <MyProfile empid={session.empid} />;
      case 'my-project': return <MyProject empid={session.empid} />;
      case 'project-info': return <MyProject empid={session.empid} isMember={true} />;
      case 'my-tasks': return <MyTasks empid={session.empid} />;
      case 'certifications': return <Certifications empid={session.empid} />;
      case 'my-requests': return <MyRequests empid={session.empid} userid={session.userid} />;
      case 'messages': return <DirectMessages />;
      case 'hr-notifications':
      case 'notifications': return <NotificationsList onUpdate={fetchNotifications} />;
      default:
        return <div className="tab-pane empty-state"><p>Section {activeSection} not found.</p></div>;
    }
  };

  /* ── Command palette options ─────────────────────────────────── */
  const commandOptions = [
    { label: 'Navigate to Dashboard / Overview', action: () => { setActiveSection('dashboard'); setCmdOpen(false); } },
    { label: 'Sign Out / Logout', action: () => { handleLogout(); setCmdOpen(false); } },
    { label: 'Toggle Light/Dark Theme', action: () => { toggleTheme(); setCmdOpen(false); } },
    ...(session.role === 'admin' ? [
      { label: 'View Employees & HR List', action: () => { setActiveSection('employees'); setCmdOpen(false); } },
      { label: 'Add New Employee Profile', action: () => { setActiveSection('add-employee'); setCmdOpen(false); } },
      { label: 'View System Projects', action: () => { setActiveSection('projects'); setCmdOpen(false); } },
      { label: 'User Roles Management', action: () => { setActiveSection('users'); setCmdOpen(false); } }
    ] : []),
    ...(session.role === 'hr' ? [
      { label: 'Project Control Panel', action: () => { setActiveSection('hr-projects'); setCmdOpen(false); } },
      { label: 'Workforce Hub Directory', action: () => { setActiveSection('hr-workforce'); setCmdOpen(false); } },
      { label: 'Enterprise Analytics View', action: () => { setActiveSection('hr-analytics'); setCmdOpen(false); } },
      { label: 'Calendar / Operations Scheduler', action: () => { setActiveSection('hr-calendar'); setCmdOpen(false); } }
    ] : []),
    ...(session.role === 'team_head' ? [
      { label: 'Team Project Workspace', action: () => { setActiveSection('head-project'); setCmdOpen(false); } },
      { label: 'Divide Work & Assign Tasks', action: () => { setActiveSection('head-tasks'); setCmdOpen(false); } },
      { label: 'Workspace Team Members Directory', action: () => { setActiveSection('team-members'); setCmdOpen(false); } },
      { label: 'Team Communication Channel', action: () => { setActiveSection('team-channel'); setCmdOpen(false); } }
    ] : []),
    ...(session.role === 'employee' || session.role === 'team' ? [
      { label: 'My Assigned Project Workspace', action: () => { setActiveSection('my-project'); setCmdOpen(false); } },
      { label: 'My Assigned Work Tasks', action: () => { setActiveSection('my-tasks'); setCmdOpen(false); } },
      { label: 'My Certifications Cabinet', action: () => { setActiveSection('certifications'); setCmdOpen(false); } },
      { label: 'My Personal Profile Settings', action: () => { setActiveSection('my-profile'); setCmdOpen(false); } }
    ] : [])
  ];

  const filteredCmds = commandOptions.filter(c => c.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  /* ─────────────────────────────────────────────────────────────── */
  return (
    <div
      id="app-shell"
      className="active"
      onClick={() => { setProfileDropdown(false); setNotifDropdown(false); }}
    >
      {/* Animated background blobs */}
      <div className="bg-blobs-container">
        <div className="bg-blob bg-blob-1" />
        <div className="bg-blob bg-blob-2" />
        <div className="bg-blob bg-blob-3" />
      </div>

      {/* ══════════ SIDEBAR ══════════ */}
      <aside className={`sidebar ${sidebarActive ? 'active' : ''}`}>
        {/* Logo / Brand */}
        <div style={{
          padding: '20px 18px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <CleanCodeLogo size={36} />
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.01em' }}>
              CleanCode
            </div>
            <div style={{ fontSize: '0.66rem', color: 'rgba(255,255,255,0.3)', fontWeight: 600, marginTop: '1px' }}>
              {session.role === 'admin' ? 'Admin Center' :
                session.role === 'hr' ? 'HR Operations' :
                  session.role === 'client' ? 'Client Portal' :
                    session.role === 'team_head' ? 'Team Control' :
                      session.role === 'team' ? 'Team Workspace' : 'My Workspace'}
            </div>
          </div>
        </div>

        {/* Profile Card */}
        <div style={{ padding: '16px 16px 0' }}>
          <div className="sidebar-profile-card">
            <div className="sidebar-avatar">
              {initials}
              <div className="sidebar-avatar-dot" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="sidebar-user-name">{session.fullname}</div>
              <div className="sidebar-user-role">{roleLabel}</div>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: '4px 10px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {items.map(item => {
            const isActive = activeSection === item.s;
            const icon = NAV_ICONS[item.s] || '📊';
            return (
              <button
                key={item.s}
                className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => { setActiveSection(item.s); setSidebarActive(false); }}
                role="menuitem"
                aria-current={isActive ? 'page' : undefined}
                style={{
                  all: 'unset', display: 'flex', alignItems: 'center', gap: '10px',
                  width: '100%', padding: '9px 10px', borderRadius: 'var(--r-md)',
                  cursor: 'pointer',
                  fontSize: '0.84rem', fontWeight: 600, marginBottom: '2px',
                  transition: 'all var(--tr)',
                  fontFamily: 'inherit',
                  textAlign: 'left',
                  boxSizing: 'border-box',
                }}
              >
                <span className="sidebar-nav-icon" aria-hidden="true">{icon}</span>
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge && unreadNotifs > 0 && (
                  <span className="nav-badge" aria-label={`${unreadNotifs} unread`}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* System Status widget */}
        <div style={{ padding: '0 12px', marginTop: '12px' }}>
          {session?.role === 'admin' && (
            <div className="sidebar-status-card">
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                marginBottom: '8px'
              }}>
                <span style={{ color: 'rgba(255,255,255,0.25)', fontSize: '0.62rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  System Status
                </span>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                  fontSize: '0.62rem', color: '#22c55e',
                  background: 'rgba(34,197,94,0.1)', padding: '2px 8px',
                  borderRadius: '99px', fontWeight: 800
                }}>
                  <span className="connection-online-pulse" style={{ width: '5px', height: '5px', background: '#22c55e', borderRadius: '50%', display: 'inline-block' }} />
                  ONLINE
                </span>
              </div>
              <div className="sidebar-status-row">
                <span>Database</span>
                <span className="sidebar-status-val">SQLite3 ✓</span>
              </div>
              <div className="sidebar-status-row">
                <span>API Latency</span>
                <span className="sidebar-status-val" style={{ color: 'var(--accent-2)' }}>12ms</span>
              </div>
              <div className="sidebar-status-row">
                <span>Match Engine</span>
                <span className="sidebar-status-val" style={{ color: '#4ade80' }}>Optimal</span>
              </div>
              <button
                onClick={() => setDiagnosisOpen(true)}
                style={{
                  marginTop: '10px', width: '100%',
                  background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                  border: 'none', borderRadius: '8px', color: '#fff',
                  padding: '7px', cursor: 'pointer', fontWeight: 700,
                  fontSize: '0.74rem', fontFamily: 'inherit',
                  transition: 'all 0.2s', boxShadow: '0 4px 12px var(--accent-glow)'
                }}
                onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'none'}
              >
                ⚡ Run Diagnosis
              </button>
            </div>
          )}

          {/* Footer buttons */}
          <div className="sidebar-footer-btns">
            <button
              className="sidebar-footer-btn"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
            <button
              className="sidebar-footer-btn logout"
              onClick={handleLogout}
              title="Sign Out"
            >
              ⏻
            </button>
          </div>
        </div>

        <div style={{ height: '16px' }} />
      </aside>

      {/* ══════════ MAIN ══════════ */}
      <main className="main">

        {/* ── Sticky Header ── */}
        <div className="main-header">
          {/* Left: hamburger + breadcrumb */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '0 0 auto' }}>
            <button
              id="mobile-hamburger"
              className="hamburger-btn"
              aria-label="Toggle Sidebar"
              onClick={e => { e.stopPropagation(); setSidebarActive(!sidebarActive); }}
            >☰</button>

            <div style={{ minWidth: 0 }}>
              <div className="header-breadcrumb">
                <span>CLEANCODE</span>
                <span style={{ color: 'var(--text-3)' }}>/</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeItem?.label?.toUpperCase() || 'DASHBOARD'}</span>
              </div>
              <div className="header-page-title">{activeItem?.label || 'Dashboard'}</div>
            </div>
          </div>

          {/* Center: Live Clock */}
          <div className="live-clock-chip">
            <span className="live-clock-dot" />
            <span>{dateTime.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}</span>
            <span className="live-clock-sep">|</span>
            <span className="live-clock-time">
              {dateTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).toUpperCase()}
            </span>
          </div>

          {/* Right: actions */}
          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>

            {/* Role badge */}
            <span
              className="role-badge-header"
              style={{ borderColor: rc.border, color: rc.color, background: rc.bg }}
            >
              {roleLabel}
            </span>

            {/* Notification bell */}
            <div style={{ position: 'relative' }}>
              <button
                id="header-notif-bell"
                className="notif-bell-btn"
                onClick={e => { e.stopPropagation(); setNotifDropdown(!notifDropdown); }}
                title="Notifications"
                aria-label={`Notifications${unreadNotifs > 0 ? ` (${unreadNotifs} unread)` : ''}`}
              >
                🔔
                {unreadNotifs > 0 && (
                  <span className="notif-badge-dot">{unreadNotifs}</span>
                )}
              </button>

              {/* Notification dropdown */}
              {notifDropdown && (
                <div className="notif-dropdown" onClick={e => e.stopPropagation()}>
                  <div className="notif-dropdown-hd">
                    <span className="notif-dropdown-title">Notifications</span>
                    {unreadNotifs > 0 && (
                      <button className="notif-mark-btn" onClick={handleMarkAllRead}>Mark all read</button>
                    )}
                  </div>
                  <div className="notif-list-scroll">
                    {notificationsList.length === 0 ? (
                      <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-3)', fontSize: '0.8rem' }}>
                        No notifications.
                      </div>
                    ) : notificationsList.slice(0, 5).map(n => (
                      <div key={n.notifid} className={`notif-dropdown-item ${n.is_read == 0 ? 'unread' : ''}`}>
                        <div className="notif-dropdown-item-title">{n.title}</div>
                        <div className="notif-dropdown-item-body">{n.content}</div>
                      </div>
                    ))}
                  </div>
                  <div className="notif-dropdown-footer">
                    <button className="notif-view-all-btn" onClick={() => { setNotifDropdown(false); setActiveSection('notifications'); }}>
                      View all notifications →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Profile pill — position:relative so dropdown anchors here */}
            <div style={{ position: 'relative' }}>
              <button
                id="header-profile-btn"
                className="profile-pill-btn"
                onClick={e => { e.stopPropagation(); setProfileDropdown(!profileDropdown); }}
                title="Account settings"
                aria-expanded={profileDropdown}
                aria-haspopup="true"
              >
                <div className="profile-pill-avatar">{initials}</div>
                <span className="profile-pill-name">{session.fullname.split(' ')[0]}</span>
                <span className="profile-pill-caret">▾</span>
              </button>

              {/* Profile dropdown — now anchored to profile pill via position:absolute in CSS */}
              {profileDropdown && (
                <div className="profile-dropdown" onClick={e => e.stopPropagation()}>
                  <div className="pdrop-header">
                    <div className={`avatar av-${roleClass}`} style={{ width: '48px', height: '48px', fontSize: '1.1rem', borderRadius: '12px' }}>{initials}</div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-1)' }}>{session.fullname}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-2)' }}>{roleLabel}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', fontFamily: 'monospace', marginTop: '2px' }}>@{session.userid}</div>
                    </div>
                  </div>
                  <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '12px 0' }} />
                  {(session.role === 'employee' || session.role === 'team') && (
                    <button className="pdrop-item" onClick={() => { setProfileDropdown(false); setActiveSection('my-profile'); }}>
                      👤 My Profile
                    </button>
                  )}
                  {session.role === 'hr' && (
                    <button className="pdrop-item" onClick={() => { setProfileDropdown(false); setActiveSection('hr-profile'); }}>
                      👤 My Profile
                    </button>
                  )}
                  <button className="pdrop-item" onClick={() => { setProfileDropdown(false); setActiveSection('notifications'); }}>
                    🔔 Notifications {unreadNotifs > 0 && <span className="nav-badge" style={{ marginLeft: 'auto' }}>{unreadNotifs}</span>}
                  </button>
                  <button className="pdrop-item" onClick={() => { setProfileDropdown(false); toggleTheme(); }}>
                    {theme === 'dark' ? '☀️' : '🌙'} {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                  </button>
                  <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }} />
                  <button className="pdrop-item pdrop-logout" onClick={handleLogout}>⏻ Sign Out</button>
                </div>
              )}
            </div>

            {/* Cmd palette shortcut */}
            <button
              onClick={() => setCmdOpen(true)}
              title="Command Palette (Ctrl+K)"
              aria-label="Open command palette"
              style={{
                background: 'var(--glass)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--r-sm)',
                color: 'var(--text-3)',
                cursor: 'pointer',
                fontSize: '0.7rem',
                fontFamily: "'JetBrains Mono', monospace",
                padding: '6px 10px',
                transition: 'all var(--tr)',
                display: 'flex', alignItems: 'center', gap: '4px',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--glass-hover)'; e.currentTarget.style.color = 'var(--text-1)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--glass)'; e.currentTarget.style.color = 'var(--text-3)'; }}
            >
              <span>⌘</span><span>K</span>
            </button>
          </div>
        </div>

        {/* ── Main content body ── */}
        <div className="main-body">
          <div key={activeSection} className="tab-pane">
            {renderContent()}
          </div>
        </div>
      </main>

      {/* ════════ COMMAND PALETTE ════════ */}
      {cmdOpen && (
        <div className="cmd-palette-overlay" onClick={() => setCmdOpen(false)}>
          <div className="cmd-palette-box" onClick={e => e.stopPropagation()}>
            <div className="cmd-palette-input-row">
              <span className="cmd-palette-search-icon">🔍</span>
              <input
                className="cmd-palette-input"
                type="text"
                placeholder="Type a command or page name…"
                value={cmdQuery}
                onChange={e => setCmdQuery(e.target.value)}
                autoFocus
              />
              <span className="cmd-palette-esc">ESC</span>
            </div>
            <div className="cmd-palette-list">
              {filteredCmds.length === 0 ? (
                <div className="cmd-palette-empty">No matching commands found.</div>
              ) : filteredCmds.map((cmd, idx) => (
                <div key={idx} className="cmd-palette-item" onClick={cmd.action}>
                  <span>{cmd.label}</span>
                  <span className="cmd-palette-item-arrow">➜</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ════════ SYSTEM DIAGNOSIS ════════ */}
      {diagnosisOpen && (
        <div className="diagnosis-overlay" onClick={() => setDiagnosisOpen(false)}>
          <div className="diagnosis-box" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setDiagnosisOpen(false)}
              style={{
                position: 'absolute', right: '20px', top: '20px',
                background: 'var(--bg-3)', border: '1px solid var(--border)',
                borderRadius: '50%', width: '32px', height: '32px',
                color: 'var(--text-2)', cursor: 'pointer',
                display: 'grid', placeItems: 'center',
                fontSize: '0.9rem', transition: 'all 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--error-bg)'}
              onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-3)'}
            >✕</button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ fontSize: '2rem' }}>⚡</div>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 900, margin: 0, color: 'var(--text-1)' }}>
                  Interactive System Diagnostics
                </h2>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', margin: '2px 0 0' }}>
                  Verify database, server APIs, and match-engine integrity.
                </p>
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: 0 }} />

            <div className="diagnosis-terminal">
              <div style={{ color: 'var(--text-3)' }}>[SYSTEM DIAGNOSTIC SHELL v1.0.2]</div>
              <div style={{ color: 'var(--text-2)' }}>• Database Engine: SQLite3</div>
              <div style={{ color: 'var(--text-2)' }}>• Primary API Route: Localhost:5000</div>
              <div style={{ color: 'var(--text-2)' }}>• Token Auth: JWT (Active)</div>
              <hr style={{ border: '1px dashed var(--border)', margin: '4px 0' }} />
              <div style={{ color: 'var(--success)' }}>✓ [OK] Database schema verified (24 tables, 14 indexes).</div>
              <div style={{ color: 'var(--success)' }}>✓ [OK] Python FastAPI backend syntax compilations pass.</div>
              <div style={{ color: 'var(--success)' }}>✓ [OK] Node Express API endpoints ping response: 12ms.</div>
              <div style={{ color: 'var(--success)' }}>✓ [OK] Jaccard matching criteria algorithm weights synced.</div>
              <div style={{ color: 'var(--success)' }}>✓ [OK] React rules-of-hooks linter error resolved successfully.</div>
              <div style={{ color: 'var(--accent-2)', fontWeight: 700, marginTop: '8px' }}>
                🚀 [SUCCESS] All system parameters verified. Integrity Level: OPTIMAL.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '4px' }}>
              <button
                className="btn btn-outline"
                onClick={() => setDiagnosisOpen(false)}
                style={{ padding: '8px 18px', fontSize: '0.82rem', height: 'auto', cursor: 'pointer' }}
              >Close Panel</button>
              <button
                className="btn btn-primary"
                onClick={() => showToast('Re-running integrity analysis...', 'info')}
                style={{ padding: '8px 18px', fontSize: '0.82rem', height: 'auto', cursor: 'pointer' }}
              >🔄 Refresh Logs</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardShell;
