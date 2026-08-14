// frontend/src/components/sections/Certifications.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const Certifications = ({ empid }) => {
  const { showToast, showLoader, hideLoader } = useUI();
  const [approvedCerts, setApprovedCerts] = useState([]);
  const [pendingCerts, setPendingCerts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form inputs
  const [certName, setCertName] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certDate, setCertDate] = useState('');
  const [certUrl, setCertUrl] = useState('');

  const fetchCerts = async () => {
    setLoading(true);
    const approved = await DB.fetch('get_certs', { empid, status: 'approved' });
    const reqs = await DB.fetch('get_requests');
    
    if (Array.isArray(approved)) setApprovedCerts(approved);
    
    if (Array.isArray(reqs)) {
      const pending = reqs
        .filter(r => r.empid == empid && r.type === 'certification' && r.status === 'pending')
        .map(r => {
          let payload = {};
          try { payload = JSON.parse(r.data || '{}'); } catch (e) {}
          return {
            certid: r.reqid,
            name: payload.name || 'Unknown Certificate',
            issuer: payload.issuer || 'Unknown Issuer',
            date: r.submittedAt?.split(' ')[0] || ''
          };
        });
      setPendingCerts(pending);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (empid) fetchCerts();
  }, [empid]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!certName || !certIssuer || !certDate) {
      showToast('Certificate name, issuer, and date are required.', 'warning');
      return;
    }

    showLoader('Submitting verification request...');
    const res = await DB.post('submit_request', {
      empid: parseInt(empid),
      type: 'certification',
      data: {
        name: certName.trim(),
        issuer: certIssuer.trim(),
        date: certDate,
        url: certUrl.trim()
      }
    });
    hideLoader();

    if (res.success) {
      showToast('Certification verification submitted to HR Manager.', 'success');
      // Reset
      setCertName('');
      setCertIssuer('');
      setCertDate('');
      setCertUrl('');
      fetchCerts();
    } else {
      showToast(res.msg || 'Submission failed.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Fetching certifications list…</p></div>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
      
      {/* Certifications directory */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {/* Approved certs */}
        <div className="card glass-card">
          <h3 style={{ marginBottom: '16px', fontSize: '1rem', fontWeight: 800 }}>🏆 Verified Certifications ({approvedCerts.length})</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '250px', overflowY: 'auto' }}>
            {approvedCerts.map(c => (
              <div key={c.certid} style={{ padding: '12px', background: 'var(--bg-3)', borderRadius: '8px', fontSize: '0.85rem' }}>
                <div style={{ fontWeight: 700, color: 'var(--success)' }}>{c.name}</div>
                <div style={{ color: 'var(--text-2)', marginTop: '4px' }}>Issued by: {c.issuer} &bull; Date: {c.date}</div>
                {c.url && (
                  <div style={{ marginTop: '6px' }}><a href={c.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.78rem' }}>Verification Link ↗</a></div>
                )}
              </div>
            ))}
            {approvedCerts.length === 0 && (
              <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', textAlign: 'center', padding: '14px' }}>No verified certifications found.</p>
            )}
          </div>
        </div>

        {/* Pending review */}
        <div className="card glass-card">
          <h3 style={{ marginBottom: '16px', fontSize: '1rem', fontWeight: 800 }}>⏳ Awaiting HR Verification ({pendingCerts.length})</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '200px', overflowY: 'auto' }}>
            {pendingCerts.map(c => (
              <div key={c.certid} style={{ padding: '12px', background: 'var(--bg-3)', borderRadius: '8px', fontSize: '0.85rem', borderLeft: '3px solid var(--warning)' }}>
                <div style={{ fontWeight: 700, color: 'var(--warning)' }}>{c.name}</div>
                <div style={{ color: 'var(--text-2)', marginTop: '4px' }}>Issuer: {c.issuer} &bull; Submitted Date: {c.date}</div>
              </div>
            ))}
            {pendingCerts.length === 0 && (
              <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', textAlign: 'center', padding: '14px' }}>No pending certifications.</p>
            )}
          </div>
        </div>

      </div>

      {/* Add cert form */}
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '16px' }}>➕ Submit New Certificate</h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          
          <div className="form-group">
            <label>Certificate Name *</label>
            <input type="text" className="form-input" placeholder="e.g. AWS Certified Solutions Architect" value={certName} onChange={e => setCertName(e.target.value)} required />
          </div>

          <div className="form-group">
            <label>Issuing Organization *</label>
            <input type="text" className="form-input" placeholder="e.g. Amazon Web Services" value={certIssuer} onChange={e => setCertIssuer(e.target.value)} required />
          </div>

          <div className="form-group">
            <label>Issue Date *</label>
            <input type="date" className="form-input" value={certDate} onChange={e => setFormDateSafe(e.target.value)} required />
          </div>

          <div className="form-group">
            <label>Certificate Link / URL</label>
            <input type="url" className="form-input" placeholder="https://aws.amazon.com/verify/..." value={certUrl} onChange={e => setCertUrl(e.target.value)} />
          </div>

          <button type="submit" className="btn btn-primary" style={{ padding: '10px', marginTop: '6px' }}>
            🚀 Submit to HR for Review
          </button>
        </form>
      </div>

    </div>
  );

  // Safe Date change helper
  function setFormDateSafe(val) {
    setCertDate(val);
  }
};

export default Certifications;
