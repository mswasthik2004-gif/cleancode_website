// frontend/src/components/sections/hr/ProjectsPanel.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../../../utils/api';
import { useUI } from '../../../context/UIContext';

const ProjectsPanel = ({ activeTab }) => {
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  // Proposal modal detail states
  const [selectedProj, setSelectedProj] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Project Comments & Risks states
  const [commentText, setCommentText] = useState('');
  const [comments, setComments] = useState([]);
  const [riskRating, setRiskRating] = useState('Low');

  // Proposal Acceptance States
  const [proposalModalOpen, setProposalModalOpen] = useState(false);
  const [selectedProposal, setSelectedProposal] = useState(null);
  const [endDate, setEndDate] = useState('');
  const [maxEmployees, setMaxEmployees] = useState(10);

  const fetchProjectsData = async () => {
    setLoading(true);
    const list = await DB.fetch('get_projects');
    if (Array.isArray(list)) {
      setProjects(list);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProjectsData();
  }, [activeTab]);

  const loadProjectLogs = async (proj) => {
    setSelectedProj(proj);
    setRiskRating('Low');
    showLoader('Loading project timeline log…');
    const logs = await DB.fetch('get_project_audit_logs', { projectid: proj.projectid });
    hideLoader();
    if (Array.isArray(logs)) {
      setComments(logs);
      setShowDetailModal(true);
    }
  };

  const handleAcceptProposalClick = (proj) => {
    setSelectedProposal({ projectid: proj.projectid, name: proj.name });
    setEndDate('');
    setMaxEmployees(10);
    setProposalModalOpen(true);
  };

  const handleConfirmAcceptProposal = async () => {
    if (!endDate) {
      showToast('Please select a timeline end date.', 'warning');
      return;
    }

    showLoader('⚡ Approving project and selecting Team Head...');
    const res = await DB.post('accept_client_project', {
      projectid: selectedProposal.projectid,
      notifid: -1,
      enddate: endDate,
      max_employees: maxEmployees
    });
    hideLoader();
    if (res.success) {
      showToast(res.msg || 'Project approved & Team Head assigned!', 'success');
      setProposalModalOpen(false);
      setSelectedProposal(null);
      fetchProjectsData();
    } else {
      showToast(res.msg || 'Approval failed.', 'error');
    }
  };

  const handleRejectProposal = (projid) => {
    confirmAction('Reject this proposal?', async () => {
      showLoader('Declining project...');
      const res = await DB.post('reject_client_project', { projectid: projid, notifid: -1 });
      hideLoader();
      if (res.success) {
        showToast('Project proposal declined.', 'success');
        fetchProjectsData();
      } else {
        showToast(res.msg || 'Failed to reject.', 'error');
      }
    });
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    showLoader('Saving comment…');
    const res = await DB.post('add_project_comment', {
      projectid: selectedProj.projectid,
      action: 'Comment added',
      details: `[Risk: ${riskRating}] ${commentText.trim()}`
    });
    hideLoader();

    if (res.success) {
      showToast('Comment cataloged.', 'success');
      setCommentText('');
      // Reload logs
      const logs = await DB.fetch('get_project_audit_logs', { projectid: selectedProj.projectid });
      if (Array.isArray(logs)) setComments(logs);
    } else {
      showToast('Failed to add comment.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Fetching project indices…</p></div>;

  let displayProjects = [];
  let headerTitle = "Projects Matrix";

  if (activeTab === 'hr-projects-new') {
    displayProjects = projects.filter(p => p.status === 'pending');
    headerTitle = "📩 New Client Project Proposals";
  } else if (activeTab === 'hr-projects-active') {
    displayProjects = projects.filter(p => p.status === 'active' || p.status === 'planning');
    headerTitle = "🟢 Running Production Lines";
  } else if (activeTab === 'hr-projects-completed') {
    displayProjects = projects.filter(p => p.status === 'completed');
    headerTitle = "✔ Completed Timelines";
  } else if (activeTab === 'hr-projects-archived') {
    displayProjects = projects.filter(p => p.status === 'rejected');
    headerTitle = "❌ Declined & Delayed Projects";
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      <div className="card glass-card">
        <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '16px' }}>{headerTitle} ({displayProjects.length})</h2>
        
        <div className="tbl-wrap">
          <table className="dtable" style={{ width: '100%', fontSize: '0.88rem' }}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Project Name</th>
                <th>Client</th>
                <th>Urgency / Topic</th>
                <th>Timeframe</th>
                <th>Payment Budget</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayProjects.map(p => (
                <tr key={p.projectid}>
                  <td><code>#{p.projectid}</code></td>
                  <td style={{ fontWeight: 700 }}>{p.name}</td>
                  <td>{p.client}</td>
                  <td>
                    <span className="badge badge-sm badge-blue">{p.topic || 'General IT'}</span>
                  </td>
                  <td>{p.startdate ? `${p.startdate} to ${p.enddate}` : '—'}</td>
                  <td>₹{parseFloat(p.project_payment || 0).toLocaleString('en-IN')}</td>
                  <td style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                    <button className="btn btn-sm btn-outline" onClick={() => loadProjectLogs(p)}>
                      🔍 Details & Risks
                    </button>
                    {activeTab === 'hr-projects-new' && (
                      <>
                        <button className="btn btn-sm btn-success" onClick={() => handleAcceptProposalClick(p)}>
                          Accept
                        </button>
                        <button className="btn btn-sm btn-danger" onClick={() => handleRejectProposal(p.projectid)}>
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {displayProjects.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-3)' }}>
                    No matching project records found in this category.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details & Risks Comments Modal */}
      {showDetailModal && selectedProj && createPortal(
        <div className="modal-overlay active" onClick={() => setShowDetailModal(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '750px', width: '90%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>📋 Timeline, Milestones & Risks — {selectedProj.name}</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowDetailModal(false)}>✕</button>
            </div>
            
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Project Info Block */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', background: 'var(--bg-3)', padding: '16px', borderRadius: '10px' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', textTransform: 'uppercase', color: 'var(--text-3)', fontWeight: 700 }}>Project Description</div>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-2)', marginTop: '4px', lineHeight: 1.5 }}>
                    {selectedProj.description || 'No description provided.'}
                  </p>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', textTransform: 'uppercase', color: 'var(--text-3)', fontWeight: 700 }}>Client Metadata</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span>🏢 Company: <strong>{selectedProj.client}</strong></span>
                    <span>Urgency Priority: <span className="badge badge-red" style={{ fontSize: '0.7rem' }}>High Priority</span></span>
                    {selectedProj.rejection_notes && (
                      <span style={{ color: 'var(--error)' }}>Declined Reason: {selectedProj.rejection_notes}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments and Audit logs */}
              <div>
                <h3 style={{ fontSize: '0.95rem', marginBottom: '8px' }}>📝 Project Log & HR Comments</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto', marginBottom: '14px' }}>
                  {comments.map(l => (
                    <div key={l.logid} style={{ background: 'var(--bg-3)', padding: '10px', borderRadius: '6px', fontSize: '0.8rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span style={{ color: 'var(--accent)' }}>{l.action}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>{l.timestamp}</span>
                      </div>
                      <p style={{ marginTop: '4px' }}>{l.details}</p>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', marginTop: '2px', textAlign: 'right' }}>Author: {l.performed_by}</div>
                    </div>
                  ))}
                </div>

                {/* Add Comment Form */}
                <form onSubmit={handleAddComment} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 100px', gap: '10px', alignItems: 'end', borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
                  <div className="form-group">
                    <label style={{ fontSize: '0.72rem' }}>Write comment / milestone notes</label>
                    <input 
                      type="text" className="form-input" style={{ padding: '8px' }}
                      placeholder="e.g. Code review completed, minor delays on pipeline config."
                      value={commentText} onChange={e => setCommentText(e.target.value)} required
                    />
                  </div>
                  <div className="form-group">
                    <label style={{ fontSize: '0.72rem' }}>Risk Indicator</label>
                    <select className="form-input" style={{ padding: '8px' }} value={riskRating} onChange={e => setRiskRating(e.target.value)}>
                      <option value="Low">🟢 Low Risk</option>
                      <option value="Medium">🟡 Medium Risk</option>
                      <option value="High">🔴 High Blocker</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ padding: '9px' }}>Save Log</button>
                </form>
              </div>

            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Proposal Acceptance Modal dialog */}
      {proposalModalOpen && selectedProposal && createPortal(
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 9999, backdropFilter: 'blur(4px)'
        }}>
          <div className="card glass-card" style={{
            width: '100%', maxWidth: '460px', padding: '24px',
            borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)', animation: 'fadeIn 0.2s',
            background: 'var(--bg-1)', border: '1px solid var(--border)'
          }}>
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>🟢 Accept Client Proposal</h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: '6px', margin: 0 }}>
                Project: <strong>{selectedProposal.name}</strong>
              </p>
            </div>

            <div className="form-group">
              <label style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', display: 'block' }}>Deadline / End Date *</label>
              <input
                type="date"
                className="form-input"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', display: 'block' }}>Max Team Resource Count</label>
              <input
                type="number"
                min="1"
                max="50"
                className="form-input"
                value={maxEmployees}
                onChange={e => setMaxEmployees(e.target.value)}
                required
              />
              <span style={{ fontSize: '0.7rem', color: 'var(--text-3)', marginTop: '4px', display: 'block' }}>
                This is the maximum number of developers the assigned Team Head can recruit.
              </span>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: '14px', marginTop: '10px' }}>
              <button className="btn btn-outline" onClick={() => setProposalModalOpen(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleConfirmAcceptProposal}>
                ⚡ Analyze & Deploy Team Head
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

export default ProjectsPanel;
