// frontend/src/components/sections/ProjectsList.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const ProjectsList = () => {
  const { session } = useAuth();
  const { showToast, confirmAction, showLoader, hideLoader, showModal } = useUI();
  
  const [projects, setProjects] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [selectedProjForLogs, setSelectedProjForLogs] = useState(null);
  const [showLogsModal, setShowLogsModal] = useState(false);

  // New Project Form
  const [showAddModal, setShowAddModal] = useState(false);
  const [projName, setProjName] = useState('');
  const [projClient, setProjClient] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTopic, setProjTopic] = useState('');
  const [projStart, setProjStart] = useState('');
  const [projEnd, setProjEnd] = useState('');
  const [projMaxEmp, setProjMaxEmp] = useState('10');
  
  // Required Skills configuration inside New Project form
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);
  const [reqSkills, setReqSkills] = useState([]);
  
  // Single Skill Entry State
  const [selRole, setSelRole] = useState('');
  const [selWA, setSelWA] = useState('');
  const [selTech, setSelTech] = useState('');
  const [selCount, setSelCount] = useState('1');
  const [selExp, setSelExp] = useState('3');
  const [selWASkill, setSelWASkill] = useState('7.0');
  const [selTechSkill, setSelTechSkill] = useState('7.0');

  const fetchProjects = async () => {
    const list = await DB.fetch('get_projects');
    if (Array.isArray(list)) {
      setProjects(list);
    }
  };

  const fetchMasters = async () => {
    const r = await DB.fetch('get_roles');
    const w = await DB.fetch('get_workareas');
    const t = await DB.fetch('get_technologies');
    if (Array.isArray(r)) setRoles(r);
    if (Array.isArray(w)) setWorkareas(w);
    if (Array.isArray(t)) setTechs(t);
  };

  useEffect(() => {
    fetchProjects();
    fetchMasters();
  }, []);

  const handleOpenAuditLogs = async (proj) => {
    showLoader('Fetching audit logs…');
    const logs = await DB.fetch('get_project_audit_logs', { projectid: proj.projectid });
    hideLoader();
    if (Array.isArray(logs)) {
      setAuditLogs(logs);
      setSelectedProjForLogs(proj);
      setShowLogsModal(true);
    } else {
      showToast('Failed to fetch logs.', 'error');
    }
  };

  const handleAcceptProposal = (projid) => {
    confirmAction('Are you sure you want to accept this project proposal?', async () => {
      showLoader('Accepting project...');
      const res = await DB.post('accept_project', { projectid: projid });
      hideLoader();
      if (res.success) {
        showToast('Project proposal accepted.', 'success');
        fetchProjects();
      } else {
        showToast(res.msg || 'Action failed.', 'error');
      }
    });
  };

  const handleRejectProposal = (projid) => {
    const notes = prompt('Please enter rejection notes / reason:');
    if (notes === null) return;
    confirmAction('Reject this proposal?', async () => {
      showLoader('Rejecting project...');
      const res = await DB.post('reject_project', { projectid: projid, notes: notes });
      hideLoader();
      if (res.success) {
        showToast('Project proposal rejected.', 'success');
        fetchProjects();
      } else {
        showToast(res.msg || 'Action failed.', 'error');
      }
    });
  };

  const handleDeleteProject = (projid, projName) => {
    confirmAction(`Are you sure you want to delete project "${projName}"?`, async () => {
      showLoader('Deleting project...');
      const res = await DB.post('delete_project', { projectid: projid });
      hideLoader();
      if (res.success) {
        showToast('Project deleted successfully.', 'success');
        fetchProjects();
      } else {
        showToast(res.msg || 'Failed to delete project.', 'error');
      }
    });
  };

  const handleDeleteAllProjects = () => {
    confirmAction('Are you sure you want to DELETE ALL PROJECTS in the system?', async () => {
      showLoader('Deleting all projects...');
      const res = await DB.post('delete_all_projects', {});
      hideLoader();
      if (res.success) {
        showToast('All projects deleted successfully.', 'success');
        fetchProjects();
      } else {
        showToast(res.msg || 'Failed to delete projects.', 'error');
      }
    });
  };

  const handleAddSkillEntry = () => {
    if (!selRole || !selWA || !selTech) {
      showToast('Please specify Role, Work Area, and Technology.', 'warning');
      return;
    }
    const rName = roles.find(r => r.roleid == selRole)?.roledesc;
    const waName = workareas.find(w => w.workareaid == selWA)?.workareadesc;
    const tName = techs.find(t => t.techid == selTech)?.techdesc;

    setReqSkills(prev => [...prev, {
      roleid: parseInt(selRole),
      roleName: rName,
      workareaid: parseInt(selWA),
      areaName: waName,
      techid: parseInt(selTech),
      techName: tName,
      count: parseInt(selCount),
      exp: parseInt(selExp),
      wa_skill_lvl: parseFloat(selWASkill),
      tech_skill_lvl: parseFloat(selTechSkill)
    }]);

    setSelRole('');
    setSelWA('');
    setSelTech('');
  };

  const handleRemoveSkillEntry = (idx) => {
    setReqSkills(prev => prev.filter((_, i) => i !== idx));
  };

  const handleCreateProjectSubmit = async (e) => {
    e.preventDefault();
    if (!projName || !projClient) {
      showToast('Project name and client required.', 'warning');
      return;
    }
    if (!projStart) {
      showToast('Start Date is required.', 'warning');
      return;
    }
    if (!projEnd) {
      showToast('End Date is required.', 'warning');
      return;
    }
    const start = new Date(projStart);
    const end = new Date(projEnd);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      showToast('Please enter valid dates.', 'warning');
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (start < today) {
      showToast('Start Date cannot be in the past.', 'warning');
      return;
    }
    if (end <= start) {
      showToast('End Date must be after the Start Date.', 'warning');
      return;
    }

    showLoader('Creating project profile...');
    const res = await DB.post('create_project', {
      name: projName,
      client: projClient,
      description: projDesc,
      topic: projTopic,
      startdate: projStart || null,
      enddate: projEnd || null,
      max_employees: parseInt(projMaxEmp),
      skills: reqSkills
    });
    hideLoader();

    if (res.success) {
      showToast('Project created successfully.', 'success');
      setShowAddModal(false);
      // Reset
      setProjName('');
      setProjClient('');
      setProjDesc('');
      setProjTopic('');
      setProjStart('');
      setProjEnd('');
      setProjMaxEmp('10');
      setReqSkills([]);
      fetchProjects();
    } else {
      showToast(res.msg || 'Project creation failed.', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Header Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>📋 Project Directory</h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          {projects.length > 0 && (
            <button className="btn btn-danger btn-outline" onClick={handleDeleteAllProjects}>
              🗑️ Clear All Projects
            </button>
          )}
          {(session.role === 'hr' || session.role === 'admin') && (
            <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
              ➕ Create New Project
            </button>
          )}
        </div>
      </div>

      {/* Projects Directory Table */}
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Project Name</th>
              <th>Client</th>
              <th>Team Assigned</th>
              <th>Team Leader</th>
              <th>Date Range</th>
              <th>Status</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {projects.map(p => {
              const statusColors = {
                pending: 'badge-yellow',
                planning: 'badge-blue',
                awaiting_team: 'badge-yellow',
                active: 'badge-green',
                completed: 'badge-purple',
                rejected: 'badge-red'
              };
              const statusLabels = {
                pending: '⏳ Proposal',
                planning: '🔵 Planning',
                awaiting_team: '⏳ Awaiting Team',
                active: '🟢 Active',
                completed: '✔ Completed',
                rejected: '❌ Rejected'
              };
              const cls = statusColors[p.status] || 'badge-muted';
              const txt = statusLabels[p.status] || p.status;

              return (
                <tr key={p.projectid}>
                  <td><code>#{p.projectid}</code></td>
                  <td style={{ fontWeight: 700 }}>{p.name}</td>
                  <td>{p.client}</td>
                  <td>{p.teamname || <span style={{ color: 'var(--text-3)' }}>No team</span>}</td>
                  <td>{p.teamHeadName || <span style={{ color: 'var(--text-3)' }}>Unassigned</span>}</td>
                  <td style={{ fontSize: '0.8rem' }}>
                    {p.startdate ? `${p.startdate} to ${p.enddate}` : '—'}
                  </td>
                  <td><span className={`badge ${cls}`}>{txt}</span></td>
                  <td style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                    <button className="btn btn-sm btn-outline" onClick={() => handleOpenAuditLogs(p)}>
                      📄 History
                    </button>
                    {session.role === 'hr' && p.status === 'pending' && (
                      <>
                        <button className="btn btn-sm btn-success" onClick={() => handleAcceptProposal(p.projectid)}>
                          Accept
                        </button>
                        <button className="btn btn-sm btn-danger" onClick={() => handleRejectProposal(p.projectid)}>
                          Reject
                        </button>
                      </>
                    )}
                    <button className="btn btn-sm btn-danger" onClick={() => handleDeleteProject(p.projectid, p.name)} title="Delete Project">
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              );
            })}
            {projects.length === 0 && (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '24px' }}>
                  No projects in system.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* History Log Modal */}
      {showLogsModal && selectedProjForLogs && (
        <div className="modal-overlay active" onClick={() => setShowLogsModal(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '700px', width: '90%' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>📜 Audit History — {selectedProjForLogs.name}</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowLogsModal(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ maxHeight: '350px', overflowY: 'auto' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {auditLogs.map(l => (
                  <div key={l.logid} style={{ background: 'var(--bg-3)', padding: '12px', borderRadius: '8px', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontWeight: 600 }}>
                      <span style={{ color: 'var(--accent)' }}>⚡ {l.action}</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>{l.timestamp}</span>
                    </div>
                    <div>{l.details}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: '4px', textAlign: 'right' }}>Performed by: {l.performed_by}</div>
                  </div>
                ))}
                {auditLogs.length === 0 && <p style={{ color: 'var(--text-3)', textAlign: 'center' }}>No audit history records found.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {showAddModal && (
        <div className="modal-overlay active" onClick={() => setShowAddModal(false)} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '850px', width: '90%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>➕ Create New Project Profile</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setShowAddModal(false)}>✕</button>
            </div>
            
            <form onSubmit={handleCreateProjectSubmit} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div className="form-group">
                  <label>Project Name *</label>
                  <input type="text" className="form-input" placeholder="e.g. NextGen Web portal" value={projName} onChange={e => setProjName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Client Name *</label>
                  <input type="text" className="form-input" placeholder="e.g. Acme Corp" value={projClient} onChange={e => setProjClient(e.target.value)} required />
                </div>
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea className="form-input" style={{ minHeight: '60px' }} value={projDesc} onChange={e => setProjDesc(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
                <div className="form-group">
                  <label>Topic / Domain</label>
                  <input type="text" className="form-input" value={projTopic} onChange={e => setProjTopic(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Start Date *</label>
                  <input type="date" className="form-input" value={projStart} onChange={e => setProjStart(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>End Date *</label>
                  <input type="date" className="form-input" value={projEnd} onChange={e => setProjEnd(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label>Max Employees</label>
                  <input type="number" min="1" max="50" className="form-input" value={projMaxEmp} onChange={e => setProjMaxEmp(e.target.value)} />
                </div>
              </div>

              {/* Skill Matrix Builder */}
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                <h3 style={{ fontSize: '0.9rem', marginBottom: '10px' }}>🎯 Required Team Competency Matrix</h3>
                
                {/* Entry form */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1.2fr) 60px 60px 80px 80px 1fr', gap: '8px', alignItems: 'end', marginBottom: '12px' }}>
                  <div className="form-group">
                    <select className="form-input" style={{ padding: '6px' }} value={selRole} onChange={e => setSelRole(e.target.value)}>
                      <option value="">— Role —</option>
                      {roles.map(r => <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <select className="form-input" style={{ padding: '6px' }} value={selWA} onChange={e => setSelWA(e.target.value)}>
                      <option value="">— Work Area —</option>
                      {workareas.map(w => <option key={w.workareaid} value={w.workareaid}>{w.workareadesc}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <select className="form-input" style={{ padding: '6px' }} value={selTech} onChange={e => setSelTech(e.target.value)}>
                      <option value="">— Tech —</option>
                      {techs.map(t => <option key={t.techid} value={t.techid}>{t.techdesc}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <input type="number" min="1" className="form-input" style={{ padding: '6px' }} value={selCount} onChange={e => setSelCount(e.target.value)} title="Count" />
                  </div>
                  <div className="form-group">
                    <input type="number" min="1" className="form-input" style={{ padding: '6px' }} value={selExp} onChange={e => setSelExp(e.target.value)} title="Exp" />
                  </div>
                  <div className="form-group">
                    <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '6px' }} value={selWASkill} onChange={e => setSelWASkill(e.target.value)} title="WA skill" />
                  </div>
                  <div className="form-group">
                    <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '6px' }} value={selTechSkill} onChange={e => setSelTechSkill(e.target.value)} title="Tech skill" />
                  </div>
                  <button type="button" className="btn btn-outline" style={{ padding: '7px' }} onClick={handleAddSkillEntry}>
                    Add
                  </button>
                </div>

                {/* Added Skills List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '150px', overflowY: 'auto' }}>
                  {reqSkills.map((s, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '8px 12px', borderRadius: '6px', fontSize: '0.82rem' }}>
                      <span>
                        <strong>{s.roleName}</strong> ({s.count} required) &bull; Tech: {s.techName} &bull; WA: {s.areaName} &bull; Exp: {s.exp} yrs &bull; WA Lvl: {s.wa_skill_lvl} &bull; Tech Lvl: {s.tech_skill_lvl}
                      </span>
                      <button type="button" className="btn-icon" onClick={() => handleRemoveSkillEntry(idx)}>🗑</button>
                    </div>
                  ))}
                  {reqSkills.length === 0 && <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>No requirements added to matrix.</p>}
                </div>

              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">🚀 Launch Project Profile</button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default ProjectsList;
