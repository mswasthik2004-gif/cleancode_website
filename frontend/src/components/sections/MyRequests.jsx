// frontend/src/components/sections/MyRequests.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const MyRequests = ({ empid, userid }) => {
  const { showToast, showLoader, hideLoader } = useUI();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Experience request form states
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [desc, setDesc] = useState('');

  const fetchMyRequests = async () => {
    setLoading(true);
    const list = await DB.fetch('get_requests');
    if (Array.isArray(list)) {
      // Filter requests by current user's employee ID
      const filtered = list.filter(r => r.empid == empid);
      setRequests(filtered);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (empid) fetchMyRequests();
  }, [empid]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!company || !role || !fromDate) {
      showToast('Company, role, and starting date are required.', 'warning');
      return;
    }

    showLoader('Submitting work history request...');
    const res = await DB.post('submit_request', {
      empid: parseInt(empid),
      type: 'experience',
      data: {
        company: company.trim(),
        role: role.trim(),
        from: fromDate,
        to: toDate || 'Present',
        description: desc.trim()
      }
    });
    hideLoader();

    if (res.success) {
      showToast('Experience profile request submitted to HR Manager.', 'success');
      setCompany('');
      setRole('');
      setFromDate('');
      setToDate('');
      setDesc('');
      fetchMyRequests();
    } else {
      showToast(res.msg || 'Request failed.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Gathering request entries…</p></div>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
      
      {/* Requests History List */}
      <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>⏳ Submitted Requests Tracking</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto' }}>
          {requests.map(r => {
            const statusColors = {
              pending: 'badge-yellow',
              approved: 'badge-green',
              rejected: 'badge-red'
            };
            const payload = JSON.parse(r.data || '{}');
            return (
              <div key={r.reqid} style={{ padding: '12px', background: 'var(--bg-3)', borderRadius: '8px', borderLeft: `3px solid var(--${r.status === 'pending' ? 'warning' : (r.status === 'approved' ? 'success' : 'error')})` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span className="badge badge-blue" style={{ textTransform: 'uppercase', fontSize: '0.7rem' }}>{r.type}</span>
                  <span className={`badge ${statusColors[r.status] || 'badge-muted'}`}>{r.status}</span>
                </div>
                
                {r.type === 'experience' && (
                  <div style={{ fontSize: '0.82rem' }}>
                    <strong>{payload.role}</strong> at {payload.company} ({payload.from} to {payload.to || 'Present'})
                  </div>
                )}
                {r.type === 'certification' && (
                  <div style={{ fontSize: '0.82rem' }}>
                    <strong>{payload.name}</strong> ({payload.issuer})
                  </div>
                )}
                {r.type === 'profile' && (
                  <div style={{ fontSize: '0.82rem' }}>
                    Profile update request: {payload.designation || 'Phone change'}
                  </div>
                )}

                {r.status !== 'pending' && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginTop: '8px', borderTop: '1px solid var(--border)', paddingTop: '6px' }}>
                    Reviewed by {r.reviewedBy} &bull; Notes: {r.notes || 'No comments'}
                  </div>
                )}
              </div>
            );
          })}
          {requests.length === 0 && (
            <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', textAlign: 'center', padding: '24px 0' }}>No requests submitted yet.</p>
          )}
        </div>
      </div>

      {/* Request Experience Form */}
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '16px' }}>💼 Request Corporate History Record</h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          
          <div className="form-group">
            <label>Company / Organization *</label>
            <input type="text" className="form-input" placeholder="e.g. Wipro Ltd" value={company} onChange={e => setCompany(e.target.value)} required />
          </div>

          <div className="form-group">
            <label>Assumed Designation / Role *</label>
            <input type="text" className="form-input" placeholder="e.g. Backend Dev" value={role} onChange={e => setRole(e.target.value)} required />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label>From (YYYY-MM) *</label>
              <input type="month" className="form-input" value={fromDate} onChange={e => setFromDate(e.target.value)} required />
            </div>
            <div className="form-group">
              <label>To (YYYY-MM)</label>
              <input type="month" className="form-input" value={toDate} onChange={e => setToDate(e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label>Description of Role & Accomplishments</label>
            <textarea className="form-input" style={{ minHeight: '60px' }} placeholder="Specify stack used and targets achieved..." value={desc} onChange={e => setDesc(e.target.value)} />
          </div>

          <button type="submit" className="btn btn-primary" style={{ padding: '10px', marginTop: '6px' }}>
            🚀 Submit Experience to HR
          </button>
        </form>
      </div>

    </div>
  );
};

export default MyRequests;
