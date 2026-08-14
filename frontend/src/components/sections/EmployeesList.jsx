// frontend/src/components/sections/EmployeesList.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';
import { useAuth } from '../../context/AuthContext';

const EmployeesList = () => {
  const { session } = useAuth();
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();

  // Data states
  const [employees, setEmployees] = useState([]);
  const [filteredEmployees, setFilteredEmployees] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Detail modal state
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [empProfiles, setEmpProfiles] = useState([]);
  const [empCerts, setEmpCerts] = useState([]);
  const [empExps, setEmpExps] = useState([]);
  
  // Master data for adding profiles
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);
  
  // Add Profile form states
  const [formRoleId, setFormRoleId] = useState('');
  const [formWAId, setFormWAId] = useState('');
  const [formTechId, setFormTechId] = useState('');
  const [formWASkill, setFormWASkill] = useState('7.0');
  const [formTechSkill, setFormTechSkill] = useState('7.0');
  const [formExp, setFormExp] = useState('3');

  const fetchEmployees = async () => {
    const list = await DB.fetch('get_employees');
    if (Array.isArray(list)) {
      setEmployees(list);
      setFilteredEmployees(list);
    }
  };

  const fetchMasterData = async () => {
    const r = await DB.fetch('get_roles');
    const w = await DB.fetch('get_workareas');
    const t = await DB.fetch('get_technologies');
    if (Array.isArray(r)) setRoles(r);
    if (Array.isArray(w)) setWorkareas(w);
    if (Array.isArray(t)) setTechs(t);
  };

  useEffect(() => {
    fetchEmployees();
    fetchMasterData();
  }, []);

  // Filter employees when search query changes
  useEffect(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) {
      setFilteredEmployees(employees);
    } else {
      const filtered = employees.filter(e => 
        e.empname.toLowerCase().includes(q) || 
        (e.designation || '').toLowerCase().includes(q) || 
        (e.department || '').toLowerCase().includes(q) || 
        e.email.toLowerCase().includes(q)
      );
      setFilteredEmployees(filtered);
    }
  }, [searchQuery, employees]);

  const loadEmployeeDetails = async (emp) => {
    setSelectedEmp(emp);
    
    // Fetch skill profiles
    const profs = await DB.fetch('get_employee_profiles', { empid: emp.empid });
    if (Array.isArray(profs)) setEmpProfiles(profs);

    // Fetch approved certs
    const certs = await DB.fetch('get_certs', { empid: emp.empid, status: 'approved' });
    if (Array.isArray(certs)) setEmpCerts(certs);

    // Fetch approved experiences
    const exps = await DB.fetch('get_experiences', { empid: emp.empid, status: 'approved' });
    if (Array.isArray(exps)) setEmpExps(exps);
  };

  const handleAddSkillProfile = async (e) => {
    e.preventDefault();
    if (!formRoleId || !formWAId || !formTechId) {
      showToast('Please select role, work area, and technology.', 'warning');
      return;
    }

    showLoader('Adding skill profile...');
    const res = await DB.post('add_skill_profile', {
      empid: selectedEmp.empid,
      roleid: parseInt(formRoleId),
      workareaid: parseInt(formWAId),
      techid: parseInt(formTechId),
      wa_skill_lvl: parseFloat(formWASkill),
      tech_skill_lvl: parseFloat(formTechSkill),
      exp: parseInt(formExp)
    });
    hideLoader();

    if (res.success) {
      showToast('Skill profile entry added.', 'success');
      // Reload skill profiles list
      const profs = await DB.fetch('get_employee_profiles', { empid: selectedEmp.empid });
      if (Array.isArray(profs)) setEmpProfiles(profs);
      // Reset form
      setFormRoleId('');
      setFormWAId('');
      setFormTechId('');
    } else {
      showToast(res.msg || 'Failed to add profile.', 'error');
    }
  };

  const handleDeleteProfile = (memberid) => {
    confirmAction('Are you sure you want to delete this skill profile entry?', async () => {
      showLoader('Deleting...');
      const res = await DB.fetch('delete_skill_profile', { id: memberid });
      hideLoader();
      if (res.success) {
        showToast('Skill profile deleted.', 'success');
        const profs = await DB.fetch('get_employee_profiles', { empid: selectedEmp.empid });
        if (Array.isArray(profs)) setEmpProfiles(profs);
      } else {
        showToast(res.msg || 'Deletion failed.', 'error');
      }
    });
  };

  const handleDeleteEmployee = (empid, name) => {
    confirmAction(`Are you sure you want to delete employee '${name}' and all associated credentials?`, async () => {
      showLoader('Deleting employee record...');
      const res = await DB.fetch('delete_employee', { id: empid });
      hideLoader();
      if (res.success) {
        showToast('Employee profile deleted.', 'success');
        fetchEmployees();
        setSelectedEmp(null);
      } else {
        showToast(res.msg || 'Deletion failed.', 'error');
      }
    });
  };

  const canEdit = selectedEmp && (session.role === 'admin' || session.role === 'hr' || session.empid == selectedEmp.empid);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Search Header Row */}
      <div className="card glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '20px', flexWrap: 'wrap', padding: '16px 24px' }}>
        <div style={{ flex: 1, minWidth: '260px' }}>
          <input
            type="text"
            className="form-input"
            placeholder="🔍 Search employees by name, department, designation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>
          Showing {filteredEmployees.length} of {employees.length} employees
        </div>
      </div>

      {/* Directory Grid */}
      <div className="tbl-wrap card glass-card">
        <table className="dtable" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Avatar</th>
              <th>Name</th>
              <th>Email</th>
              <th>Department</th>
              <th>Designation</th>
              <th>Base Role</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.map(e => (
              <tr key={e.empid}>
                <td>
                  <div className="avatar av-emp">{e.avatar || 'E'}</div>
                </td>
                <td style={{ fontWeight: 600 }}>{e.empname}</td>
                <td>{e.email}</td>
                <td>{e.department || '—'}</td>
                <td>{e.designation || '—'}</td>
                <td>{e.roleName || '—'}</td>
                <td style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                  <button className="btn btn-sm btn-outline" onClick={() => loadEmployeeDetails(e)}>
                    👁 View Skills
                  </button>
                  {session.role === 'admin' && (
                    <button className="btn btn-sm btn-danger" onClick={() => handleDeleteEmployee(e.empid, e.empname)}>
                      ⏻ Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filteredEmployees.length === 0 && (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-3)' }}>
                  No employees found matching the query.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Details Modal */}
      {selectedEmp && (
        <div className="modal-overlay active" onClick={() => setSelectedEmp(null)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box modal-wide" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '850px', width: '90%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>👤 Competency Profile — {selectedEmp.empname}</h2>
              <button className="btn btn-sm btn-outline" onClick={() => setSelectedEmp(null)}>✕ Close</button>
            </div>
            
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Basic Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr', gap: '16px', background: 'var(--bg-3)', padding: '16px', borderRadius: '10px' }}>
                <div className="avatar av-emp" style={{ width: '64px', height: '64px', fontSize: '1.4rem' }}>{selectedEmp.avatar}</div>
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{selectedEmp.empname}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-2)', marginTop: '4px' }}>Designation: {selectedEmp.designation || '—'}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>Department: {selectedEmp.department || '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>📧 {selectedEmp.email}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-2)', marginTop: '4px' }}>📞 {selectedEmp.phone || '—'}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>📅 Joined: {selectedEmp.doj || '—'}</div>
                </div>
              </div>

              {/* Skills and Portals Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
                
                {/* Competency Skill Grid */}
                <div>
                  <h3 style={{ marginBottom: '10px', fontSize: '0.95rem', textTransform: 'uppercase', color: 'var(--text-2)' }}>🎯 Competency Skill Profiles</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '300px', overflowY: 'auto' }}>
                    {empProfiles.length === 0 ? (
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-3)', padding: '10px 0' }}>No competency profiles mapped to this employee.</p>
                    ) : (
                      empProfiles.map(p => (
                        <div key={p.memberid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: 'var(--bg-3)', borderRadius: '8px' }}>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{p.roleName} &bull; <span style={{ color: 'var(--accent)' }}>{p.techName}</span></div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-2)', marginTop: '4px' }}>Work Area: {p.areaName} &bull; Exp: {p.exp} yrs</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-3)' }}>WA Lvl: {p.wa_skill_lvl} &bull; Tech Lvl: {p.tech_skill_lvl}</div>
                          </div>
                          {canEdit && (
                            <button className="btn-icon" title="Remove Skill" onClick={() => handleDeleteProfile(p.memberid)}>🗑</button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Certifications and Experiences */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  
                  {/* Certifications */}
                  <div>
                    <h3 style={{ marginBottom: '8px', fontSize: '0.95rem', textTransform: 'uppercase', color: 'var(--text-2)' }}>🏆 Approved Certifications ({empCerts.length})</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto' }}>
                      {empCerts.map(c => (
                        <div key={c.certid} style={{ fontSize: '0.82rem', padding: '8px', background: 'var(--bg-3)', borderRadius: '6px' }}>
                          <strong>{c.name}</strong> ({c.issuer}) &bull; <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.75rem' }}>Link</a>
                        </div>
                      ))}
                      {empCerts.length === 0 && <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>No certificates verified.</p>}
                    </div>
                  </div>

                  {/* Experiences */}
                  <div>
                    <h3 style={{ marginBottom: '8px', fontSize: '0.95rem', textTransform: 'uppercase', color: 'var(--text-2)' }}>💼 Work History ({empExps.length})</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto' }}>
                      {empExps.map(x => (
                        <div key={x.expid} style={{ fontSize: '0.82rem', padding: '8px', background: 'var(--bg-3)', borderRadius: '6px' }}>
                          <strong>{x.role}</strong> at {x.company} ({x.from_date} to {x.to_date || 'Present'})
                        </div>
                      ))}
                      {empExps.length === 0 && <p style={{ fontSize: '0.8rem', color: 'var(--text-3)' }}>No previous experiences verified.</p>}
                    </div>
                  </div>

                </div>

              </div>

              {/* Add Competency Profile Form */}
              {canEdit && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
                  <h3 style={{ marginBottom: '14px', fontSize: '0.95rem', textTransform: 'uppercase', color: 'var(--text-2)' }}>➕ Add Competency Profile Entry</h3>
                  <form onSubmit={handleAddSkillProfile} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr) 80px 80px 80px 1fr', gap: '10px', alignItems: 'end' }}>
                    <div className="form-group">
                      <label style={{ fontSize: '0.7rem' }}>Role</label>
                      <select className="form-input" style={{ padding: '8px' }} value={formRoleId} onChange={(e) => setFormRoleId(e.target.value)}>
                        <option value="">— Select Role —</option>
                        {roles.map(r => <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: '0.7rem' }}>Work Area</label>
                      <select className="form-input" style={{ padding: '8px' }} value={formWAId} onChange={(e) => setFormWAId(e.target.value)}>
                        <option value="">— Select Area —</option>
                        {workareas.map(w => <option key={w.workareaid} value={w.workareaid}>{w.workareadesc}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: '0.7rem' }}>Technology</label>
                      <select className="form-input" style={{ padding: '8px' }} value={formTechId} onChange={(e) => setFormTechId(e.target.value)}>
                        <option value="">— Select Tech —</option>
                        {techs.map(t => <option key={t.techid} value={t.techid}>{t.techdesc}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: '0.7rem' }}>WA Lvl</label>
                      <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '8px' }} value={formWASkill} onChange={(e) => setFormWASkill(e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: '0.7rem' }}>Tech Lvl</label>
                      <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '8px' }} value={formTechSkill} onChange={(e) => setFormTechSkill(e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label style={{ fontSize: '0.7rem' }}>Exp (Yrs)</label>
                      <input type="number" min="1" max="25" className="form-input" style={{ padding: '8px' }} value={formExp} onChange={(e) => setFormExp(e.target.value)} />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ padding: '9px', width: '100%' }}>Add</button>
                  </form>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default EmployeesList;
