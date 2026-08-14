// frontend/src/components/sections/NotificationsList.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';

const PAGE_SIZE = 20;

const NotificationsList = ({ onUpdate }) => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();
  const [notifications, setNotifications] = useState([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Proposal Accept Dialog States
  const [proposalModalOpen, setProposalModalOpen] = useState(false);
  const [selectedProposal, setSelectedProposal] = useState(null);
  const [endDate, setEndDate] = useState('');
  const [maxEmployees, setMaxEmployees] = useState(10);

  const fetchNotifs = async () => {
    if (!session) return;
    const list = await DB.fetch('get_notifications', { userid: session.userid });
    if (Array.isArray(list)) {
      // Show newest first
      setNotifications([...list].reverse());
    }
  };

  useEffect(() => {
    fetchNotifs();
    setVisibleCount(PAGE_SIZE);
  }, [session]);

  const handleMarkRead = async () => {
    showLoader('Marking all read...');
    const res = await DB.post('mark_notifications_read', { userid: session.userid });
    hideLoader();
    if (res.success) {
      showToast('All notifications marked as read.', 'success');
      fetchNotifs();
      if (onUpdate) onUpdate();
    }
  };

  const handleClearAll = async () => {
    showLoader('Clearing log...');
    const res = await DB.post('clear_notifications', { userid: session.userid });
    hideLoader();
    if (res.success) {
      showToast('All notifications cleared.', 'success');
      fetchNotifs();
      if (onUpdate) onUpdate();
    }
  };

  const handleMarkOneRead = async (notifid) => {
    const res = await DB.post('mark_notification_read', { notifid });
    if (res.success) {
      setNotifications(prev => prev.map(n => n.notifid === notifid ? { ...n, is_read: 1 } : n));
      if (onUpdate) onUpdate();
    }
  };

  const handleRejectProposal = async (projectid, notifid) => {
    showLoader('Rejecting project proposal...');
    const res = await DB.post('reject_client_project', { projectid, notifid });
    hideLoader();
    if (res.success) {
      showToast('Project proposal rejected successfully.', 'success');
      fetchNotifs();
      if (onUpdate) onUpdate();
    } else {
      showToast(res.msg || 'Rejection failed.', 'error');
    }
  };

  const handleAcceptProposalClick = (n, payload) => {
    setSelectedProposal({ notifid: n.notifid, projectid: payload.projectid, name: payload.name });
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
      notifid: selectedProposal.notifid,
      enddate: endDate,
      max_employees: maxEmployees
    });
    hideLoader();
    if (res.success) {
      showToast(res.msg || 'Project approved & Team Head assigned!', 'success');
      setProposalModalOpen(false);
      setSelectedProposal(null);
      fetchNotifs();
      if (onUpdate) onUpdate();
    } else {
      showToast(res.msg || 'Approval failed.', 'error');
    }
  };

  const unreadCount = notifications.filter(n => n.is_read == 0).length;
  const visibleNotifs = notifications.slice(0, visibleCount);
  const hasMore = notifications.length > visibleCount;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Header / Action Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 800 }}>🔔 Notifications</h2>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginTop: '2px' }}>
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'} &bull; {notifications.length} total
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {unreadCount > 0 && (
            <button className="btn btn-outline btn-sm" onClick={handleMarkRead}>
              ✓ Mark All Read
            </button>
          )}
          <button className="btn btn-danger btn-sm" onClick={handleClearAll}>
            🗑 Clear All
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {visibleNotifs.map(n => {
          let isProposal = n.type === 'project_proposal';
          let payload = null;
          let parsedContent = n.content;

          if (isProposal) {
            try {
              payload = JSON.parse(n.content);
              parsedContent = payload.msg;
            } catch (e) {
              console.error('Failed to parse proposal notification content', e);
            }
          }

          return (
            <div
              key={n.notifid}
              style={{
                padding: '14px 16px',
                background: n.is_read == 0 ? 'var(--accent-glow)' : 'var(--bg-2)',
                borderRadius: '10px',
                borderLeft: n.is_read == 0 ? '3px solid var(--accent)' : '3px solid var(--border)',
                border: '1px solid var(--border)',
                fontSize: '0.85rem',
                transition: 'all 0.15s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '6px' }}>
                <div style={{ fontWeight: 700, flex: 1 }}>{n.title}</div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>{n.timestamp}</span>
                  {n.is_read == 0 && (
                    <button
                      onClick={() => handleMarkOneRead(n.notifid)}
                      title="Mark as read"
                      style={{
                        background: 'none', border: '1px solid var(--accent)', color: 'var(--accent)',
                        borderRadius: '6px', padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700,
                        cursor: 'pointer', transition: 'all 0.15s', whiteSpace: 'nowrap'
                      }}
                    >
                      ✓ Read
                    </button>
                  )}
                </div>
              </div>
              <p style={{ color: 'var(--text-2)', lineHeight: 1.55, margin: 0 }}>{parsedContent}</p>
              
              {isProposal && n.is_read == 0 && payload && (
                <div style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => handleAcceptProposalClick(n, payload)}
                    style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    🟢 Accept & Assign Team Head
                  </button>
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => handleRejectProposal(payload.projectid, n.notifid)}
                    style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--error)', borderColor: 'var(--error)' }}
                  >
                    ❌ Reject Proposal
                  </button>
                </div>
              )}

              <div style={{ fontSize: '0.72rem', color: 'var(--text-3)', marginTop: '6px' }}>
                Sent by: {n.from_name}
              </div>
            </div>
          );
        })}

        {notifications.length === 0 && (
          <div className="card glass-card empty-state" style={{ padding: '40px' }}>
            <div className="empty-icon">🔔</div>
            <p>No notifications on record.</p>
          </div>
        )}
      </div>

      {/* Load More */}
      {hasMore && (
        <div style={{ textAlign: 'center' }}>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
          >
            Load More ({notifications.length - visibleCount} remaining)
          </button>
        </div>
      )}

      {/* Proposal Acceptance Dialog Modal */}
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

export default NotificationsList;
