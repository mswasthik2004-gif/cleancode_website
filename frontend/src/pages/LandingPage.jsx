// frontend/src/pages/LandingPage.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import { DB } from '../utils/api';
import CleanCodeLogo from '../components/CleanCodeLogo';

const LandingPage = () => {
  const { session, login, theme, toggleTheme } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();
  const navigate = useNavigate();

  // State variables
  const [splash, setSplash] = useState(true);
  const [splashStatus, setSplashStatus] = useState('Initializing neural network...');
  const [activeTab, setActiveTab] = useState('signin');
  const [projects, setProjects] = useState([]);

  // Sign In form state
  const [loginUserid, setLoginUserid] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [shakeLogin, setShakeLogin] = useState(false);

  // Sign Up form state
  const [signupFullname, setSignupFullname] = useState('');
  const [signupUserid, setSignupUserid] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);

  // Staff dropdown click state
  const [staffDropOpen, setStaffDropOpen] = useState(false);
  const staffDropRef = useRef(null);

  // Splash Screen Lifecycle
  useEffect(() => {
    const steps = [
      { t: 0, text: 'Initializing neural network...' },
      { t: 400, text: 'Establishing secure gateway...' },
      { t: 800, text: 'Verifying credentials engine...' },
      { t: 1200, text: 'Connecting to data layer...' },
      { t: 1600, text: 'System ready ✓' }
    ];
    steps.forEach(s => {
      setTimeout(() => setSplashStatus(s.text), s.t);
    });

    const hideSplash = setTimeout(() => {
      setSplash(false);
    }, 2000);

    return () => clearTimeout(hideSplash);
  }, []);

  const [deliveredProjects, setDeliveredProjects] = useState([]);

  // Fetch Public & Delivered Projects
  useEffect(() => {
    const fetchPublicProjects = async () => {
      const res = await DB.fetch('get_public_projects');
      if (Array.isArray(res)) setProjects(res);
      const delRes = await DB.fetch('get_completed_projects');
      if (Array.isArray(delRes)) setDeliveredProjects(delRes);
    };
    fetchPublicProjects();
  }, []);

  // Close staff dropdown on outside click
  useEffect(() => {
    if (!staffDropOpen) return;
    const handleOutside = (e) => {
      if (staffDropRef.current && !staffDropRef.current.contains(e.target)) {
        setStaffDropOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [staffDropOpen]);

  // Redirect if already logged in
  useEffect(() => {
    if (session) {
      navigate('/dashboard');
    }
  }, [session, navigate]);

  // Handle Client Sign In
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!loginUserid || !loginPassword) {
      setLoginError('Please enter User ID and password.');
      setShakeLogin(true);
      setTimeout(() => setShakeLogin(false), 500);
      return;
    }

    showLoader('Authenticating…');
    const res = await DB.post('login', { userid: loginUserid, password: loginPassword });
    hideLoader();

    if (res.success && res.session) {
      login(res.session);
      showToast('Welcome back, client!', 'success');
      navigate('/dashboard');
    } else {
      setLoginError(res.msg || 'Invalid credentials.');
      setShakeLogin(true);
      setTimeout(() => setShakeLogin(false), 500);
    }
  };

  // Handle Client Sign Up
  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    if (!signupFullname || !signupUserid || !signupEmail || !signupPhone || !signupPassword) {
      showToast('All fields are required.', 'warning');
      return;
    }

    showLoader('Registering account…');
    const res = await DB.post('signup', {
      fullname: signupFullname,
      userid: signupUserid,
      email: signupEmail,
      phone: signupPhone,
      password: signupPassword
    });
    hideLoader();

    if (res.success) {
      showToast('Account registered successfully. Please sign in.', 'success');
      setActiveTab('signin');
      setLoginUserid(signupUserid);
    } else {
      showToast(res.msg || 'Registration failed.', 'error');
    }
  };

  return (
    <div id="landing" className="active" style={{ display: 'flex', minHeight: '100vh', flexDirection: 'column' }}>

      {/* Splash Screen */}
      {splash && (
        <div id="splash-screen">
          <div className="splash-content">
            <div className="splash-logo" style={{ animation: 'none', display: 'flex', justifyContent: 'center', marginBottom: '10px' }}><CleanCodeLogo size={80} /></div>
            <h1 className="splash-title" style={{ marginTop: '16px' }}>Cleancode</h1>
            <p className="splash-subtitle">AI-Powered IT Resource Management</p>
            <div className="splash-loader-bar">
              <div className="splash-progress"></div>
            </div>
            <div className="splash-status">{splashStatus}</div>
          </div>
        </div>
      )}

      {/* Decorative Blobs */}
      <div className="bg-blob blob-1"></div>
      <div className="bg-blob blob-2"></div>

      {/* Top Navbar */}
      <nav className="top-nav">
        <Link to="/" className="nav-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CleanCodeLogo size={32} style={{ display: 'inline-flex' }} />
          <span className="nav-brand-name" style={{ marginLeft: 0 }}>Cleancode</span>
        </Link>
        <div className="nav-actions">
          <button id="land-theme-toggle" title="Toggle theme" onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>

          <div className="staff-drop" ref={staffDropRef}>
            <button
              className="staff-drop-btn"
              onClick={() => setStaffDropOpen(prev => !prev)}
              aria-expanded={staffDropOpen}
              aria-haspopup="true"
            >
              🔑 Staff Portals ▾
            </button>
            {staffDropOpen && (
              <div className="staff-drop-menu" style={{ display: 'block' }}>
                <Link to="/login/admin" onClick={() => setStaffDropOpen(false)}>👑 Admin Portal</Link>
                <Link to="/login/hr" onClick={() => setStaffDropOpen(false)}>🟣 HR Manager</Link>
                <Link to="/login/team_head" onClick={() => setStaffDropOpen(false)}>🎖 Team Head</Link>
                <Link to="/login/employee" onClick={() => setStaffDropOpen(false)}>🔵 Employee</Link>
                <Link to="/login/team" onClick={() => setStaffDropOpen(false)}>🟢 Team Workspace</Link>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Page Grid */}
      <div className="page-grid" style={{ flex: 1, minHeight: 0, paddingBottom: 40 }}>

        {/* Left Column: Welcome + Projects Portfolio */}
        <div className="left-col" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="proj-badge">🚀 Enterprise IT Competency Clusters</div>
          <h1 className="proj-title" style={{ fontSize: '2.5rem', lineHeight: 1.2 }}>
            Cleancode Club<br />
            <span className="accent">AI Matching Platform</span>
          </h1>

          <p className="proj-desc" style={{ fontSize: '0.94rem', opacity: 0.85, lineHeight: 1.6 }}>
            Submit requirement specs to trigger autonomous Jaccard similarity and Euclidean competency indexing. We match the top benched developers into sprints workspaces instantly.
          </p>

          {/* Stats bar */}
          <div style={{ display: 'flex', gap: 20, margin: '10px 0' }}>
            {[
              { val: '500+', label: 'Verified Engineers' },
              { val: '120+', label: 'Matched Sprints' },
              { val: '100%', label: 'SLA Compliance' }
            ].map((s, idx) => (
              <div key={idx}>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--accent)' }}>{s.val}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', fontWeight: 700, textTransform: 'uppercase' }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Active Projects Portfolio */}
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 10 }}>
              📁 Secured Client Projects Portfolio
            </div>
            <div id="public-project-list" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 180, overflowY: 'auto', paddingRight: 4 }}>
              {projects.length === 0 ? (
                <p className="proj-empty">No secured projects to display.</p>
              ) : (
                projects.map(p => (
                  <div key={p.projectid} className="pub-proj-card" style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: 12 }}>
                    <div className="pub-proj-title" style={{ fontWeight: 800, fontSize: '0.86rem' }}>{p.name}</div>
                    <div className="pub-proj-meta" style={{ display: 'flex', gap: 12, fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 4 }}>
                      <span>🏢 Client: {p.client}</span>
                      <span>📂 Domain: {p.topic}</span>
                    </div>
                    <div className="pub-proj-desc" style={{ fontSize: '0.76rem', color: 'var(--text-2)', marginTop: 6, lineHeight: 1.4 }}>{p.description}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Delivered Projects Showcase */}
          {deliveredProjects.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: '0.78rem', color: '#4ade80', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                🏆 Delivered Projects Showcase ({deliveredProjects.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 180, overflowY: 'auto', paddingRight: 4 }}>
                {deliveredProjects.map(dp => (
                  <div key={dp.projectid} style={{ background: 'rgba(74, 222, 128, 0.05)', border: '1px solid rgba(74, 222, 128, 0.25)', borderRadius: 'var(--r-md)', padding: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-1)' }}>{dp.name}</div>
                      <span className="badge badge-green" style={{ fontSize: '0.65rem' }}>100% Completed</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: 4 }}>
                      Client: <strong>{dp.client}</strong> &bull; Delivered: {dp.enddate || 'Recent'}
                    </div>
                    {dp.client_review && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-2)', fontStyle: 'italic', marginTop: 6, background: 'var(--bg-3)', padding: '6px 10px', borderRadius: 6 }}>
                        "{dp.client_review}" — {dp.client_rating ? '⭐'.repeat(dp.client_rating) : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>


        {/* Right Column: Client Auth Card */}
        <div className="right-col" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', padding: '30px 20px', overflowY: 'auto', minHeight: 'min-content' }}>
          <div className={`lcard ${shakeLogin ? 'shake' : ''}`} id="main-login-card" style={{ width: '100%', maxWidth: 440, padding: 30 }}>

            {/* Tabs */}
            <div className="lcard-tabs" id="auth-tab-header">
              <button
                type="button"
                className="lcard-tab"
                style={{
                  color: activeTab === 'signin' ? 'var(--accent)' : '',
                  borderBottomColor: activeTab === 'signin' ? 'var(--accent)' : '',
                  fontWeight: activeTab === 'signin' ? '700' : ''
                }}
                onClick={() => setActiveTab('signin')}
              >
                Sign In
              </button>
              <button
                type="button"
                className="lcard-tab"
                style={{
                  color: activeTab === 'signup' ? 'var(--accent)' : '',
                  borderBottomColor: activeTab === 'signup' ? 'var(--accent)' : '',
                  fontWeight: activeTab === 'signup' ? '700' : ''
                }}
                onClick={() => setActiveTab('signup')}
              >
                Sign Up
              </button>
            </div>

            {/* Error Message */}
            {loginError && <div className="login-err visible" role="alert" style={{ marginBottom: 14 }}>{loginError}</div>}

            {/* Sign In Form */}
            {activeTab === 'signin' && (
              <form id="login-form" onSubmit={handleLoginSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="login-userid">User ID</label>
                  <input
                    type="text"
                    id="login-userid"
                    className="form-input"
                    placeholder="Enter your client user ID"
                    value={loginUserid}
                    onChange={(e) => setLoginUserid(e.target.value)}
                    autoComplete="username"
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="login-password">Password</label>
                  <div className="pw-wrap">
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      id="login-password"
                      className="form-input"
                      placeholder="Enter password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="pw-eye"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                    >
                      👁
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-full" style={{ height: 42, fontWeight: 800 }}>
                  Sign In →
                </button>
              </form>
            )}

            {/* Sign Up Form */}
            {activeTab === 'signup' && (
              <form id="signup-form" onSubmit={handleSignupSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="signup-fullname">Company / Full Name</label>
                  <input
                    type="text"
                    id="signup-fullname"
                    className="form-input"
                    placeholder="Acme Corp or John Doe"
                    value={signupFullname}
                    onChange={(e) => setSignupFullname(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="signup-userid">Choose User ID</label>
                  <input
                    type="text"
                    id="signup-userid"
                    className="form-input"
                    placeholder="e.g. acme_corp"
                    value={signupUserid}
                    onChange={(e) => setSignupUserid(e.target.value)}
                    autoComplete="username"
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="signup-email">Email Address</label>
                  <input
                    type="email"
                    id="signup-email"
                    className="form-input"
                    placeholder="contact@company.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="signup-phone">Phone Number</label>
                  <input
                    type="tel"
                    id="signup-phone"
                    className="form-input"
                    placeholder="+91 9876543210"
                    value={signupPhone}
                    onChange={(e) => setSignupPhone(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="signup-password">Password</label>
                  <div className="pw-wrap">
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      id="signup-password"
                      className="form-input"
                      placeholder="Choose a strong password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="pw-eye"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                    >
                      👁
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-full" style={{ height: 42, fontWeight: 800 }}>
                  Create Account →
                </button>
              </form>
            )}

            {/* Hint */}
            <div className="lcard-hint" id="login-cred-hint" style={{ marginTop: 14 }}>
              New here? Click <strong>Sign Up</strong> to register your company and submit a project.
            </div>

            {/* Footer */}
            <div style={{ marginTop: 20, textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-3)' }}>
              <a href="#" style={{ color: 'var(--text-3)', textDecoration: 'none', margin: '0 8px' }}>Terms of Service</a> &bull;
              <a href="#" style={{ color: 'var(--text-3)', textDecoration: 'none', margin: '0 8px' }}>Privacy Policy</a>
            </div>

          </div>
        </div>

      </div>

    </div>
  );
};

export default LandingPage;
