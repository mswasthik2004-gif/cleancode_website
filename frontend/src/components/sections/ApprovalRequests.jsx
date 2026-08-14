// frontend/src/components/sections/ApprovalRequests.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const ApprovalRequests = () => {
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();
  const [requests, setRequests] = useState([]);
  const [selectedReq, setSelectedReq] = useState(null);
  const [showModal, setShowModal] = useState(false);

  const fetchRequests = async () => {
    const list = await DB.fetch('get_requests');
    if (Array.isArray(list)) {
      setRequests(list);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleOpenDetails = (req) => {
    setSelectedReq(req);
    setShowModal(true);
  };

  const handleApprove = (reqid) => {
    const notes = prompt('Enter approval notes (optional):') || '';
    confirmAction('Approve this request and apply updates?', async () => {
      showLoader('Applying approval…');
      const res = await DB.post('approve_request', { reqid, notes });
      hideLoader();
      if (res.success) {
        showToast('Request approved successfully.', 'success');
        setShowModal(false);
        fetchRequests();
      } else {
        showToast(res.msg || 'Approval failed.', 'error');
      }
    });
  };

  const handleReject = (reqid) => {
    const notes = prompt('Enter reason for rejection (required):');
    if (!notes) {
      showToast('Rejection reason is required.', 'warning');
      return;
    }
    confirmAction('Reject this request?', async () => {
      showLoader('Declining request…');
      const res = await DB.post('reject_request', { reqid, notes });
      hideLoader();
      if (res.success) {
        showToast('Request rejected successfully.', 'success');
        setShowModal(false);
        fetchRequests();
      } else {
        showToast(res.msg || 'Rejection failed.', 'error');
      }
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Requests Table */}
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Employee Name</th>
              <th>Request Type</th>
              <th>Submitted At</th>
              <th>Status</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests.map(r => {
              const statusColors = {
                pending: 'badge-yellow',
                approved: 'badge-green',
                rejected: 'badge-red'
              };
              return (
                <tr key={r.reqid}>
                  <td><code>#{r.reqid}</code></td>
                  <td style={{ fontWeight: 700 }}>{r.empname}</td>
                  <td>
                    <span className="badge badge-blue" style={{ textTransform: 'uppercase', fontSize: '0.72rem' }}>
                      {r.type}
                    </span>
                  </td>
                  <td>{r.submittedAt}</td>
                  <td>
                    <span className={`badge ${statusColors[r.status] || 'badge-muted'}`}>
                      {r.status === 'pending' ? '⏳ Pending' : (r.status === 'approved' ? '✅ Approved' : '❌ Declined')}
                    </span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button className="btn btn-sm btn-outline" onClick={() => handleOpenDetails(r)}>
                      🔍 View Details
                    </button>
                  </td>
                </tr>
              );
            })}
            {requests.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>
                  No request files on record.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Details View Modal */}
      {showModal && selectedReq && (() => {
        const payload = JSON.parse(selectedReq.data || '{}');
        return (
          <div className="modal-overlay active" onClick={() => setShowModal(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
            <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px', width: '90%' }}>
              <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <h2>📋 Review Request — {selectedReq.empname}</h2>
                <button className="btn btn-sm btn-outline" onClick={() => setShowModal(false)}>✕</button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                
                {/* Details Breakdown based on type */}
                <div style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '8px', fontSize: '0.88rem' }}>
                  <div style={{ textTransform: 'uppercase', fontSize: '0.72rem', color: 'var(--text-3)', marginBottom: '8px', fontWeight: 700 }}>
                    Request Details ({selectedReq.type})
                  </div>
                  
                  {selectedReq.type === 'certification' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div><strong>Certificate Name:</strong> {payload.name}</div>
                      <div><strong>Issuer/Body:</strong> {payload.issuer}</div>
                      <div><strong>Date Issued:</strong> {payload.date}</div>
                      {payload.url && (
                        <div><strong>Verification Link:</strong> <a href={payload.url} target="_blank" rel="noopener noreferrer">{payload.url}</a></div>
                      )}
                    </div>
                  )}

                  {selectedReq.type === 'experience' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div><strong>Company Name:</strong> {payload.company}</div>
                      <div><strong>Assumed Role:</strong> {payload.role}</div>
                      <div><strong>Duration:</strong> {payload.from} to {payload.to || 'Present'}</div>
                      {payload.description && (
                        <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                          <strong>Description:</strong><br/>{payload.description}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedReq.type === 'profile' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {payload.phone && <div><strong>New Phone:</strong> {payload.phone}</div>}
                      {payload.designation && <div><strong>New Designation:</strong> {payload.designation}</div>}
                    </div>
                  )}
                </div>

                {selectedReq.status !== 'pending' && (
                  <div style={{ fontSize: '0.82rem', padding: '10px', background: 'var(--bg-4)', borderRadius: '6px' }}>
                    <strong>Review Status:</strong> Reviewed by {selectedReq.reviewedBy} at {selectedReq.reviewedAt}<br/>
                    {selectedReq.notes && <div><strong>Notes:</strong> {selectedReq.notes}</div>}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                  <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                  {selectedReq.status === 'pending' && (
                    <>
                      <button className="btn btn-danger" onClick={() => handleReject(selectedReq.reqid)}>Declined</button>
                      <button className="btn btn-primary" onClick={() => handleApprove(selectedReq.reqid)}>Approve</button>
                    </>
                  )}
                </div>

              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
};

export default ApprovalRequests;
