// frontend/src/components/sections/MyProfile.jsx
// === ENHANCED v2.0 - Skills and Achievements Tab ===
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const TAB_STYLE = (active) => ({
  padding: '9px 20px', borderRadius: '8px 8px 0 0', fontWeight: 700,
  fontSize: '0.82rem', cursor: 'pointer', border: 'none', fontFamily: 'inherit',
  background: active ? 'var(--bg-2)' : 'transparent',
  color: active ? 'var(--accent)' : 'var(--text-3)',
  borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
  transition: 'all 0.2s'
});

const SkillBar = ({ label, value, color = '#6c63ff' }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-2)' }}>
      <span>{label}</span><span style={{ color }}>{value}/10</span>
    </div>
    <div style={{ background: 'var(--bg-3)', borderRadius: 99, height: 6, overflow: 'hidden' }}>
      <div style={{ width: `${(value / 10) * 100}%`, height: '100%', background: color, borderRadius: 99, transition: 'width 0.5s' }} />
    </div>
  </div>
);


const MyProfile = ({ empid }) => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();
  const [activeTab, setActiveTab] = useState('profile');
  const [profile, setProfile] = useState(null);
  const [skills, setSkills] = useState([]);
  const [certifications, setCertifications] = useState([]);
  const [lockStatus, setLockStatus] = useState(null);
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [selRole, setSelRole] = useState('');
  const [selWA, setSelWA] = useState('');
  const [selTech, setSelTech] = useState('');
  const [selExp, setSelExp] = useState('3');
  const [selWASkill, setSelWASkill] = useState('7.0');
  const [selTechSkill, setSelTechSkill] = useState('7.0');
  const [skillSaving, setSkillSaving] = useState(false);

  const fetchAll = async () => {
    if (!empid) return;
    showLoader('Loading profile...');
    const [emp, sks, certs, r, w, t, lock] = await Promise.all([
      DB.fetch('get_employee', { id: empid }),
      DB.fetch('get_employee_profiles', { empid }),
      DB.fetch('get_certifications', { empid }),
      DB.fetch('get_roles'),
      DB.fetch('get_workareas'),
      DB.fetch('get_technologies'),
      DB.fetch('get_employee_lock', { empid }),
    ]);
    hideLoader();
    if (emp) { setProfile(emp); setPhone(emp.phone || ''); setDesignation(emp.designation || ''); }
    if (Array.isArray(sks)) setSkills(sks);
    if (Array.isArray(certs)) setCertifications(certs);
    if (Array.isArray(r)) setRoles(r);
    if (Array.isArray(w)) setWorkareas(w);
    if (Array.isArray(t)) setTechs(t);
    if (lock && lock.status === 'locked') setLockStatus(lock);
    else setLockStatus(null);
  };

  useEffect(() => { fetchAll(); }, [empid]);

  const handleProfileRequest = async (e) => {
    e.preventDefault();
    if (phone.trim() === (profile?.phone || '').trim() && designation.trim() === (profile?.designation || '').trim()) {
      return showToast('No changes detected.', 'warning');
    }
    showLoader('Submitting modification request...');
    const res = await DB.post('submit_request', {
      empid: parseInt(empid), type: 'profile',
      data: { phone: phone.trim(), designation: designation.trim(), empname: profile.empname }
    });
    hideLoader();
    res.success ? showToast('Profile modification request sent to HR.', 'success') : showToast(res.msg || 'Failed.', 'error');
  };

  const handleAddSkill = async (e) => {
    e.preventDefault();
    if (!selRole || !selWA || !selTech) return showToast('Select role, work area, and technology.', 'warning');
    setSkillSaving(true);
    const res = await DB.post('update_employee_skill', {
      empid: parseInt(empid), roleid: parseInt(selRole), workareaid: parseInt(selWA),
      techid: parseInt(selTech), wa_skill_lvl: parseFloat(selWASkill),
      tech_skill_lvl: parseFloat(selTechSkill), exp: parseInt(selExp)
    });
    setSkillSaving(false);
    if (res.success) {
      showToast('Skill profile updated!', 'success');
      setSelRole(''); setSelWA(''); setSelTech('');
      setSelExp('3'); setSelWASkill('7.0'); setSelTechSkill('7.0');
      fetchAll();
    } else showToast(res.msg || 'Failed to add skill.', 'error');
  };

  const handleDeleteSkill = async (memberid) => {
    showLoader('Removing skill...');
    const res = await DB.post('delete_employee_skill', { memberid });
    hideLoader();
    if (res.success) { showToast('Skill removed.', 'success'); fetchAll(); }
    else showToast(res.msg || 'Failed.', 'error');
  };

  if (!profile) return <div className="loader-box"><div className="loader-spin" /><p>Loading profile...</p></div>;

  const totalSkillScore2 = skills.length > 0
    ? (skills.reduce((s, k) => s + parseFloat(k.wa_skill_lvl || 0) + parseFloat(k.tech_skill_lvl || 0), 0) / (skills.length * 2)).toFixed(1)
    : '0.0';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Banner */}
      <div className="welcome-banner" style={{ minHeight: 120, padding: '20px 28px' }}>
        <div style={{ zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div className="avatar av-emp" style={{ width: 56, height: 56, fontSize: '1.4rem', flexShrink: 0 }}>
              {profile.avatar || profile.empname?.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 900, marginBottom: 4 }}>{profile.empname}</h2>
              <div style={{ fontSize: '0.83rem', color: 'rgba(255,255,255,0.7)', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <span>📧 {profile.email}</span>
                <span>🏢 {profile.department || 'N/A'}</span>
                <span>🎯 {profile.designation || 'Employee'}</span>
                {lockStatus && <span style={{ color: '#fbbf24', fontWeight: 700 }}>🔒 Project Locked</span>}
              </div>
            </div>
          </div>
        </div>
        <div style={{ zIndex: 1, display: 'flex', gap: 12 }}>
          {[
            { n: skills.length, l: 'Skills' },
            { n: certifications.filter(c => c.status === 'approved').length, l: 'Certs' },
            { n: totalSkillScore2, l: 'Avg Score' }
          ].map(item => (
            <div key={item.l} style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 12, padding: '12px 20px', textAlign: 'center' }}>
              <div style={{ fontSize: '1.5rem', fontWeight: 900 }}>{item.n}</div>
              <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>{item.l}</div>
            </div>
          ))}
        </div>
        <div className="wb-graphic">👤</div>
      </div>

      {/* Lock Alert */}
      {lockStatus && (
        <div style={{ background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.4)', borderRadius: 12, padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: '1.4rem' }}>🔒</span>
          <div>
            <div style={{ fontWeight: 800, color: '#fbbf24' }}>Project Lock Active</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginTop: 2 }}>
              Assigned to a project until <strong>{lockStatus.locked_until}</strong>. Cannot be re-allocated until completion.
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{ borderBottom: '1px solid var(--border)', display: 'flex', gap: 4 }}>
        <button style={TAB_STYLE(activeTab === 'profile')} onClick={() => setActiveTab('profile')}>👤 Personal Profile</button>
        <button style={TAB_STYLE(activeTab === 'skills')} onClick={() => setActiveTab('skills')}>🎯 Skills & Competencies</button>
        <button style={TAB_STYLE(activeTab === 'achievements')} onClick={() => setActiveTab('achievements')}>🏆 Certifications</button>
      </div>

      {/* Tab: Profile */}
      {activeTab === 'profile' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
          <div className="card glass-card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 16 }}>📋 Company Record</h3>
            {[
              ['Full Name', profile.empname], ['Email', profile.email],
              ['Phone', profile.phone || 'N/A'], ['Department', profile.department || 'N/A'],
              ['Designation', profile.designation || 'N/A'], ['Date of Joining', profile.doj || 'N/A'],
              ['Employee ID', `EMP-${String(profile.empid).padStart(4, '0')}`]
            ].map(([l, v]) => (
              <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: '0.83rem' }}>
                <span style={{ color: 'var(--text-3)', fontWeight: 600 }}>{l}</span>
                <span style={{ fontWeight: 700 }}>{v}</span>
              </div>
            ))}
          </div>
          <div className="card glass-card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 16 }}>✏️ Request Profile Changes</h3>
            <form onSubmit={handleProfileRequest} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group">
                <label>Phone Number</label>
                <input type="tel" className="form-input" value={phone} onChange={e => setPhone(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Designation</label>
                <input type="text" className="form-input" value={designation} onChange={e => setDesignation(e.target.value)} />
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>Profile changes require HR Manager approval before taking effect.</p>
              <button type="submit" className="btn btn-primary" style={{ padding: 11 }}>✉️ Submit to HR Manager</button>
            </form>
          </div>
        </div>
      )}

      {/* Tab: Skills */}
      {activeTab === 'skills' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card glass-card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 8 }}>➕ Add Skill Profile (Instant)</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-2)', marginBottom: 16 }}>
              Skills are immediately indexed for AI candidate matching and clustering by HR and Team Heads.
            </p>
            <form onSubmit={handleAddSkill} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                <div className="form-group">
                  <label>Role</label>
                  <select className="form-input" value={selRole} onChange={e => setSelRole(e.target.value)} required>
                    <option value="">-- Select Role --</option>
                    {roles.map(r => <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Work Area</label>
                  <select className="form-input" value={selWA} onChange={e => setSelWA(e.target.value)} required>
                    <option value="">-- Select Area --</option>
                    {workareas.map(w => <option key={w.workareaid} value={w.workareaid}>{w.workareadesc}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Technology</label>
                  <select className="form-input" value={selTech} onChange={e => setSelTech(e.target.value)} required>
                    <option value="">-- Select Tech --</option>
                    {techs.map(t => <option key={t.techid} value={t.techid}>{t.techdesc}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Experience (yrs)</label>
                  <input type="number" min="0" max="40" className="form-input" value={selExp} onChange={e => setSelExp(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>WA Score (1-10)</label>
                  <input type="number" min="1" max="10" step="0.1" className="form-input" value={selWASkill} onChange={e => setSelWASkill(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Tech Score (1-10)</label>
                  <input type="number" min="1" max="10" step="0.1" className="form-input" value={selTechSkill} onChange={e => setSelTechSkill(e.target.value)} required />
                </div>
              </div>
              <button type="submit" className="btn btn-success" style={{ padding: 11 }} disabled={skillSaving}>
                {skillSaving ? '⏳ Saving...' : '🚀 Add Skill Profile'}
              </button>
            </form>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
            {skills.map(s => (
              <div key={s.memberid} className="card glass-card" style={{ padding: 18, position: 'relative' }}>
                <button onClick={() => handleDeleteSkill(s.memberid)} style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 6, padding: '2px 8px', cursor: 'pointer', fontSize: '0.7rem', color: '#f87171', fontWeight: 700 }}>
                  ✕ Remove
                </button>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--accent)', marginBottom: 4 }}>{s.roleName}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginBottom: 12 }}>{s.areaName || 'Area'} · {s.techName || 'Tech'} · {s.exp} yrs</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <SkillBar label="Work Area Score" value={parseFloat(s.wa_skill_lvl)} color="#6c63ff" />
                  <SkillBar label="Tech Score" value={parseFloat(s.tech_skill_lvl)} color="#38bdf8" />
                </div>
              </div>
            ))}
            {skills.length === 0 && (
              <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: 40, color: 'var(--text-3)' }}>
                No skill profiles yet. Add your first skill above — it will be used in AI matching immediately.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Certifications */}
      {activeTab === 'achievements' && (
        <div className="card glass-card" style={{ padding: 24 }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: 4 }}>🏆 Certifications</h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginBottom: 16 }}>
            Use the <strong>Certifications</strong> section in the sidebar to upload new certificates. Approved certifications boost your AI candidate score.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {certifications.map(c => (
              <div key={c.certid} style={{ padding: '12px 14px', background: 'var(--bg-3)', borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{c.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{c.issuer} · {c.date}</div>
                </div>
                <span className={`badge ${c.status === 'approved' ? 'badge-green' : c.status === 'rejected' ? 'badge-red' : 'badge-yellow'}`} style={{ fontSize: '0.65rem' }}>
                  {c.status === 'approved' ? '✅ Approved' : c.status === 'rejected' ? '❌ Rejected' : '⏳ Pending'}
                </span>
              </div>
            ))}
            {certifications.length === 0 && (
              <p style={{ color: 'var(--text-3)', textAlign: 'center', padding: 20 }}>No certifications uploaded yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MyProfile;
