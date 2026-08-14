// frontend/src/components/sections/UserManagement.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const UserManagement = () => {
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();
  
  const [users, setUsers] = useState([]);
  const [searchQ, setSearchQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  // Add User Form States
  const [showAddForm, setShowAddForm] = useState(false);
  const [newUserId, setNewUserId] = useState('');
  const [newFullname, setNewFullname] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [newRole, setNewRole] = useState('employee');

  const fetchUsers = async () => {
    const list = await DB.fetch('get_users');
    if (Array.isArray(list)) setUsers(list);
  };

  useEffect(() => { fetchUsers(); }, []);

  /* ── Password strength ──────────────────────────────── */
  const getStrength = (pwd) => {
    if (!pwd) return { score: 0, label: '', color: 'transparent' };
    let score = 0;
    if (pwd.length >= 8) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;
    const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
    const colors = ['transparent', '#f87171', '#fbbf24', '#38bdf8', '#4ade80'];
    return { score, label: labels[score] || 'Weak', color: colors[score] };
  };
  const pwdStrength = getStrength(newPassword);

  /* ── Filtered users ─────────────────────────────────── */
  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchQ = !searchQ || u.userid.toLowerCase().includes(searchQ.toLowerCase()) || u.fullname.toLowerCase().includes(searchQ.toLowerCase());
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      return matchQ && matchRole;
    });
  }, [users, searchQ, roleFilter]);

  const handleUnlock = async (userid) => {
    showLoader('Unlocking account...');
    const res = await DB.post('unlock_user', { userid });
    hideLoader();
    if (res.success) { showToast(res.msg || 'User account unlocked.', 'success'); fetchUsers(); }
    else showToast(res.msg || 'Failed to unlock.', 'error');
  };

  const handleDelete = (userid) => {
    confirmAction(`Are you sure you want to delete user login credentials for '${userid}'?`, async () => {
      showLoader('Deleting user...');
      const res = await DB.post('delete_user', { id: userid }); // FIX: was DB.fetch
      hideLoader();
      if (res.success) { showToast('User account deleted.', 'success'); fetchUsers(); }
      else showToast(res.msg || 'Deletion failed.', 'error');
    });
  };

  const handleResetPassword = async (targetUserid) => {
    confirmAction(`Are you sure you want to reset the password for user '@${targetUserid}'? A new temporary password will be generated.`, async () => {
      showLoader('Resetting password...');
      const res = await DB.post('admin_reset_password', { targetUserid });
      hideLoader();
      if (res.success && res.tempPass) {
        alert(`Password reset successful!\n\nTemporary Password: ${res.tempPass}\n\nPlease copy this password and share it securely with the user.`);
        fetchUsers();
      } else {
        showToast(res.msg || 'Failed to reset password.', 'error');
      }
    });
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newUserId || !newFullname || !newPassword) {
      showToast('Please fill out all fields.', 'warning');
      return;
    }
    if (newPassword.length < 8) {
      showToast('Password must be at least 8 characters.', 'warning');
      return;
    }

    showLoader('Registering credentials…');
    const res = await DB.post('add_user', {
      userid: newUserId, fullname: newFullname, password: newPassword, role: newRole
    });
    hideLoader();

    if (res.success) {
      showToast('User added successfully.', 'success');
      setShowAddForm(false);
      setNewUserId(''); setNewFullname(''); setNewPassword(''); setNewRole('employee');
      fetchUsers();
    } else {
      showToast(res.msg || 'Failed to add user.', 'error');
    }
  };

  const roleBadgeClass = (role) => {
    const map = { admin: 'badge-admin', hr: 'badge-purple', employee: 'badge-emp', client: 'badge-blue', team_head: 'badge-gold', team: 'badge-team' };
    return map[role] || 'badge-muted';
  };

  const [editingUserId, setEditingUserId] = useState(null);
  const [editNameText, setEditNameText] = useState('');

  const handleSaveName = async (userid) => {
    if (!editNameText.trim()) return showToast('Name cannot be empty.', 'warning');
    showLoader('Updating user name...');
    const res = await DB.post('update_user_name', { userid, fullname: editNameText.trim() });
    hideLoader();
    if (res.success) {
      showToast('User name updated.', 'success');
      setEditingUserId(null);
      fetchUsers();
    } else showToast(res.msg || 'Update failed.', 'error');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* Toolbar: Search + Filter + Add */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          className="form-input"
          placeholder="🔍 Search by name or User ID…"
          value={searchQ}
          onChange={e => setSearchQ(e.target.value)}
          style={{ flex: '1 1 200px', minWidth: '180px' }}
        />
        <select
          className="form-input"
          value={roleFilter}
          onChange={e => setRoleFilter(e.target.value)}
          style={{ flex: '0 1 160px' }}
        >
          <option value="all">All Roles</option>
          <option value="admin">Admin</option>
          <option value="hr">HR Manager</option>
          <option value="employee">Employee</option>
          <option value="team_head">Team Head</option>
          <option value="team">Team Member</option>
          <option value="client">Client</option>
        </select>
        <button className="btn btn-primary" onClick={() => setShowAddForm(true)} style={{ flexShrink: 0 }}>
          ➕ Add System User
        </button>
      </div>

      {/* Results count */}
      {searchQ || roleFilter !== 'all' ? (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>
          Showing {filteredUsers.length} of {users.length} users
          {searchQ && ` matching "${searchQ}"`}
          {roleFilter !== 'all' && ` with role "${roleFilter}"`}
        </div>
      ) : null}

      {/* Users Table */}
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>User ID</th>
              <th>Full Name / Company</th>
              <th>System Role</th>
              <th>Profile Association</th>
              <th>Status</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map(u => (
              <tr key={u.userid}>
                <td><code>@{u.userid}</code></td>
                <td style={{ fontWeight: 700 }}>
                  {editingUserId === u.userid ? (
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        type="text"
                        className="form-input"
                        style={{ padding: '4px 8px', fontSize: '0.82rem' }}
                        value={editNameText}
                        onChange={e => setEditNameText(e.target.value)}
                        autoFocus
                      />
                      <button className="btn btn-sm btn-success" onClick={() => handleSaveName(u.userid)}>✓</button>
                      <button className="btn btn-sm btn-outline" onClick={() => setEditingUserId(null)}>✕</button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{u.fullname}</span>
                      <button
                        title="Edit Name"
                        onClick={() => { setEditingUserId(u.userid); setEditNameText(u.fullname); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.6, fontSize: '0.78rem' }}>
                        ✏️
                      </button>
                    </div>
                  )}
                </td>
                <td>
                  <span className={`badge badge-sm ${roleBadgeClass(u.role)}`}>{u.role}</span>
                </td>
                <td>
                  {u.empid ? `Employee #${u.empid}` : (u.teamid ? `Team #${u.teamid}` : 'None (Client/Admin)')}
                </td>
                <td>
                  {u.is_locked == 1 ? (
                    <span className="badge badge-red">🔒 Locked</span>
                  ) : (
                    <span className="badge badge-green">🟢 Active</span>
                  )}
                </td>
                <td style={{ display: 'flex', gap: '6px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {u.is_locked == 1 && (
                    <button className="btn btn-sm btn-success" onClick={() => handleUnlock(u.userid)}>
                      🔓 Unlock
                    </button>
                  )}
                  <button className="btn btn-sm btn-outline" onClick={() => handleResetPassword(u.userid)}>
                    🔑 Reset Pass
                  </button>
                  {u.userid !== 'admin' && (
                    <button className="btn btn-sm btn-danger" onClick={() => handleDelete(u.userid)}>
                      🗑 Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {filteredUsers.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>
                  {users.length === 0 ? 'No users found.' : 'No users match your search criteria.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add User Modal */}
      {showAddForm && (
        <div
          className="modal-overlay active"
          onClick={() => setShowAddForm(false)}
          style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}
        >
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: '420px', width: '90%' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>➕ Add System User Login</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowAddForm(false)}>✕</button>
            </div>

            <form onSubmit={handleAddSubmit} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group">
                <label>User ID / Username *</label>
                <input type="text" className="form-input" placeholder="e.g. hr_editor" value={newUserId} onChange={e => setNewUserId(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Full Name *</label>
                <input type="text" className="form-input" placeholder="e.g. Priya Sharma" value={newFullname} onChange={e => setNewFullname(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Password * <span style={{ fontSize: '0.75rem', color: 'var(--text-3)', fontWeight: 400 }}>(min. 8 chars)</span></label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    className="form-input"
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    required
                    style={{ paddingRight: '40px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd(!showNewPwd)}
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.1rem', color: 'var(--text-2)' }}
                    aria-label="Toggle password visibility"
                  >
                    {showNewPwd ? '🙈' : '👁'}
                  </button>
                </div>
                {/* Strength indicator */}
                {newPassword.length > 0 && (
                  <div style={{ marginTop: '6px' }}>
                    <div style={{ display: 'flex', gap: '4px', marginBottom: '4px' }}>
                      {[1, 2, 3, 4].map(i => (
                        <div key={i} style={{
                          flex: 1, height: '4px', borderRadius: '2px',
                          background: i <= pwdStrength.score ? pwdStrength.color : 'var(--bg-3)',
                          transition: 'background 0.2s'
                        }} />
                      ))}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: pwdStrength.color }}>{pwdStrength.label}</div>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Role</label>
                <select className="form-input" value={newRole} onChange={e => setNewRole(e.target.value)}>
                  <option value="employee">Employee</option>
                  <option value="hr">HR Manager</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAddForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={newPassword.length > 0 && newPassword.length < 8}>Create User</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
