// frontend/src/components/sections/TasksManagement.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const TasksManagement = () => {
  const { session } = useAuth();
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();
  
  const [project, setProject] = useState(null);
  const [teamMembers, setTeamMembers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Task Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');

  const fetchTaskDetails = async () => {
    if (!session || !session.empid) return;
    setLoading(true);

    // Fetch active project
    const projRes = await DB.fetch('get_my_project', { empid: session.empid });
    let activeProj = null;
    if (Array.isArray(projRes) && projRes.length > 0) {
      activeProj = projRes.find(p => p.status === 'active' || p.status === 'planning');
    }

    // Fallback if not loaded
    if (!activeProj) {
      const list = await DB.fetch('get_projects');
      if (Array.isArray(list)) {
        activeProj = list.find(p => p.team_head_empid == session.empid && (p.status === 'active' || p.status === 'awaiting_team' || p.status === 'planning'));
      }
    }

    if (activeProj) {
      setProject(activeProj);

      // Fetch team members
      const mems = await DB.fetch('get_team_members', { teamid: activeProj.teamid });
      if (Array.isArray(mems)) setTeamMembers(mems);

      // Fetch tasks
      const taskList = await DB.fetch('get_project_tasks', { projectid: activeProj.projectid });
      if (Array.isArray(taskList)) setTasks(taskList);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchTaskDetails();
  }, [session]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!taskTitle || !taskAssignee) {
      showToast('Title and assignee required.', 'warning');
      return;
    }

    showLoader('Creating task…');
    const res = await DB.post('create_task', {
      projectid: project.projectid,
      teamid: project.teamid,
      assigned_to: parseInt(taskAssignee),
      title: taskTitle,
      description: taskDesc,
      due_date: taskDue || null,
      priority: taskPriority
    });
    hideLoader();

    if (res.success) {
      showToast('Task assigned successfully.', 'success');
      setShowAddForm(false);
      setTaskTitle('');
      setTaskDesc('');
      setTaskAssignee('');
      setTaskDue('');
      setTaskPriority('medium');
      // Reload tasks
      const taskList = await DB.fetch('get_project_tasks', { projectid: project.projectid });
      if (Array.isArray(taskList)) setTasks(taskList);
    } else {
      showToast(res.msg || 'Task creation failed.', 'error');
    }
  };

  const handleUpdateStatus = async (taskid, nextStatus) => {
    showLoader('Updating status…');
    const res = await DB.post('update_task_status', { taskid, status: nextStatus });
    hideLoader();
    if (res.success) {
      showToast('Task status updated.', 'success');
      const taskList = await DB.fetch('get_project_tasks', { projectid: project.projectid });
      if (Array.isArray(taskList)) setTasks(taskList);
    } else {
      showToast(res.msg || 'Update failed.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Loading project tasks panel…</p></div>;

  if (!project || !project.teamid) {
    return (
      <div className="card glass-card empty-state" style={{ padding: '36px', textAlign: 'center' }}>
        <div className="empty-icon">📝</div>
        <h2>Tasks Board Unassigned</h2>
        <p style={{ maxWidth: '400px', margin: '10px auto var(--r-md)', color: 'var(--text-2)' }}>
          You must assemble a dynamic project team before assigning work tasks.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Header Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '0.88rem', color: 'var(--text-2)' }}>
          Manage and monitor sprint tasks for project: <strong>{project.name}</strong>
        </span>
        <button className="btn btn-primary" onClick={() => setShowAddForm(true)}>
          ➕ Create & Assign Task
        </button>
      </div>

      {/* Tasks Table */}
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>Task Title</th>
              <th>Assigned Developer</th>
              <th>Due Date</th>
              <th>Priority</th>
              <th>Status</th>
              <th style={{ textAlign: 'center' }}>Modify Status</th>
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
                  <td>{t.assignedToName || 'Unassigned'}</td>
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
                  No tasks assigned in this sprint yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add Task Modal */}
      {showAddForm && (
        <div className="modal-overlay active" onClick={() => setShowAddForm(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: '450px', width: '90%' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>➕ Create and Assign Task</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowAddForm(false)}>✕</button>
            </div>
            
            <form onSubmit={handleSubmit} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group">
                <label>Task Title / Sprint Item *</label>
                <input type="text" className="form-input" placeholder="e.g. Design DB indexes" value={taskTitle} onChange={e => setTaskTitle(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Description of Scope</label>
                <textarea className="form-input" style={{ minHeight: '60px' }} placeholder="Specify requirements..." value={taskDesc} onChange={e => setTaskDesc(e.target.value)} />
              </div>

              <div className="form-group">
                <label>Assign to Team Member *</label>
                <select className="form-input" value={taskAssignee} onChange={e => setTaskAssignee(e.target.value)} required>
                  <option value="">— Choose Member —</option>
                  {teamMembers.map(m => (
                    <option key={m.empid} value={m.empid}>{m.empname} ({m.designation || m.roleName})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label>Due Date</label>
                  <input type="date" className="form-input" value={taskDue} onChange={e => setTaskDue(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Priority</label>
                  <select className="form-input" value={taskPriority} onChange={e => setTaskPriority(e.target.value)}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAddForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Assign Task</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default TasksManagement;
