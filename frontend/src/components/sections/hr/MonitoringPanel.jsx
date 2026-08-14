// frontend/src/components/sections/hr/MonitoringPanel.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../../utils/api';
import { useUI } from '../../../context/UIContext';

const MonitoringPanel = ({ activeTab }) => {
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();
  
  // Monitoring lists
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [performance, setPerformance] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  // Performance Form States
  const [perfTargetId, setPerfTargetId] = useState('');
  const [perfTargetType, setPerfTargetType] = useState('employee');
  const [perfRating, setPerfRating] = useState('8.5');
  const [perfPeriod, setPerfPeriod] = useState('2026-Q3');
  const [perfFeedback, setPerfFeedback] = useState('');

  const fetchMonitoringData = async () => {
    setLoading(true);
    const projRes = await DB.fetch('get_projects');
    const perfRes = await DB.fetch('get_performance_data');
    const empRes = await DB.fetch('get_employees');
    
    if (Array.isArray(projRes)) setProjects(projRes);
    if (Array.isArray(perfRes)) setPerformance(perfRes);
    if (Array.isArray(empRes)) setEmployees(empRes);

    if (activeTab === 'hr-monitoring-teams' || activeTab === 'hr-monitoring-tracking') {
      // Gather all project tasks for progress calculation
      const allTasks = [];
      const activeProjects = projRes?.filter(p => p.status === 'active' || p.status === 'planning') || [];
      for (const p of activeProjects) {
        const tList = await DB.fetch('get_project_tasks', { projectid: p.projectid });
        if (Array.isArray(tList)) {
          allTasks.push(...tList.map(t => ({ ...t, projectName: p.name, projectid: p.projectid })));
        }
      }
      setTasks(allTasks);
    } else if (activeTab === 'hr-monitoring-attendance') {
      // NOTE: Real attendance tracking is not yet integrated with a time-tracking system.
      // Displaying employee list with a placeholder status.
      const list = (empRes || []).map(e => ({
        empid: e.empid,
        name: e.empname,
        month: new Date().toISOString().slice(0, 7),
        pct: null,   // null = no real data
        leaves: null
      }));
      setAttendance(list);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchMonitoringData();
  }, [activeTab]);

  const handleCreatePerformanceSubmit = async (e) => {
    e.preventDefault();
    if (!perfTargetId) {
      showToast('Select a target employee first.', 'warning');
      return;
    }

    showLoader('Submitting performance review…');
    const res = await DB.post('add_performance_review', {
      target_id: parseInt(perfTargetId),
      target_type: perfTargetType,
      rating: parseFloat(perfRating),
      period: perfPeriod,
      feedback: perfFeedback
    });
    hideLoader();

    if (res.success) {
      showToast('Performance review submitted.', 'success');
      setPerfTargetId('');
      setPerfFeedback('');
      fetchMonitoringData();
    } else {
      showToast('Submission failed.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Aggregating monitoring metrics…</p></div>;

  if (activeTab === 'hr-monitoring-tracking') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>📋 Active Projects Progress Tracking</h3>
        <div className="tbl-wrap">
          <table className="dtable" style={{ width: '100%', fontSize: '0.85rem' }}>
            <thead>
              <tr>
                <th>Project Name</th>
                <th>Client</th>
                <th>Team Assembled</th>
                <th>Timeframe</th>
                <th>Progress (Done %)</th>
              </tr>
            </thead>
            <tbody>
              {projects.filter(p => p.status === 'active' || p.status === 'planning').map(p => {
                const projectTasks = tasks.filter(t => t.projectid === p.projectid);
                const done = projectTasks.filter(t => t.status === 'completed').length;
                const total = projectTasks.length;
                const progress = total > 0 ? Math.round((done / total) * 100) : (p.status === 'planning' ? 0 : null);
                const barColor = progress === null ? 'var(--accent)' : progress >= 80 ? 'var(--success)' : progress >= 40 ? '#fbbf24' : 'var(--error)';
                return (
                  <tr key={p.projectid}>
                    <td style={{ fontWeight: 700 }}>{p.name}</td>
                    <td>{p.client}</td>
                    <td>{p.teamname || <span style={{ color: 'var(--text-3)' }}>Unassigned</span>}</td>
                    <td>{p.startdate ? `${p.startdate} to ${p.enddate}` : '—'}</td>
                    <td>
                      {progress === null ? (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-3)', fontStyle: 'italic' }}>No tasks yet</span>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ flex: 1, background: 'var(--bg-3)', height: '6px', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${progress}%`, height: '100%', background: barColor, transition: 'width 0.4s ease' }}></div>
                          </div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 'bold', minWidth: '34px' }}>{progress}%</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeTab === 'hr-monitoring-teams') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>👥 Active Team Tasks Monitoring</h3>
        <div className="tbl-wrap">
          <table className="dtable" style={{ width: '100%', fontSize: '0.85rem' }}>
            <thead>
              <tr>
                <th>Task Title</th>
                <th>Project</th>
                <th>Assigned Developer</th>
                <th>Priority</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map(t => {
                const statusColors = {
                  pending: 'badge-yellow',
                  in_progress: 'badge-blue',
                  completed: 'badge-green'
                };
                return (
                  <tr key={t.taskid}>
                    <td style={{ fontWeight: 700 }}>{t.title}</td>
                    <td>{t.projectName}</td>
                    <td>{t.assignedToName}</td>
                    <td>
                      <span className={`badge badge-sm ${t.priority === 'high' ? 'badge-red' : 'badge-muted'}`}>{t.priority}</span>
                    </td>
                    <td>
                      <span className={`badge ${statusColors[t.status] || 'badge-muted'}`}>{t.status}</span>
                    </td>
                  </tr>
                );
              })}
              {tasks.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-3)' }}>No active tasks found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeTab === 'hr-monitoring-performance') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        
        {/* Evaluations list */}
        <div className="card glass-card">
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '14px' }}>📊 Performance Evaluations & Reviews</h3>
          <div className="tbl-wrap">
            <table className="dtable" style={{ width: '100%', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Period</th>
                  <th>Rating</th>
                  <th>Reviewed By</th>
                </tr>
              </thead>
              <tbody>
                {performance.map(p => (
                  <tr key={p.reviewid}>
                    <td style={{ fontWeight: 600 }}>{p.targetName} ({p.target_type})</td>
                    <td>{p.period}</td>
                    <td style={{ fontWeight: 700, color: 'var(--success)' }}>{p.rating}/10</td>
                    <td>{p.reviewed_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Review Form */}
        <div className="card glass-card">
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '14px' }}>➕ Create Performance Evaluation</h3>
          <form onSubmit={handleCreatePerformanceSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="form-group">
              <label>Target Type</label>
              <div style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
                {['employee', 'team', 'project'].map(opt => (
                  <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.85rem', textTransform: 'capitalize' }}>
                    <input
                      type="radio" name="perfTargetType" value={opt}
                      checked={perfTargetType === opt}
                      onChange={e => { setPerfTargetType(e.target.value); setPerfTargetId(''); }}
                    />
                    {opt}
                  </label>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label>Select Target {perfTargetType === 'employee' ? 'Employee' : perfTargetType === 'team' ? 'Team' : 'Project'}</label>
              <select className="form-input" value={perfTargetId} onChange={e => setPerfTargetId(e.target.value)} required>
                <option value="">— Choose {perfTargetType} —</option>
                {employees.map(e => <option key={e.empid} value={e.empid}>{e.empname} ({e.department})</option>)}
              </select>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="form-group">
                <label>Rating (1-10)</label>
                <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" value={perfRating} onChange={e => setPerfRating(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Review Period</label>
                <select className="form-input" value={perfPeriod} onChange={e => setPerfPeriod(e.target.value)}>
                  <option value="2026-Q3">2026 Q3 (Current)</option>
                  <option value="2026-Q2">2026 Q2</option>
                  <option value="2026-M06">2026 June</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Feedback & Comments</label>
              <textarea className="form-input" style={{ minHeight: '80px' }} placeholder="Specify key highlights, skill gaps, or promotion recommendations..." value={perfFeedback} onChange={e => setPerfFeedback(e.target.value)} />
            </div>

            <button type="submit" className="btn btn-primary" style={{ padding: '10px' }}>Submit Evaluation</button>
          </form>
        </div>

      </div>
    );
  }

  // Attendance & Leave Review
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{
        background: 'rgba(251,191,36,.08)', border: '1px solid rgba(251,191,36,.25)',
        borderRadius: '10px', padding: '12px 16px', fontSize: '0.82rem', color: '#fbbf24',
        display: 'flex', alignItems: 'center', gap: '10px'
      }}>
        ⚠️ <span>Attendance data requires integration with a time-tracking system. The records below show your workforce list. Connect a real attendance source to enable live tracking.</span>
      </div>
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>📅 Workforce Attendance Register</h3>
        <div className="tbl-wrap">
          <table className="dtable" style={{ width: '100%', fontSize: '0.85rem' }}>
            <thead>
              <tr>
                <th>Employee Name</th>
                <th>Period</th>
                <th>Attendance %</th>
                <th>Leaves</th>
              </tr>
            </thead>
            <tbody>
              {attendance.map((a, idx) => (
                <tr key={idx}>
                  <td style={{ fontWeight: 700 }}>{a.name}</td>
                  <td>{a.month}</td>
                  <td style={{ color: 'var(--text-3)', fontStyle: 'italic' }}>— Not tracked</td>
                  <td style={{ color: 'var(--text-3)', fontStyle: 'italic' }}>— Not tracked</td>
                </tr>
              ))}
              {attendance.length === 0 && (
                <tr><td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '20px' }}>No employees found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MonitoringPanel;
