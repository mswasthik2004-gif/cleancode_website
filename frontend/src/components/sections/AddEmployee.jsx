// frontend/src/components/sections/AddEmployee.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const AddEmployee = ({ onCreated }) => {
  const { showToast, showLoader, hideLoader } = useUI();
  
  // Roles list
  const [roles, setRoles] = useState([]);
  
  // Form fields
  const [empname, setEmpname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [doj, setDoj] = useState(new Date().toISOString().split('T')[0]);
  const [department, setDepartment] = useState('Engineering');
  const [designation, setDesignation] = useState('Software Engineer');
  const [roleid, setRoleid] = useState('');

  useEffect(() => {
    const fetchRoles = async () => {
      const list = await DB.fetch('get_roles');
      if (Array.isArray(list)) {
        setRoles(list);
      }
    };
    fetchRoles();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!empname || !email || !roleid) {
      showToast('Name, Email, and Base Role are required.', 'warning');
      return;
    }

    showLoader('Registering new employee...');
    const res = await DB.post('add_employee', {
      empname,
      email,
      phone,
      doj,
      department,
      designation,
      roleid: parseInt(roleid)
    });
    hideLoader();

    if (res.success) {
      showToast(res.msg || 'Employee record created successfully.', 'success');
      // Reset form
      setEmpname('');
      setEmail('');
      setPhone('');
      setRoleid('');
      if (onCreated) onCreated();
    } else {
      showToast(res.msg || 'Failed to create employee.', 'error');
    }
  };

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto' }}>
      <div className="card glass-card" style={{ padding: '28px' }}>
        <h2 style={{ marginBottom: '20px', fontSize: '1.25rem', fontWeight: 800 }}>➕ Add New Employee Profile</h2>
        
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          <div className="form-group">
            <label htmlFor="emp-name">Employee Full Name *</label>
            <input
              type="text"
              id="emp-name"
              className="form-input"
              placeholder="e.g. John Doe"
              value={empname}
              onChange={(e) => setEmpname(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label htmlFor="emp-email">Corporate Email *</label>
              <input
                type="email"
                id="emp-email"
                className="form-input"
                placeholder="john.doe@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="emp-phone">Phone Number</label>
              <input
                type="tel"
                id="emp-phone"
                className="form-input"
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label htmlFor="emp-doj">Date of Joining</label>
              <input
                type="date"
                id="emp-doj"
                className="form-input"
                value={doj}
                onChange={(e) => setDoj(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="emp-role">Base Role assignment *</label>
              <select
                id="emp-role"
                className="form-input"
                value={roleid}
                onChange={(e) => setRoleid(e.target.value)}
                required
              >
                <option value="">— Select Base Competency Role —</option>
                {roles.map(r => (
                  <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label htmlFor="emp-dept">Department</label>
              <input
                type="text"
                id="emp-dept"
                className="form-input"
                placeholder="e.g. Engineering"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="emp-desig">Designation</label>
              <input
                type="text"
                id="emp-desig"
                className="form-input"
                placeholder="e.g. Senior Frontend Dev"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
              />
            </div>
          </div>

          <p style={{ fontSize: '0.78rem', color: 'var(--text-3)' }}>
            * Setting up this record will automatically generate login credentials (e.g. User ID: <code>emp_0XX</code>, Password: <code>emp@12345</code>) and dispatch an onboarding notification.
          </p>

          <button type="submit" className="btn btn-primary" style={{ padding: '12px', marginTop: '10px', fontSize: '0.95rem', fontWeight: 700 }}>
            🚀 Create Employee & Credentials
          </button>

        </form>
      </div>
    </div>
  );
};

export default AddEmployee;
