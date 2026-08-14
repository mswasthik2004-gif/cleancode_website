// frontend/src/pages/LoginPage.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import { DB } from '../utils/api';
import CleanCodeLogo from '../components/CleanCodeLogo';

/* ── Role config ─────────────────────────────────────────────────── */
const roleConfigs = {
  admin: {
    title: 'Admin Control Panel',
    sub: 'Sign in to manage employees, projects, and system settings.',
    accent: '#f59e0b',
    accentSoft: 'rgba(245,158,11,0.12)',
    accentBorder: 'rgba(245,158,11,0.25)',
    btnBg: 'linear-gradient(135deg, #f59e0b, #d97706)',
    btnGlow: 'rgba(245,158,11,0.3)',
    icon: '⚙️',
    role: 'admin',
    theme: 'dark',
  },
  hr: {
    title: 'HR Manager Portal',
    sub: 'Recruit talent, analyse skills, and build high-performance project teams.',
    accent: '#8b5cf6',
    accentSoft: 'rgba(139,92,246,0.12)',
    accentBorder: 'rgba(139,92,246,0.25)',
    btnBg: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
    btnGlow: 'rgba(139,92,246,0.3)',
    icon: '🧩',
    role: 'hr',
    theme: 'dark',
  },
  team_head: {
    title: 'Team Leader Portal',
    sub: 'Analyse project scope, request members, and assign tasks to your team.',
    accent: '#10b981',
    accentSoft: 'rgba(16,185,129,0.12)',
    accentBorder: 'rgba(16,185,129,0.25)',
    btnBg: 'linear-gradient(135deg, #10b981, #047857)',
    btnGlow: 'rgba(16,185,129,0.3)',
    icon: '🏆',
    role: 'team_head',
    theme: 'dark',
  },
  employee: {
    title: 'Employee Dashboard',
    sub: 'Manage your profile, view assigned tasks, and request certificates.',
    accent: '#22d3ee',
    accentSoft: 'rgba(34,211,238,0.12)',
    accentBorder: 'rgba(34,211,238,0.25)',
    btnBg: 'linear-gradient(135deg, #22d3ee, #0369a1)',
    btnGlow: 'rgba(34,211,238,0.3)',
    icon: '💼',
    role: 'employee',
    theme: 'dark',
  },
  team: {
    title: 'Team Workspace',
    sub: 'Collaborate, view task board, and report your project progress.',
    accent: '#4ade80',
    accentSoft: 'rgba(74,222,128,0.12)',
    accentBorder: 'rgba(74,222,128,0.25)',
    btnBg: 'linear-gradient(135deg, #4ade80, #15803d)',
    btnGlow: 'rgba(74,222,128,0.3)',
    icon: '🤝',
    role: 'team',
    theme: 'dark',
  },
  client: {
    title: 'Client Portal Login',
    sub: 'Access your commissioned projects, monitor progress, and review milestones.',
    accent: '#38bdf8',
    accentSoft: 'rgba(56,189,248,0.12)',
    accentBorder: 'rgba(56,189,248,0.25)',
    btnBg: 'linear-gradient(135deg, #38bdf8, #0284c7)',
    btnGlow: 'rgba(56,189,248,0.3)',
    icon: '📁',
    role: 'client',
    theme: 'dark',
  },
};

