// frontend/src/components/sections/PaymentsAndBonuses.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const PaymentsAndBonuses = () => {
  const { showToast, showLoader, hideLoader } = useUI();
  const [projects, setProjects] = useState([]);
  const [selectedProj, setSelectedProj] = useState(null);
  const [payment, setPayment] = useState('0.00');
  const [bonus, setBonus] = useState('0.00');
  const [showModal, setShowModal] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const fetchProjects = async () => {
    const list = await DB.fetch('get_projects');
    if (Array.isArray(list)) {
      setProjects(list);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleOpenEdit = (proj) => {
    setSelectedProj(proj);
    setPayment(proj.project_payment || '0.00');
    setBonus(proj.team_head_bonus || '0.00');
    setIsDirty(false);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    if (isDirty) {
      if (!window.confirm('You have unsaved changes. Are you sure you want to close?')) return;
    }
    setShowModal(false);
    setIsDirty(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    showLoader('Updating budgets…');
    const res = await DB.post('update_project_payment', {
      projectid: selectedProj.projectid,
      project_payment: parseFloat(payment),
      team_head_bonus: parseFloat(bonus)
    });
    hideLoader();

    if (res.success) {
      showToast('Payment & bonus budgets updated.', 'success');
      setShowModal(false);
      setIsDirty(false);
      fetchProjects();
    } else {
      showToast(res.msg || 'Update failed.', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      <div className="card glass-card tbl-wrap">
        <table className="dtable" style={{ width: '100%', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Project Name</th>
              <th>Client</th>
              <th>Project Budget</th>
              <th>Team Leader Bonus</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {projects.map(p => (
              <tr key={p.projectid}>
                <td><code>#{p.projectid}</code></td>
                <td style={{ fontWeight: 700 }}>{p.name}</td>
                <td>{p.client}</td>
                <td style={{ fontWeight: 600 }}>₹{parseFloat(p.project_payment || 0).toLocaleString('en-IN')}</td>
                <td style={{ fontWeight: 600, color: 'var(--success)' }}>₹{parseFloat(p.team_head_bonus || 0).toLocaleString('en-IN')}</td>
                <td style={{ textAlign: 'center' }}>
                  <button className="btn btn-sm btn-outline" onClick={() => handleOpenEdit(p)}>
                    💰 Adjust Budget
                  </button>
                </td>
              </tr>
            ))}
            {projects.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-3)' }}>No projects mapped.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && selectedProj && (
        <div className="modal-overlay active" onClick={handleCloseModal} style={{ display: 'flex', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, alignItems: 'center', justifyContent: 'center' }}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: '450px', width: '90%' }}>
            <div className="modal-hd" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <h2>💰 Adjust Budgets — {selectedProj.name}</h2>
              <button className="btn btn-sm btn-outline" onClick={handleCloseModal}>✕</button>
            </div>
            
            <form onSubmit={handleSubmit} className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group">
                <label>Project Payment Budget (INR)</label>
                <input
                  type="number" min="0" max="99999999" step="0.01"
                  className="form-input" value={payment}
                  onChange={e => { setPayment(e.target.value); setIsDirty(true); }}
                />
              </div>

              <div className="form-group">
                <label>Team Leader Allocated Bonus (INR)</label>
                <input
                  type="number" min="0" max="9999999" step="0.01"
                  className="form-input" value={bonus}
                  onChange={e => { setBonus(e.target.value); setIsDirty(true); }}
                />
                {parseFloat(bonus) > parseFloat(payment) * 0.5 && parseFloat(payment) > 0 && (
                  <div style={{ fontSize: '0.76rem', color: '#fbbf24', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    ⚠️ Bonus exceeds 50% of project budget — please review.
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={handleCloseModal}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default PaymentsAndBonuses;
