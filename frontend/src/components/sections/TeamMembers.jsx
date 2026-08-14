// frontend/src/components/sections/TeamMembers.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';

const TeamMembers = ({ teamid }) => {
  const { session, login } = useAuth();
  const { confirmAction } = useUI();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const handleImpersonate = (empid, empname) => {
    confirmAction(
      `Switch login context to employee "${empname}"? Your current admin session will be replaced.`,
      async () => {
        const userid = `emp_${String(empid).padStart(3, '0')}`;
        const res = await DB.post('impersonate_user', { userid });
        if (res.success && res.session) {
          login(res.session);
        }
      }
    );
  };

  useEffect(() => {
    const fetchMembers = async () => {
      const tid = teamid || session.teamid;
      if (!tid) { setLoading(false); return; }
      setLoading(true);
      const res = await DB.fetch('get_team_members', { teamid: tid });
      if (Array.isArray(res)) setMembers(res);
      setLoading(false);
    };
    fetchMembers();
  }, [teamid, session]);

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Fetching team directory…</p></div>;

  const tid = teamid || session.teamid;
  if (!tid) {
    return (
      <div className="card glass-card empty-state">
        <div className="empty-icon">👥</div>
        <h2>Team Locked</h2>
        <p style={{ color: 'var(--text-3)' }}>No active team matches found for your login.</p>
      </div>
    );
  }

  const colCount = session?.role === 'admin' ? 9 : 8;

  return (
    <div className="card glass-card tbl-wrap">
      <h3 style={{ marginBottom: '16px', fontSize: '1rem', fontWeight: 800 }}>👥 Workspace Team Members Directory</h3>
      
      <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
        <thead>
          <tr>
            <th>Initials</th>
            <th>Name</th>
            <th>Email</th>
            <th>Phone</th>
            <th>Department</th>
            <th>Designation</th>
            <th>Matched Role</th>
            <th title="Lower value = closer skill match to project requirements. Based on vector distance from competency profile.">
              Match Distance ⓘ
            </th>
            {session?.role === 'admin' && <th>Action</th>}
          </tr>
        </thead>
        <tbody>
          {members.map(m => (
            <tr key={m.memberRecordId}>
              <td>
                <div className="avatar av-emp">{m.avatar || m.empname.slice(0, 2).toUpperCase()}</div>
              </td>
              <td style={{ fontWeight: 700 }}>{m.empname}</td>
              <td>{m.email}</td>
              <td>{m.phone || '—'}</td>
              <td>{m.department || '—'}</td>
              <td>{m.designation || '—'}</td>
              <td><span className="badge badge-purple">{m.roleName} ({m.techName})</span></td>
              <td style={{ fontWeight: 600, color: 'var(--success)' }} title="Lower = better match">{m.distance || '0.0000'}</td>
              {session?.role === 'admin' && (
                <td>
                  <button
                    className="btn btn-sm btn-outline"
                    onClick={() => handleImpersonate(m.empid, m.empname)}
                    style={{ padding: '4px 10px', fontSize: '0.72rem', fontWeight: 'bold' }}
                  >
                    Switch Login
                  </button>
                </td>
              )}
            </tr>
          ))}
          {members.length === 0 && (
            <tr>
              <td colSpan={colCount} style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>No members found.</td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Legend */}
      <div style={{ marginTop: '12px', fontSize: '0.74rem', color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span style={{ fontWeight: 700 }}>ⓘ Match Distance:</span>
        Lower value = closer skill match to project requirements (based on competency vector proximity).
      </div>
    </div>
  );
};

export default TeamMembers;
