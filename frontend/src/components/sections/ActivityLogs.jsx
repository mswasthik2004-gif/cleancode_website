// frontend/src/components/sections/ActivityLogs.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const ActivityLogs = () => {
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();
  const [logs, setLogs] = useState([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const fetchLogs = async () => {
    const list = await DB.fetch('get_logs');
    if (Array.isArray(list)) setLogs(list);
  };

  useEffect(() => { fetchLogs(); }, []);

  const handleClear = () => {
    confirmAction('Are you sure you want to clear all login activity logs?', async () => {
      showLoader('Clearing logs…');
      const res = await DB.post('clear_logs');
      hideLoader();
      if (res.success) { showToast(res.msg || 'Activity logs cleared.', 'success'); fetchLogs(); }
      else showToast(res.msg || 'Action failed.', 'error');
    });
  };

  /* ── Filtered logs ─────────────────────────────────── */
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const matchRole = roleFilter === 'all' || log.role === roleFilter;
      const logDate = log.at ? log.at.slice(0, 10) : '';
      const matchFrom = !dateFrom || logDate >= dateFrom;
      const matchTo = !dateTo || logDate <= dateTo;
      return matchRole && matchFrom && matchTo;
    });
  }, [logs, roleFilter, dateFrom, dateTo]);

  /* ── CSV export ────────────────────────────────────── */
  const handleExportCSV = () => {
    if (filteredLogs.length === 0) {
      showToast('No logs to export.', 'warning');
      return;
    }
    const header = ['Log ID', 'User ID', 'Role', 'Signed In At'];
    const rows = filteredLogs.map(log => [log.logid, log.userid, log.role, log.at]);
    const csv = [header, ...rows].map(r => r.map(v => `"${v ?? ''}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activity_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredLogs.length} records to CSV.`, 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* Toolbar */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Date Range */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>From:</label>
          <input
            type="date" className="form-input" value={dateFrom}
            onChange={e => setDateFrom(e.target.value)}
            style={{ padding: '7px 10px', fontSize: '0.82rem', width: '140px' }}
          />
          <label style={{ fontSize: '0.8rem', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>To:</label>
          <input
            type="date" className="form-input" value={dateTo}
            onChange={e => setDateTo(e.target.value)}
            style={{ padding: '7px 10px', fontSize: '0.82rem', width: '140px' }}
          />
          {(dateFrom || dateTo) && (
            <button className="btn btn-sm btn-outline" onClick={() => { setDateFrom(''); setDateTo(''); }}>
              ✕ Clear
            </button>
          )}
        </div>

        {/* Role Filter */}
        <select className="form-input" value={roleFilter} onChange={e => setRoleFilter(e.target.value)} style={{ flex: '0 1 150px', padding: '7px 10px', fontSize: '0.82rem' }}>
          <option value="all">All Roles</option>
          <option value="admin">Admin</option>
          <option value="hr">HR Manager</option>
          <option value="employee">Employee</option>
          <option value="team_head">Team Head</option>
          <option value="team">Team Member</option>
          <option value="client">Client</option>
        </select>

        {/* Actions */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline btn-sm" onClick={handleExportCSV}>
            📥 Export CSV
          </button>
          <button className="btn btn-danger btn-sm" onClick={handleClear}>
            🗑 Clear All
          </button>
        </div>
      </div>

      {/* Results Summary */}
      <div style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>
        Showing {filteredLogs.length} of {logs.length} entries
      </div>

      {/* Logs Table */}
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>Log ID</th>
              <th>User ID</th>
              <th>Access Role</th>
              <th>Signed In At</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.map(log => (
              <tr key={log.logid}>
                <td><code>#{log.logid}</code></td>
                <td><strong>@{log.userid}</strong></td>
                <td>
                  <span className={`badge badge-sm badge-${log.role === 'admin' ? 'admin' : log.role === 'hr' ? 'purple' : log.role === 'employee' ? 'emp' : 'team'}`}>
                    {log.role}
                  </span>
                </td>
                <td>{log.at}</td>
              </tr>
            ))}
            {filteredLogs.length === 0 && (
              <tr>
                <td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>
                  {logs.length === 0 ? 'No logins recorded in the activity log.' : 'No entries match your filter criteria.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ActivityLogs;
