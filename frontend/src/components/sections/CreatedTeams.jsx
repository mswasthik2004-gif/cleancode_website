// frontend/src/components/sections/CreatedTeams.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const CreatedTeams = () => {
  const { session } = useAuth();
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();
  
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [teamDetails, setTeamDetails] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  const fetchTeams = async () => {
    const list = await DB.fetch('get_teams');
    if (Array.isArray(list)) {
      setTeams(list);
    }
  };

  useEffect(() => {
    fetchTeams();
  }, []);

  const handleOpenDetails = async (team) => {
    showLoader('Fetching team members details…');
    const details = await DB.fetch('get_team', { id: team.teamid });
    hideLoader();
    if (details && !details.success && details.msg) {
      showToast(details.msg, 'error');
    } else {
      setSelectedTeam(team);
      setTeamDetails(details);
      setShowDetailModal(true);
    }
  };

  const handleDeleteTeam = (teamid, name) => {
    confirmAction(`Are you sure you want to delete the team '${name}'? This will unassign its members.`, async () => {
      showLoader('Deleting team…');
      const res = await DB.fetch('delete_team', { id: teamid });
      hideLoader();
      if (res.success) {
        showToast('Team deleted successfully.', 'success');
        fetchTeams();
        if (selectedTeam && selectedTeam.teamid === teamid) {
          setShowDetailModal(false);
        }
      } else {
        showToast(res.msg || 'Failed to delete team.', 'error');
      }
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Teams Grid */}
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Team Name</th>
              <th>Assigned Project</th>
              <th>Members Size</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {teams.map(t => (
              <tr key={t.teamid}>
                <td><code>#{t.teamid}</code></td>
                <td style={{ fontWeight: 700 }}>{t.teamname}</td>
                <td>{t.projectName || <span style={{ color: 'var(--text-3)' }}>Benched / Idle</span>}</td>
                <td style={{ fontWeight: 600 }}>{t.memberCount} members</td>
                <td style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                  <button className="btn btn-sm btn-outline" onClick={() => handleOpenDetails(t)}>
                    👁 View Members
                  </button>
                  {session.role === 'admin' && (
                    <button className="btn btn-sm btn-danger" onClick={() => handleDeleteTeam(t.teamid, t.teamname)}>
                      ⏻ Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {teams.length === 0 && (
              <tr>
                <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>
                  No competency teams exist in the directory.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Team Details Modal */}
      {showDetailModal && selectedTeam && teamDetails && (
        <div className="modal-overlay active" onClick={() => setShowDetailModal(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '750px', width: '90%' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>🎯 Team Details — {selectedTeam.teamname}</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowDetailModal(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              {/* Account Credentials */}
              <div style={{ background: 'var(--bg-3)', padding: '14px 18px', borderRadius: '8px', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, marginBottom: '6px' }}>🔑 Shared Workspace Credentials</div>
                  <div>User ID: <code>{teamDetails.team_username || '—'}</code> &bull; Password: <code>{teamDetails.plain_password || '—'}</code></div>
                </div>
                {teamDetails.team_username && (
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      const res = await DB.post('impersonate_user', { userid: teamDetails.team_username });
                      if (res.success && res.session) {
                        sessionStorage.setItem('tm_session', JSON.stringify(res.session));
                        window.location.reload();
                      }
                    }}
                    style={{ background: '#6c63ff', border: 'none', color: '#fff', padding: '7px 14px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}
                  >
                    Login as Team
                  </button>
                )}
              </div>

              {/* Members List */}
              <div>
                <h3 style={{ fontSize: '0.95rem', marginBottom: '8px' }}>👥 Recruited Members</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '250px', overflowY: 'auto' }}>
                  {teamDetails.members?.map(m => (
                    <div key={m.memberRecordId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', background: 'var(--bg-3)', borderRadius: '6px', fontSize: '0.85rem' }}>
                      <div>
                        <strong>{m.empname}</strong> ({m.designation || 'Staff'})
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>Matched Skill: {m.roleName} &bull; Allocation distance: {m.distance || '0.0000'}</div>
                      </div>
                      <div className="avatar av-emp">{m.empname.slice(0,2).toUpperCase()}</div>
                    </div>
                  ))}
                  {(!teamDetails.members || teamDetails.members.length === 0) && (
                    <p style={{ color: 'var(--text-3)', fontSize: '0.85rem' }}>No members in this team.</p>
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CreatedTeams;
