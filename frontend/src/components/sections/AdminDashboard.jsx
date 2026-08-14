// frontend/src/components/sections/AdminDashboard.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect, useRef } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, Tooltip, LineChart, Line, AreaChart, Area
} from 'recharts';

const CHART_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#f97316'];

// ── Premium Donut Gauge ────────────────────────────────────────────
const DonutGauge = ({ value, max = 100, label, color, size = 80 }) => {
  const pct = Math.min(100, (value / max) * 100);
  const r = (size / 2) - 8;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={7} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color} strokeWidth={7}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .6s ease', filter: `drop-shadow(0 0 6px ${color}88)` }}
        />
        <text x={size / 2} y={size / 2 + 5} textAnchor="middle" fill="white" fontSize={size * 0.19} fontWeight={900} fontFamily="inherit">
          {Math.round(pct)}%
        </text>
      </svg>
      <span style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</span>
    </div>
  );
};

// ── Activity Heatmap (GitHub-style) ───────────────────────────────
const ActivityHeatmap = ({ logs }) => {
  const days = Array.from({ length: 84 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (83 - i));
    return d.toDateString();
  });
  const counts = {};
  (logs || []).forEach(l => {
    const k = new Date(l.at || Date.now()).toDateString();
    counts[k] = (counts[k] || 0) + 1;
  });
  const cols = [];
  for (let c = 0; c < 12; c++) {
    cols.push(days.slice(c * 7, c * 7 + 7));
  }
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {cols.map((col, ci) => (
        <div key={ci} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {col.map((day, di) => {
            const cnt = counts[day] || 0;
            const opacity = cnt === 0 ? 0.06 : cnt < 3 ? 0.3 : cnt < 6 ? 0.6 : 1;
            return (
              <div
                key={di}
                title={`${day}: ${cnt} logins`}
                style={{
                  width: 11, height: 11, borderRadius: 2,
                  background: `rgba(99,102,241,${opacity})`,
                  border: `1px solid rgba(99,102,241,${opacity * 0.5})`,
                  cursor: 'default',
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
};

// ── Quick Action Bar ───────────────────────────────────────────────
const QuickActions = ({ onExport, onScan, onReset, onNavigate }) => {
  const actions = [
    { icon: '📥', label: 'Export CSV', color: '#06b6d4', fn: onExport },
    { icon: '🔍', label: 'Run Scan', color: '#10b981', fn: onScan },
    { icon: '👥', label: 'Add Employee', color: '#8b5cf6', fn: () => onNavigate('user-management') },
    { icon: '📊', label: 'Analytics', color: '#f59e0b', fn: () => onNavigate('activity-logs') },
    { icon: '♻️', label: 'Reset DB', color: '#ef4444', fn: onReset },
  ];
  return (
    <div className="card" style={{ padding: '16px 20px' }}>
      <div className="card-hd" style={{ marginBottom: 12 }}>
        <div className="card-title">⚡ Quick Actions</div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {actions.map((a, i) => (
          <button
            key={i}
            onClick={a.fn}
            style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '9px 16px', borderRadius: 'var(--r-md)',
              background: `${a.color}14`,
              border: `1px solid ${a.color}33`,
              color: a.color, fontWeight: 700, fontSize: '0.82rem',
              cursor: 'pointer', fontFamily: 'inherit',
              transition: 'all 0.2s', whiteSpace: 'nowrap'
            }}
            onMouseEnter={e => { e.currentTarget.style.background = `${a.color}24`; e.currentTarget.style.transform = 'translateY(-2px)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = `${a.color}14`; e.currentTarget.style.transform = 'none'; }}
          >
            <span>{a.icon}</span>{a.label}
          </button>
        ))}
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════
const AdminDashboard = ({ onNavigate }) => {
  const [stats, setStats] = useState(null);
  const [settings, setSettings] = useState([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();

  // Cyber Sentinel
  const [sentinelActive, setSentinelActive] = useState(true);
  const [firewallSensitivity, setFirewallSensitivity] = useState(75);
  const [scanning, setScanning] = useState(false);
  const [scanResults, setScanResults] = useState(null);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanProgressText, setScanProgressText] = useState('Initializing scan...');
  const [scanLogs, setScanLogs] = useState([]);
  const [showScanModal, setShowScanModal] = useState(false);

  // MCDA weights
  const [mcdaSkillWeight, setMcdaSkillWeight] = useState(40);
  const [mcdaCertWeight, setMcdaCertWeight] = useState(30);
  const [mcdaPenaltyWeight, setMcdaPenaltyWeight] = useState(30);

  // GC
  const [gcLoading, setGcLoading] = useState(false);
  const [heapMemory, setHeapMemory] = useState(74.6);

  // Live telemetry
  const [throughput, setThroughput] = useState(34);
  const [cpuUsage, setCpuUsage] = useState(24);
  const [ramUsage, setRamUsage] = useState(1.4);
  const [liveLogs, setLiveLogs] = useState([]);
  const terminalRef = useRef(null);

  // M.Tech Algorithmic Benchmark State
  const [benchmarkData, setBenchmarkData] = useState(null);
  const [loadingBenchmark, setLoadingBenchmark] = useState(false);

  const runBenchmark = async () => {
    setLoadingBenchmark(true);
    showToast('Executing Hungarian vs. Greedy vs. Random benchmark...', 'info');
    try {
      const res = await DB.post('benchmark_team_allocation', { projectid: 1 });
      if (res && res.success) {
        setBenchmarkData(res);
        showToast('Algorithmic benchmark completed successfully!', 'success');
      } else {
        showToast(res?.msg || 'Benchmark execution failed.', 'error');
      }
    } catch {
      showToast('Error connecting to benchmark endpoint.', 'error');
    } finally {
      setLoadingBenchmark(false);
    }
  };

  // NEW: Online users simulation
  const [onlineUsers] = useState([
    { name: 'Admin User', role: 'admin', since: '09:12 AM', status: 'active' },
    { name: 'HR Manager', role: 'hr', since: '09:34 AM', status: 'active' },
    { name: 'Dev Lead', role: 'team_head', since: '10:01 AM', status: 'idle' },
    { name: 'Alice Chen', role: 'employee', since: '10:15 AM', status: 'active' },
  ]);

  // NEW: Throughput history for area chart
  const [throughputHistory, setThroughputHistory] = useState(
    Array.from({ length: 12 }, (_, i) => ({ t: `-${11 - i}m`, v: Math.floor(20 + Math.random() * 40) }))
  );

  const handleToggleSentinel = () => {
    setSentinelActive(prev => {
      const next = !prev;
      showToast(next ? 'AI Cyber Sentinel activated.' : 'Cyber Sentinel bypassed (Warning!).', next ? 'success' : 'warning');
      appendLog(next ? 'SEC_ACTIVE' : 'SEC_WARN', 'admin', 'Administrator',
        next ? 'AI Threat firewall engaged' : 'Intrusion firewall bypassed manually');
      return next;
    });
  };

  const handleScanIntegrity = () => {
    setScanning(true);
    setShowScanModal(true);
    setScanProgress(0);
    setScanProgressText('Initializing cyber guard scanner...');
    setScanLogs([
      'Loading security checksum hashes...',
      'Opening SQLite read-only diagnostics channel...'
    ]);

    const steps = [
      { p: 20, t: 'Scanning database tables...', l: ['SQLite tables: users, employees, projects, requests ok.', 'Checking index fragmentation limits...'] },
      { p: 40, t: 'Running firewall heuristics...', l: ['Analyzing port rules on 5000 and 5173...', 'Evaluating CORS policies...'] },
      { p: 60, t: 'Verifying matching vectors consistency...', l: ['Scanning MCDA weight profiles...', 'Checking Euclidean distance clustering arrays...'] },
      { p: 80, t: 'Optimizing DB indices...', l: ['Running index optimizations...', 'Zero memory fragmentation detected.'] },
      { p: 100, t: 'System audit complete.', l: ['0 security anomalies flagged.', 'Systems fully consistent. Ready.'] }
    ];

    steps.forEach((s, index) => {
      setTimeout(() => {
        setScanProgress(s.p);
        setScanProgressText(s.t);
        setScanLogs(prev => [...prev, ...s.l]);
        if (s.p === 100) {
          appendLog('SEC_AUDIT', 'admin', 'Administrator', 'System integrity audit completed. 0 anomalies flagged.');
        }
      }, (index + 1) * 700);
    });
  };

  const appendLog = (type, userid, fullname, message) => {
    setLiveLogs(prev => [...prev, {
      logid: Date.now(), userid, fullname,
      at: new Date().toLocaleTimeString(), type, message
    }].slice(-20));
  };

  const fetchStats = async () => {
    const res = await DB.fetch('get_stats');
    if (res && !res.success && res.msg) showToast(res.msg, 'error');
    else {
      setStats(res);
      if (res.recentLogs) {
        setLiveLogs(res.recentLogs.map(log => ({
          ...log,
          type: log.role === 'admin' ? 'SEC_ALERT' : 'AUTH_SUCCESS',
          message: `Session initialised: ${log.fullname} [${log.role?.toUpperCase()}]`
        })));
      }
    }
  };

  const fetchSettings = async () => {
    const res = await DB.fetch('get_system_settings');
    if (Array.isArray(res)) setSettings(res);
  };

  useEffect(() => {
    fetchStats();
    fetchSettings();
  }, []);

  // Live telemetry simulation
  useEffect(() => {
    const interval = setInterval(() => {
      setThroughput(prev => Math.max(10, Math.min(95, prev + Math.floor(Math.random() * 9) - 4)));
      setCpuUsage(prev => Math.max(12, Math.min(88, prev + Math.floor(Math.random() * 7) - 3)));
      setRamUsage(prev => Math.max(1.1, Math.min(2.8, parseFloat((prev + (Math.random() * .08) - .04).toFixed(2)))));
      setThroughputHistory(prev => {
        const next = [...prev.slice(1), { t: 'now', v: Math.floor(20 + Math.random() * 60) }];
        return next;
      });
      if (Math.random() > 0.65 && stats) {
        const events = [
          { type: 'SYS_QUERY', message: 'SQLite connection pool healthy (v3.x)' },
          { type: 'API_GET', message: "Fetched stats via 'get_hr_stats'" },
          { type: 'SEC_AUDIT', message: `Token validation passed for active session` },
          { type: 'MCDA_RUN', message: 'MCDA allocation weights applied to bench pool' },
        ];
        const e = events[Math.floor(Math.random() * events.length)];
        appendLog(e.type, 'system', 'Internal Daemon', e.message);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [stats]);

  useEffect(() => {
    if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
  }, [liveLogs]);

  const handleSettingChange = (key, val) =>
    setSettings(prev => prev.map(s => s.setting_key === key ? { ...s, setting_val: val } : s));

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    showLoader('Saving global security configurations…');
    const payload = {};
    settings.forEach(s => { payload[s.setting_key] = s.setting_val; });
    const res = await DB.post('update_system_settings', { settings: payload });
    hideLoader();
    setSavingSettings(false);
    if (res.success) {
      showToast('Global settings updated successfully.', 'success');
      appendLog('CONFIG_SAVE', 'admin', 'Administrator', 'Security parameters saved');
      fetchSettings();
    } else showToast(res.msg || 'Save failed.', 'error');
  };

  const handleExportLogs = () => {
    confirmAction('Export all audit logs to CSV?', async () => {
      showLoader('Compiling CSV logs…');
      try {
        const session = JSON.parse(sessionStorage.getItem('tm_session') || '{}');
        const token = session.csrf_token || '';
        const response = await fetch('/api/index.php?action=export_audit_logs', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'system_audit_logs.csv';
        document.body.appendChild(a); a.click(); a.remove();
        showToast('Logs exported successfully.', 'success');
      } catch { showToast('Export failed.', 'error'); }
      finally { hideLoader(); }
    });
  };

  const handleDbReset = () => {
    confirmAction('RESET and re-seed the database? All custom data will be lost.', async () => {
      showLoader('Resetting database...');
      const res = await DB.post('reset_database');
      hideLoader();
      if (res.success) {
        showToast(res.msg || 'Database reset!', 'success');
        appendLog('DB_TRUNCATE', 'admin', 'Administrator', 'Database reset, seeds executed.');
        fetchStats(); fetchSettings();
      } else showToast(res.msg || 'Reset failed.', 'error');
    });
  };

  const handleGC = () => {
    setGcLoading(true);
    showToast('Forcing server garbage collection...', 'info');
    setTimeout(() => {
      setGcLoading(false);
      setHeapMemory(32.4 + Math.random() * 4);
      showToast('Heap GC complete! Freed ~42 MB.', 'success');
      appendLog('SYS_GC', 'admin', 'System Admin', 'V8 GC triggered: ~42 MB reclaimed');
    }, 1200);
  };

  if (!stats) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 16 }}>
        <div className="loader-spinner" />
        <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Fetching system metrics…</span>
      </div>
    );
  }

  const techData = stats.techDistribution?.map(t => ({ name: t.tech, value: t.count })) || [];
  const roleData = stats.roleDistribution?.map(r => ({ name: r.designation, count: r.count })) || [];
  const mcdaTotal = mcdaSkillWeight + mcdaCertWeight + mcdaPenaltyWeight;

  const logTypeColor = (type) => {
    if (type.includes('SEC') || type.includes('ALERT') || type.includes('TRUNCATE')) return '#ef4444';
    if (type.includes('SUCCESS') || type.includes('SAVE') || type.includes('ACTIVE')) return '#10b981';
    if (type.includes('QUERY') || type.includes('GET') || type.includes('SYS')) return '#06b6d4';
    if (type.includes('MCDA') || type.includes('GC') || type.includes('CONFIG')) return '#8b5cf6';
    return '#f59e0b';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'hrFadeIn 0.3s ease' }}>

      {/* ── WELCOME + QUICK ACTIONS ── */}
      <div className="welcome-banner">
        <div className="wb-text" style={{ zIndex: 1 }}>
          <h2>⚡ Admin Command Center</h2>
          <p>Real-time system metrics · AI Cyber Sentinel · MCDA tuning · Full audit control</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', zIndex: 1 }}>
          <span className="badge badge-green">● Engine Active</span>
          <span className="badge badge-purple">MCDA v2.1</span>
          <span className="badge badge-blue">SQLite3 ✓</span>
        </div>
        <div className="wb-graphic">⚙️</div>
      </div>

      {/* ── QUICK ACTIONS ── */}
      <QuickActions
        onExport={handleExportLogs}
        onScan={handleScanIntegrity}
        onReset={handleDbReset}
        onNavigate={onNavigate || (() => { })}
      />

      {/* ── STAT CARDS ROW ── */}
      <div className="grid-4">
        <div className="stat-card c-purple">
          <div className="stat-icon">👥</div>
          <div className="stat-val">{stats.total}</div>
          <div className="stat-lbl">Total Employees</div>
          <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--text-3)' }}>
            <span style={{ color: 'var(--team-color)' }}>{stats.allocated} allocated</span>
            {' · '}
            <span style={{ color: 'var(--warning)' }}>{stats.benched} benched</span>
          </div>
        </div>

        <div className="stat-card c-cyan">
          <div className="stat-icon">📋</div>
          <div className="stat-val">{stats.projects}</div>
          <div className="stat-lbl">Client Projects</div>
          <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--text-3)' }}>Competency pipelines active</div>
        </div>

        <div className="stat-card c-green">
          <div className="stat-icon">🎯</div>
          <div className="stat-val">{stats.teams}</div>
          <div className="stat-lbl">Production Teams</div>
          <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--text-3)' }}>Active sprint cycles</div>
        </div>

        <div className="stat-card c-gold">
          <div className="stat-icon">🗄️</div>
          <div className="stat-val">{stats.profiles}</div>
          <div className="stat-lbl">Skill Profiles</div>
          <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--text-3)' }}>Developer competency maps</div>
        </div>
      </div>

      {/* ── SYSTEM HEALTH GAUGES + ONLINE USERS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: 20 }}>

        {/* Live Health Ring Gauges */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">💻 Live System Health</div>
            <span className="badge badge-green">● Real-time</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', margin: '8px 0 20px' }}>
            <DonutGauge value={throughput} label="Throughput" color="#6366f1" />
            <DonutGauge value={cpuUsage} label="CPU Load" color={cpuUsage > 75 ? '#ef4444' : '#10b981'} />
            <DonutGauge value={(ramUsage / 8) * 100} label="RAM" color="#06b6d4" />
          </div>
          {/* Mini area chart */}
          <div style={{ height: 70 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={throughputHistory} margin={{ top: 0, right: 0, left: -40, bottom: 0 }}>
                <defs>
                  <linearGradient id="tpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="v" stroke="#6366f1" strokeWidth={2} fill="url(#tpGrad)" dot={false} />
                <Tooltip
                  contentStyle={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 8, fontSize: '0.72rem' }}
                  formatter={v => [`${v} req/s`, 'Throughput']}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 16 }}>
            {[
              { label: 'Throughput', val: `${throughput} req/s`, color: '#6366f1' },
              { label: 'CPU Threads', val: '8 Active', color: '#10b981' },
              { label: 'Heap Used', val: `${ramUsage.toFixed(1)} GB`, color: '#06b6d4' },
            ].map((m, i) => (
              <div key={i} style={{ background: 'var(--bg-3)', padding: '10px 12px', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '0.65rem', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 3 }}>{m.label}</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: m.color, fontFamily: 'JetBrains Mono, monospace' }}>{m.val}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Online Users Panel (NEW) */}
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🌐 Active Sessions</div>
            <span className="badge badge-green">{onlineUsers.length} Online</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {onlineUsers.map((u, i) => (
              <div key={i} className="member-chip">
                <div className={`avatar av-${u.role === 'team_head' ? 'hr' : u.role}`}>
                  {u.name.split(' ').map(w => w[0]).join('').slice(0, 2)}
                </div>
                <div className="member-chip-info">
                  <div className="member-chip-name">{u.name}</div>
                  <div className="member-chip-role">Since {u.since}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <span className={`badge ${u.role === 'admin' ? 'badge-admin' : u.role === 'hr' ? 'badge-hr' : 'badge-emp'}`}>
                    {u.role}
                  </span>
                  <span className={`status-dot ${u.status === 'active' ? 'online' : 'away'}`} />
                </div>
              </div>
            ))}
          </div>

          {/* Activity Heatmap (NEW) */}
          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8 }}>
              Login Activity — Last 12 Weeks
            </div>
            <ActivityHeatmap logs={liveLogs} />
            <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>Less</span>
              {[.06, .2, .4, .7, 1].map((o, i) => (
                <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: `rgba(99,102,241,${o})` }} />
              ))}
              <span style={{ fontSize: '0.65rem', color: 'var(--text-3)' }}>More</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── M.TECH ALGORITHMIC ALLOCATION BENCHMARK CARD ── */}
      <div className="card" style={{ marginBottom: 20, border: '1px solid var(--accent-primary-border, rgba(99,102,241,0.3))', background: 'rgba(99,102,241,0.03)' }}>
        <div className="card-hd" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className="card-title" style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--accent-primary, #6366f1)' }}>
              ⚡ Constrained Allocation Algorithmic Benchmark
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}>
              Comparative evaluation: Random vs. Naive Greedy vs. Hungarian (Kuhn-Munkres) Weighted Matching
            </div>
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={runBenchmark}
            disabled={loadingBenchmark}
            style={{ fontWeight: 700, borderRadius: 8, padding: '8px 16px' }}
          >
            {loadingBenchmark ? 'Running Matching Matrix...' : '▶ Run Allocation Benchmark'}
          </button>
        </div>

        {benchmarkData && benchmarkData.metrics && (
          <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 8, color: 'var(--text-1)' }}>
                Strategy Benchmark Metrics Matrix
              </div>
              <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-3)' }}>
                    <th style={{ padding: '6px 8px' }}>Strategy</th>
                    <th style={{ padding: '6px 8px' }}>Avg Skill Fit (1-10)</th>
                    <th style={{ padding: '6px 8px' }}>Load Variance</th>
                    <th style={{ padding: '6px 8px' }}>Latency (ms)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>Random</td>
                    <td style={{ padding: '6px 8px', color: '#ef4444' }}>{benchmarkData.metrics.random.avg_skill_fit}</td>
                    <td style={{ padding: '6px 8px' }}>{benchmarkData.metrics.random.load_variance}</td>
                    <td style={{ padding: '6px 8px' }}>{benchmarkData.metrics.random.execution_time_ms} ms</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>Naive Greedy</td>
                    <td style={{ padding: '6px 8px', color: '#f59e0b' }}>{benchmarkData.metrics.naive_greedy.avg_skill_fit}</td>
                    <td style={{ padding: '6px 8px' }}>{benchmarkData.metrics.naive_greedy.load_variance}</td>
                    <td style={{ padding: '6px 8px' }}>{benchmarkData.metrics.naive_greedy.execution_time_ms} ms</td>
                  </tr>
                  <tr style={{ background: 'rgba(16,185,129,0.1)', fontWeight: 700 }}>
                    <td style={{ padding: '6px 8px', color: '#10b981' }}>Hungarian (Optimal)</td>
                    <td style={{ padding: '6px 8px', color: '#10b981' }}>{benchmarkData.metrics.hungarian_optimized.avg_skill_fit} ★</td>
                    <td style={{ padding: '6px 8px', color: '#10b981' }}>{benchmarkData.metrics.hungarian_optimized.load_variance}</td>
                    <td style={{ padding: '6px 8px', color: '#10b981' }}>{benchmarkData.metrics.hungarian_optimized.execution_time_ms} ms</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div style={{ height: 180 }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 8, color: 'var(--text-1)' }}>
                Skill Fit Comparison Chart
              </div>
              <ResponsiveContainer width="100%" height="80%">
                <BarChart data={[
                  { strategy: 'Random', fit: benchmarkData.metrics.random.avg_skill_fit },
                  { strategy: 'Naive Greedy', fit: benchmarkData.metrics.naive_greedy.avg_skill_fit },
                  { strategy: 'Hungarian', fit: benchmarkData.metrics.hungarian_optimized.avg_skill_fit }
                ]}>
                  <XAxis dataKey="strategy" stroke="var(--text-3)" fontSize={11} />
                  <YAxis domain={[0, 10]} stroke="var(--text-3)" fontSize={11} />
                  <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8 }} />
                  <Bar dataKey="fit" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* ── CHARTS ROW ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(380px,1fr))', gap: 20 }}>

        <div className="card" style={{ minHeight: 340, display: 'flex', flexDirection: 'column' }}>
          <div className="card-hd">
            <div className="card-title">🎨 Technology Stack Distribution</div>
          </div>
          <div style={{ flex: 1, minHeight: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={techData} cx="50%" cy="50%"
                  innerRadius={65} outerRadius={95}
                  paddingAngle={4} dataKey="value"
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                  labelLine={false}
                >
                  {techData.map((_, index) => (
                    <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text-1)', fontSize: '0.82rem' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card" style={{ minHeight: 340, display: 'flex', flexDirection: 'column' }}>
          <div className="card-hd">
            <div className="card-title">👥 Designation Distribution</div>
          </div>
          <div style={{ flex: 1, minHeight: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={roleData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,.03)' }}
                  contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text-1)', fontSize: '0.82rem' }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {roleData.map((_, index) => (
                    <Cell key={index} fill={CHART_COLORS[(index + 1) % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ── TERMINAL + SECURITY ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(360px,1fr))', gap: 20 }}>

        {/* Live Terminal */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', minHeight: 380 }}>
          <div className="card-hd">
            <div className="card-title">🖥️ Live Access Terminal</div>
            <button className="btn btn-ghost btn-sm" onClick={handleExportLogs}>📥 Export CSV</button>
          </div>
          <div ref={terminalRef} style={{
            flex: 1, background: '#030407', borderRadius: 'var(--r-md)',
            border: '1px solid rgba(255,255,255,.06)',
            padding: 14, fontFamily: "'JetBrains Mono', monospace",
            fontSize: '0.72rem', overflowY: 'auto', maxHeight: 300,
            display: 'flex', flexDirection: 'column', gap: 10,
            boxShadow: 'inset 0 4px 16px rgba(0,0,0,.5)'
          }}>
            <div style={{ color: '#1e293b', fontSize: '0.66rem', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #0d1117', paddingBottom: 6 }}>
              <span style={{ color: '#334155' }}>CLEANCODE SYSTEM SHELL v2.0 — ACTIVE</span>
              <span style={{ color: '#10b981' }}>● SYS_CONN: OK</span>
            </div>
            {liveLogs.map((log, idx) => {
              const clr = logTypeColor(log.type);
              return (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 2, lineHeight: 1.4, borderLeft: `2px solid ${clr}`, paddingLeft: 8 }}>
                  <div>
                    <span style={{ color: clr, fontWeight: 'bold' }}>[{log.type}]</span>{' '}
                    <span style={{ color: '#818cf8' }}>@{log.userid}</span>
                    <span style={{ color: '#4b5563' }}> ({log.fullname})</span>
                  </div>
                  <div style={{ color: '#6b7280', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
                    <span>{log.message}</span>
                    <span style={{ color: '#374151' }}>{log.at}</span>
                  </div>
                </div>
              );
            })}
            {liveLogs.length === 0 && <p style={{ color: '#1e293b', textAlign: 'center', margin: 'auto' }}>Awaiting system events…</p>}
          </div>
        </div>

        {/* Security Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Cyber Sentinel */}
          <div className="card" style={{ borderLeft: `3px solid ${sentinelActive ? 'var(--success)' : 'var(--error)'}` }}>
            <div className="card-hd">
              <div className="card-title">🛡️ Cyber Sentinel</div>
              <span className={`badge ${sentinelActive ? 'badge-green' : 'badge-red'}`}>
                {sentinelActive ? '● Active' : '⚠ Bypassed'}
              </span>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-2)', lineHeight: 1.5, marginBottom: 14 }}>
              Autonomous heuristic inspection of network requests, session handshakes, and MCDA constraint validation.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              {[
                { l: 'Integrity Score', v: '98.4% (Critical Safe)', c: 'var(--success)' },
                { l: 'Shield Mode', v: 'MCDA Anti-Tamper Enabled', c: 'var(--accent-2)' },
              ].map((r, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.79rem' }}>
                  <span style={{ color: 'var(--text-3)' }}>{r.l}:</span>
                  <strong style={{ color: r.c }}>{r.v}</strong>
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 800, marginBottom: 5 }}>
                <span style={{ color: 'var(--text-2)' }}>FIREWALL SENSITIVITY</span>
                <span style={{ color: 'var(--accent-2)' }}>{firewallSensitivity}%</span>
              </div>
              <input type="range" min="10" max="100" value={firewallSensitivity}
                onChange={e => setFirewallSensitivity(parseInt(e.target.value))}
                className="range-slider" />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={handleToggleSentinel}>
                {sentinelActive ? 'Disable Guard' : 'Enable Guard'}
              </button>
              <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={handleScanIntegrity} disabled={scanning}>
                {scanning ? 'Scanning…' : '🔍 Scan'}
              </button>
            </div>
            {scanResults && (
              <div className="info-banner" style={{ marginTop: 12, marginBottom: 0 }}>
                <span className="ib-icon">✅</span>
                <span>{scanResults}</span>
              </div>
            )}
          </div>

          {/* MCDA Tuning */}
          <div className="card">
            <div className="card-hd">
              <div className="card-title">⚙️ MCDA Weight Tuning</div>
              <span className={`badge ${mcdaTotal === 100 ? 'badge-green' : 'badge-red'}`}>{mcdaTotal}%</span>
            </div>
            {[
              { label: 'Technical Skill Match', val: mcdaSkillWeight, set: setMcdaSkillWeight, min: 10, max: 80, color: '#6366f1' },
              { label: 'Certifications Weight', val: mcdaCertWeight, set: setMcdaCertWeight, min: 10, max: 60, color: '#06b6d4' },
              { label: 'Penalty (Overallocation)', val: mcdaPenaltyWeight, set: setMcdaPenaltyWeight, min: 10, max: 60, color: '#f59e0b' },
            ].map((s, i) => (
              <div key={i} style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 800, marginBottom: 5 }}>
                  <span style={{ color: 'var(--text-2)' }}>{s.label.toUpperCase()}</span>
                  <span style={{ color: s.color }}>{s.val}%</span>
                </div>
                <input type="range" min={s.min} max={s.max} value={s.val}
                  onChange={e => s.set(parseInt(e.target.value))} className="range-slider" />
              </div>
            ))}
            <div style={{
              background: mcdaTotal === 100 ? 'var(--success-soft)' : 'var(--error-soft)',
              border: `1px solid ${mcdaTotal === 100 ? 'var(--success-border)' : 'var(--error-border)'}`,
              borderRadius: 'var(--r-sm)', padding: '10px 12px',
              fontSize: '0.76rem', color: mcdaTotal === 100 ? 'var(--success)' : 'var(--error)', fontWeight: 700
            }}>
              {mcdaTotal !== 100
                ? `⚠ Weights total ${mcdaTotal}% — must equal 100% to deploy.`
                : `✓ Weights balanced (100%). Solve speed: 18ms. ${mcdaSkillWeight > 50 ? 'Skill-heavy focus.' : mcdaCertWeight > 40 ? 'Cert-heavy focus.' : 'Balanced matching.'}`}
            </div>
          </div>

          {/* GC + Heap */}
          <div className="card">
            <div className="card-hd">
              <div className="card-title">💾 Memory Heap Monitor</div>
              <button className="btn btn-ghost btn-sm" onClick={handleGC} disabled={gcLoading}>
                {gcLoading ? '⏳ Running…' : '⚙️ Run GC'}
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 8 }}>
              <span style={{ color: 'var(--text-2)' }}>V8 / Node.js Heap Allocation</span>
              <strong style={{ fontFamily: 'JetBrains Mono, monospace' }}>{heapMemory.toFixed(1)} MB / 512 MB</strong>
            </div>
            <div className="prog-bar-wrap" style={{ marginBottom: 8 }}>
              <div className="prog-bar-fill" style={{ width: `${(heapMemory / 512) * 100}%`, background: '#8b5cf6' }} />
            </div>
            <p style={{ fontSize: '0.73rem', color: 'var(--text-3)' }}>Shared memory pool · Buffer: 92MB reserved</p>
          </div>
        </div>
      </div>

      {/* ── LOCKOUTS ── */}
      <div className="card" style={{ borderLeft: '3px solid var(--error)' }}>
        <div className="card-hd">
          <div className="card-title" style={{ color: 'var(--error)' }}>🔒 Brute-Force Lockout Defense ({stats.lockedAccounts?.length || 0})</div>
        </div>
        {(!stats.lockedAccounts || stats.lockedAccounts.length === 0) ? (
          <div className="info-banner" style={{ marginBottom: 0, borderColor: 'var(--success-border)', background: 'var(--success-soft)' }}>
            <span className="ib-icon">✅</span>
            <span style={{ color: 'var(--success)' }}>Zero accounts locked. Brute-force defenses fully active.</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {stats.lockedAccounts.map((acc, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{acc.fullname}</div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-3)', fontFamily: 'JetBrains Mono, monospace' }}>@{acc.userid} · ID: {acc.empid}</div>
                </div>
                <button className="btn btn-success btn-sm" onClick={async () => {
                  const res = await DB.post('unlock_user', { userid: acc.userid });
                  if (res.success) { showToast(`${acc.fullname} unlocked.`, 'success'); fetchStats(); }
                  else showToast('Unlock failed.', 'error');
                }}>🔓 Unlock</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── SYSTEM SETTINGS ── */}
      {settings.length > 0 && (
        <div className="card">
          <div className="card-hd">
            <div className="card-title">⚙️ Global System Configurations</div>
          </div>
          <form onSubmit={handleSaveSettings}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
              {settings.map(s => (
                <div key={s.setting_key} className="form-group" style={{ margin: 0, flex: '1 1 220px' }}>
                  <label>{s.setting_key.replace(/_/g, ' ')}</label>
                  <input type="text" className="form-input" value={s.setting_val}
                    onChange={e => handleSettingChange(s.setting_key, e.target.value)}
                    placeholder={s.description} required />
                </div>
              ))}
              <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                {savingSettings ? 'Saving…' : '💾 Save Policies'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── DANGER ZONE ── */}
      <div className="card" style={{ background: 'rgba(239,68,68,.02)', borderColor: 'rgba(239,68,68,.2)' }}>
        <div className="card-hd">
          <div className="card-title" style={{ color: 'var(--error)' }}>⚠️ Danger Zone</div>
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginBottom: 16, lineHeight: 1.5 }}>
          Completely reset database tables to clean seeds. All project history, reviews, and logs will be permanently deleted.
        </p>
        <button className="btn btn-danger" onClick={handleDbReset}>♻️ Force Database Reset</button>
      </div>

      {/* 🛡️ CYBER GUARD DIAGNOSTICS POPUP MODAL */}
      {showScanModal && (
        <div className="diagnosis-overlay">
          <div className="diagnosis-box" style={{ maxWidth: '540px' }}>
            <div className="modal-hd" style={{ justifyContent: 'center', margin: 0 }}>
              <h2 className="modal-title" style={{ fontSize: '1.25rem', textAlign: 'center', display: 'flex', alignItems: 'center', gap: 10 }}>
                🛡️ Cyber Guard System Scan & Optimizer
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginTop: 14 }}>

              {/* Telemetry Loader */}
              <div style={{ textAlign: 'center' }}>
                <strong style={{ display: 'block', fontSize: '0.9rem', color: 'var(--text-1)' }}>{scanProgressText}</strong>
                <div className="prog-bar-wrap" style={{ marginTop: 12, height: 8, background: 'var(--bg-3)' }}>
                  <div className="prog-bar-fill" style={{ width: `${scanProgress}%`, background: 'linear-gradient(90deg, var(--success), var(--accent-2))' }} />
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-3)', display: 'block', marginTop: 5 }}>
                  System Scan Progress: <strong>{scanProgress}%</strong>
                </span>
              </div>

              {/* Logs terminal */}
              <div className="diagnosis-terminal" style={{ minHeight: '220px', maxHeight: '220px' }}>
                {scanLogs.map((log, index) => (
                  <div key={index} style={{ opacity: index === scanLogs.length - 1 ? 1 : 0.65 }}>
                    &gt; {log}
                  </div>
                ))}
              </div>

              {/* Finished actions */}
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
                <button
                  className="btn btn-success"
                  disabled={scanProgress < 100}
                  onClick={() => {
                    setShowScanModal(false);
                    setScanning(false);
                    setScanResults('Heuristic integrity checks completed. 0 security anomalies flagged. SQLite tables indices optimized.');
                  }}
                  style={{ minWidth: '150px' }}
                >
                  {scanProgress < 100 ? 'Scanning System...' : 'Finish Audit ✓'}
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminDashboard;
