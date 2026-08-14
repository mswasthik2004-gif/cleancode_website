// frontend/src/components/sections/hr/HRProfilePanel.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../../utils/api';
import { useAuth } from '../../../context/AuthContext';
import { useUI } from '../../../context/UIContext';

const HRProfilePanel = ({ activeTab }) => {
  const { session, toggleTheme, theme } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();
  
  // States
  const [profile, setProfile] = useState({
    empid: 'HR-1002',
    name: 'Kavya Menon',
    email: 'kavya.menon@cleancode.club',
    phone: '9876543209',
    department: 'Human Resources',
    designation: 'HR Lead & Administrator',
    location: 'Bangalore Office, Floor 3',
    joiningDate: 'June 10, 2020',
    experience: '8 Years',
    skills: 'Competency Mapping, Talent Acquisition, Conflict Resolution',
    certifications: 'SHRM-CP Certified, Agile HR practitioner',
    performanceScore: '9.4'
  });
  
  const [fullname, setFullname] = useState(session.fullname);
  const [email, setEmail] = useState(session.email || '');
  const [phone, setPhone] = useState(session.phone || '');
  
  const [activityLogs, setActivityLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  // Mock settings
  const [tfa, setTfa] = useState(false);
  const [notifsPrefs, setNotifsPrefs] = useState(true);

  const fetchLogs = async () => {
    const res = await DB.fetch('get_logs');
    if (Array.isArray(res)) {
      setActivityLogs(res.slice(0, 10));
    }
  };

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      const data = await DB.fetch('get_user_profile');
      if (data && !data.msg) {
        setProfile(prev => ({
          ...prev,
          name: data.fullname || prev.name,
          email: data.email || prev.email,
          phone: data.phone || prev.phone
        }));
        setFullname(data.fullname || '');
        setEmail(data.email || '');
        setPhone(data.phone || '');
      }
      setLoading(false);
    };
    loadProfile();
  }, []);

  useEffect(() => {
    if (activeTab === 'hr-profile-log') {
      fetchLogs();
    }
  }, [activeTab]);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    
    // Save previous values for rollback
    const prevProfile = { ...profile };
    const prevFullname = fullname;
    const prevEmail = email;
    const prevPhone = phone;
    
    // Optimistic UI Update
    setProfile(prev => ({
      ...prev,
      name: fullname,
      email,
      phone
    }));
    
    showLoader('Updating profile metadata...');
    
    try {
      const res = await DB.post('update_user_profile', {
        fullname: fullname,
        email: email,
        phone: phone
      });
      
      hideLoader();
      if (res.success) {
        showToast('HR Profile updated successfully.', 'success');
        const updatedSession = { ...session, fullname, email, phone };
        sessionStorage.setItem('tm_session', JSON.stringify(updatedSession));
      } else {
        // Rollback
        setProfile(prevProfile);
        setFullname(prevFullname);
        setEmail(prevEmail);
        setPhone(prevPhone);
        showToast(res.msg || 'Failed to update profile.', 'error');
      }
    } catch (err) {
      hideLoader();
      // Rollback
      setProfile(prevProfile);
      setFullname(prevFullname);
      setEmail(prevEmail);
      setPhone(prevPhone);
      showToast('Network error updating profile.', 'error');
    }
  };

  if (activeTab === 'hr-profile-view') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px' }}>👤 Professional HR Manager Profile</h3>
        
        <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '24px' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{
              width: '100px', height: '100px', borderRadius: '50%', background: 'linear-gradient(135deg, #1565c0, #1a237e)',
              color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', fontWeight: 'bold', margin: '0 auto 10px'
            }}>
              KM
            </div>
            <span className="badge badge-sm badge-green">{profile.designation}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', fontSize: '0.85rem' }}>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Employee ID</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.empid}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Full Name</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.name}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Email Address</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.email}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Office Location</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.location}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Department / Section</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.department}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Joining Date</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.joiningDate}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>HR Experience Years</div>
              <div style={{ fontWeight: 600, marginTop: '2px' }}>{profile.experience}</div>
            </div>
            <div>
              <div style={{ color: 'var(--text-3)' }}>Self Performance Metric</div>
              <div style={{ fontWeight: 700, color: 'var(--success)', marginTop: '2px' }}>{profile.performanceScore} / 10</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'hr-profile-edit') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px' }}>📝 Modify Basic Portfolio Information</h3>
        
        <form onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '500px' }}>
          <div className="form-group">
            <label>Full Name</label>
            <input type="text" className="form-input" value={fullname} onChange={e => setFullname(e.target.value)} required />
          </div>
          <div className="form-group">
            <label>Email Address</label>
            <input type="email" className="form-input" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <div className="form-group">
            <label>Phone Number</label>
            <input type="text" className="form-input" value={phone} onChange={e => setPhone(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary" style={{ padding: '10px' }}>Save Changes</button>
        </form>
      </div>
    );
  }

  if (activeTab === 'hr-profile-settings') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px' }}>⚙ Account Preferences & Settings</h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '600px', fontSize: '0.88rem' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Theme Selector</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: '2px' }}>Toggle Light or Dark dashboard theme.</div>
            </div>
            <button className="btn btn-sm btn-outline" onClick={toggleTheme}>
              {theme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode'}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Two-Factor Authentication (2FA)</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: '2px' }}>Mandatory security layer verification.</div>
            </div>
            <input type="checkbox" checked={tfa} onChange={e => setTfa(e.target.checked)} style={{ width: '18px', height: '18px' }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Real-Time System Notifications</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: '2px' }}>Trigger alarms on new client project proposals.</div>
            </div>
            <input type="checkbox" checked={notifsPrefs} onChange={e => setNotifsPrefs(e.target.checked)} style={{ width: '18px', height: '18px' }} />
          </div>

        </div>
      </div>
    );
  }

  // Audit Logs view
  return (
    <div className="card glass-card">
      <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>🕒 HR Activity Log History</h3>
      {loading ? <div className="loader-spin"></div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
          {activityLogs.map(l => (
            <div key={l.logid} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px', borderBottom: '1px solid var(--border)' }}>
              <span><strong>{l.action}</strong>: {l.details}</span>
              <span style={{ color: 'var(--text-3)' }}>{l.at || l.timestamp}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default HRProfilePanel;
