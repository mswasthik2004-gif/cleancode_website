// frontend/src/components/sections/MyTasks.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const MyTasks = ({ empid }) => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader } = useUI();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchMyTasks = async () => {
    const targetEmpId = empid || session.empid;
    if (!targetEmpId) return;
    setLoading(true);
    const res = await DB.fetch('get_my_tasks', { empid: targetEmpId });
    if (Array.isArray(res)) {
      setTasks(res);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchMyTasks();
  }, [empid, session]);

  const handleUpdateStatus = async (taskid, nextStatus) => {
    showLoader('Updating status…');
    const res = await DB.post('update_task_status', { taskid, status: nextStatus });
    hideLoader();

    if (res.success) {
      showToast('Task status updated successfully.', 'success');
      fetchMyTasks();
    } else {
      showToast(res.msg || 'Update failed.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Fetching assigned tasks…</p></div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      <div className="card glass-card tbl-wrap">
        <h3 style={{ marginBottom: '16px', fontSize: '1rem', fontWeight: 800 }}>✅ My Work & Task Board</h3>
        
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>Task Item</th>
              <th>Assigned Project</th>
              <th>Due Date</th>
              <th>Priority</th>
              <th>Status</th>
              <th style={{ textAlign: 'center' }}>Modify Progress</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map(t => {
              const priorityLabels = {
                low: ['Low', 'badge-muted'],
                medium: ['Medium', 'badge-blue'],
                high: ['High', 'badge-red']
              };
              const [pTxt, pCls] = priorityLabels[t.priority] || ['Medium', 'badge-blue'];
              const statusLabels = {
                pending: ['⏳ To Do', 'badge-yellow'],
                in_progress: ['⚙️ In Progress', 'badge-blue'],
                completed: ['✅ Done', 'badge-green']
              };
              const [sTxt, sCls] = statusLabels[t.status] || [t.status, 'badge-muted'];

              return (
                <tr key={t.taskid}>
                  <td style={{ fontWeight: 700 }}>
                    {t.title}
                    {t.description && <div style={{ fontSize: '0.78rem', color: 'var(--text-2)', fontWeight: 'normal', marginTop: '4px' }}>{t.description}</div>}
                  </td>
                  <td>{t.projectName}</td>
                  <td>{t.due_date || '—'}</td>
                  <td><span className={`badge ${pCls}`}>{pTxt}</span></td>
                  <td><span className={`badge ${sCls}`}>{sTxt}</span></td>
                  <td style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                    {t.status !== 'pending' && (
                      <button className="btn btn-sm btn-outline" onClick={() => handleUpdateStatus(t.taskid, 'pending')}>
                        To Do
                      </button>
                    )}
                    {t.status !== 'in_progress' && (
                      <button className="btn btn-sm btn-outline" onClick={() => handleUpdateStatus(t.taskid, 'in_progress')}>
                        Work on
                      </button>
                    )}
                    {t.status !== 'completed' && (
                      <button className="btn btn-sm btn-success" onClick={() => handleUpdateStatus(t.taskid, 'completed')}>
                        Complete
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {tasks.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>
                  No tasks assigned to your board.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

    </div>
  );
};

export default MyTasks;