/* ── Eye SVG icon ────────────────────────────────────────────────── */
const EyeIcon = ({ open }) => open ? (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
  </svg>
) : (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const LoginPage = () => {
  const { role } = useParams();
  const navigate = useNavigate();
  const { session, login } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();

  const [userid, setUserid] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [shakeCard, setShakeCard] = useState(false);

  const [view, setView] = useState('login');
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const config = roleConfigs[role] || roleConfigs.employee;

  // Sync theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', config.theme);
    document.title = `${config.title} — Cleancode Club`;
    return () => { document.title = 'Cleancode Club — Competency Portal'; };
  }, [config.theme, config.title]);

  // Redirect if logged in
  useEffect(() => {
    if (session && session.role === role) navigate('/dashboard');
  }, [session, role, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!userid || !password) {
      setErrorMsg('Please enter your User ID and password.');
      triggerShake();
      return;
    }
    showLoader('Authenticating…');
    const res = await DB.post('login', { userid, password });
    hideLoader();
    if (res.success && res.session) {
      const isEmployeeOrHead = (res.session.role === 'employee' || res.session.role === 'team_head') && (role === 'employee' || role === 'team_head');
      if (res.session.role !== role && !isEmployeeOrHead) {
        const portalName = {
          admin: 'Control Panel', hr: 'HR Portal', team_head: 'Team Leader Portal',
          employee: 'Employee Dashboard', team: 'Team Workspace',
        }[res.session.role] || res.session.role;
        setErrorMsg(`Access denied: This portal is for ${config.title} only. Please use the ${portalName} portal.`);
        triggerShake();
        return;
      }
      login(res.session);
      showToast('Logged in successfully.', 'success');
      navigate('/dashboard');
    } else {
      setErrorMsg(res.msg || 'Invalid credentials. Please try again.');
      triggerShake();
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email) { setErrorMsg('Please enter your email address.'); return; }
    showLoader('Requesting reset token...');
    const res = await DB.post('forgot_password', { email });
    hideLoader();
    if (res.success) {
      showToast('Reset token generated.', 'success');
      alert(`For testing purposes, the password reset token is:\n\n${res.token}\n\nPlease copy this token.`);
      setResetToken(res.token || '');
      setView('reset');
    } else {
      setErrorMsg(res.msg || 'Request failed.');
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!resetToken || !newPassword) { setErrorMsg('Please enter the token and a new password.'); return; }
    showLoader('Resetting password...');
    const res = await DB.post('reset_password_with_token', { token: resetToken, newPassword });
    hideLoader();
    if (res.success) {
      showToast('Password reset successfully. You can now login.', 'success');
      setView('login');
      setPassword(''); setNewPassword(''); setResetToken('');
    } else {
      setErrorMsg(res.msg || 'Reset failed.');
    }
  };

  const triggerShake = () => {
    setShakeCard(true);
    setTimeout(() => setShakeCard(false), 500);
  };

  return (
    <div className="login-screen-wrap" style={{ background: 'var(--bg-0)' }}>

      {/* Animated mesh background */}
      <div className="login-mesh-bg" />
      <div className="login-grid-overlay" />

      {/* Floating Particle Dots */}
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        {[...Array(8)].map((_, idx) => (
          <div key={idx} style={{
            position: 'absolute',
            width: 6, height: 6,
            background: config.accent,
            borderRadius: '50%',
            opacity: 0.15,
            top: `${Math.random() * 80 + 10}%`,
            left: `${Math.random() * 80 + 10}%`,
            animation: 'blobFloat 6s ease-in-out infinite',
            animationDelay: `${idx * 0.8}s`
          }} />
        ))}
      </div>

      <div className="login-card-wrap">
        <div style={{ textAlign: 'center', marginBottom: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <CleanCodeLogo size={54} />
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ffffff', margin: 0, letterSpacing: '-0.02em' }}>CleanCode</h2>
          <button
            className="login-back"
            onClick={() => navigate('/')}
            style={{ position: 'static', display: 'inline-flex', marginTop: '4px' }}
          >
            ← Back to Portal
          </button>
        </div>

        {/* Login Card */}
        <div
          className={`login-card ${shakeCard ? 'shake' : ''}`}
          style={{
            borderColor: config.accentBorder,
            boxShadow: `0 32px 80px rgba(0,0,0,0.45), 0 0 60px ${config.accentSoft}`,
          }}
        >
          {/* Role icon + title */}
          <div style={{ textAlign: 'center', marginBottom: '28px' }}>
            <div style={{
              width: '60px', height: '60px', borderRadius: '18px',
              background: `linear-gradient(135deg, ${config.accentSoft}, ${config.accentBorder})`,
              border: `1px solid ${config.accentBorder}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.8rem', margin: '0 auto 16px',
              boxShadow: `0 8px 24px ${config.accentSoft}`
            }}>
              {config.icon}
            </div>

            <h1 className="login-title" style={{ margin: '0 0 6px' }}>{config.title}</h1>
            <p className="login-sub" style={{ margin: 0 }}>{config.sub}</p>
          </div>

          {/* Error message */}
          {errorMsg && (
            <div className="login-err visible" role="alert" style={{ marginBottom: '16px' }}>
              {errorMsg}
            </div>
          )}

          {/* LOGIN FORM */}
          {view === 'login' && (
            <form id="login-form" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label htmlFor="login-userid">User ID</label>
                <input
                  type="text"
                  id="login-userid"
                  className="form-input"
                  placeholder={`e.g. ${role}01`}
                  value={userid}
                  onChange={e => setUserid(e.target.value)}
                  autoComplete="username"
                />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label htmlFor="login-password">Password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="login-password"
                    className="form-input"
                    placeholder="••••••••••"
                    style={{ paddingRight: '44px' }}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Toggle Password Visibility"
                    style={{
                      position: 'absolute', right: '12px', top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none', border: 'none',
                      color: 'var(--text-3)', cursor: 'pointer',
                      display: 'flex', alignItems: 'center',
                      transition: 'color var(--tr)', padding: '4px'
                    }}
                    onMouseEnter={e => e.currentTarget.style.color = 'var(--text-1)'}
                    onMouseLeave={e => e.currentTarget.style.color = 'var(--text-3)'}
                  >
                    <EyeIcon open={showPassword} />
                  </button>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <a
                  href="#"
                  onClick={e => { e.preventDefault(); setView('forgot'); setErrorMsg(''); }}
                  style={{ color: 'var(--text-3)', fontSize: '0.8rem', fontWeight: 650, textDecoration: 'none', transition: 'color var(--tr)' }}
                  onMouseEnter={e => e.currentTarget.style.color = config.accent}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-3)'}
                >
                  Forgot Password?
                </a>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{
                  background: config.btnBg,
                  boxShadow: `0 8px 24px ${config.btnGlow}`,
                  height: 42,
                  fontWeight: 800
                }}
              >
                Sign In →
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD */}
          {view === 'forgot' && (
            <form onSubmit={handleForgotSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', lineHeight: '1.6', margin: 0 }}>
                  Enter your registered email address and we'll generate a reset token for you.
                </p>
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Email Address</label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="name@company.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{
                  background: config.btnBg,
                  boxShadow: `0 8px 24px ${config.btnGlow}`,
                  height: 42,
                  fontWeight: 800
                }}
              >
                Send Reset Code →
              </button>
              <div style={{ textAlign: 'center' }}>
                <a href="#" onClick={e => { e.preventDefault(); setView('login'); setErrorMsg(''); }}
                  style={{ color: 'var(--text-3)', fontSize: '0.82rem', textDecoration: 'none', fontWeight: 600 }}>
                  ← Back to Sign In
                </a>
              </div>
            </form>
          )}

          {/* RESET PASSWORD */}
          {view === 'reset' && (
            <form onSubmit={handleResetSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label>Reset Token</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="RST-XXXXXX"
                  value={resetToken}
                  onChange={e => setResetToken(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label>New Password</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="••••••••••"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{
                  background: config.btnBg,
                  boxShadow: `0 8px 24px ${config.btnGlow}`,
                  height: 42,
                  fontWeight: 800
                }}
              >
                Reset Password →
              </button>
              <div style={{ textAlign: 'center' }}>
                <a href="#" onClick={e => { e.preventDefault(); setView('login'); setErrorMsg(''); }}
                  style={{ color: 'var(--text-3)', fontSize: '0.82rem', textDecoration: 'none', fontWeight: 600 }}>
                  ← Back to Sign In
                </a>
              </div>
            </form>
          )}
        </div>

        {/* Biometric / Secure Hint */}
        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 600,
            background: 'var(--bg-3)', border: '1px solid var(--border)',
            padding: '5px 14px', borderRadius: '99px',
            backdropFilter: 'blur(8px)'
          }}>
            🔒 Secured by JWT + AES-256 Protocol
          </span>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
