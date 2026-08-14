// frontend/src/components/sections/MasterData.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const MasterData = () => {
  const { showToast, confirmAction, showLoader, hideLoader } = useUI();
  
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);

  // Form input states
  const [newRole, setNewRole] = useState('');
  const [newWA, setNewWA] = useState('');
  const [newTech, setNewTech] = useState('');

  const fetchAll = async () => {
    const r = await DB.fetch('get_roles');
    const w = await DB.fetch('get_workareas');
    const t = await DB.fetch('get_technologies');
    if (Array.isArray(r)) setRoles(r);
    if (Array.isArray(w)) setWorkareas(w);
    if (Array.isArray(t)) setTechs(t);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleAddRole = async (e) => {
    e.preventDefault();
    if (!newRole.trim()) return;
    showLoader('Adding role...');
    const res = await DB.post('add_role', { roledesc: newRole });
    hideLoader();
    if (res.success) {
      showToast('Role added.', 'success');
      setNewRole('');
      fetchAll();
    } else {
      showToast(res.msg || 'Failed to add role.', 'error');
    }
  };

  const handleDeleteRole = (id, desc) => {
    confirmAction(`Delete role '${desc}'?`, async () => {
      showLoader('Deleting...');
      const res = await DB.fetch('delete_role', { id });
      hideLoader();
      if (res.success) {
        showToast('Role deleted.', 'success');
        fetchAll();
      } else {
        showToast(res.msg || 'Failed to delete.', 'error');
      }
    });
  };

  const handleAddWA = async (e) => {
    e.preventDefault();
    if (!newWA.trim()) return;
    showLoader('Adding work area...');
    const res = await DB.post('add_workarea', { workareadesc: newWA });
    hideLoader();
    if (res.success) {
      showToast('Work area added.', 'success');
      setNewWA('');
      fetchAll();
    } else {
      showToast(res.msg || 'Failed to add.', 'error');
    }
  };

  const handleDeleteWA = (id, desc) => {
    confirmAction(`Delete work area '${desc}'?`, async () => {
      showLoader('Deleting...');
      const res = await DB.fetch('delete_workarea', { id });
      hideLoader();
      if (res.success) {
        showToast('Work area deleted.', 'success');
        fetchAll();
      } else {
        showToast(res.msg || 'Failed to delete.', 'error');
      }
    });
  };

  const handleAddTech = async (e) => {
    e.preventDefault();
    if (!newTech.trim()) return;
    showLoader('Adding technology...');
    const res = await DB.post('add_technology', { techdesc: newTech });
    hideLoader();
    if (res.success) {
      showToast('Technology added.', 'success');
      setNewTech('');
      fetchAll();
    } else {
      showToast(res.msg || 'Failed to add.', 'error');
    }
  };

  const handleDeleteTech = (id, desc) => {
    confirmAction(`Delete technology '${desc}'?`, async () => {
      showLoader('Deleting...');
      const res = await DB.fetch('delete_technology', { id });
      hideLoader();
      if (res.success) {
        showToast('Technology deleted.', 'success');
        fetchAll();
      } else {
        showToast(res.msg || 'Failed to delete.', 'error');
      }
    });
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
      
      {/* Roles Section */}
      <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>👑 System Roles</h3>
        
        <form onSubmit={handleAddRole} style={{ display: 'flex', gap: '8px' }}>
          <input type="text" className="form-input" placeholder="e.g. Architect" value={newRole} onChange={e => setNewRole(e.target.value)} required />
          <button type="submit" className="btn btn-primary" style={{ padding: '8px 12px' }}>Add</button>
        </form>

        <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {roles.map(r => (
            <div key={r.roleid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', background: 'var(--bg-3)', borderRadius: '6px', fontSize: '0.85rem' }}>
              <span>{r.roledesc}</span>
              <button className="btn-icon" onClick={() => handleDeleteRole(r.roleid, r.roledesc)}>🗑</button>
            </div>
          ))}
        </div>
      </div>

      {/* Work Areas Section */}
      <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>🎯 Work Areas</h3>
        
        <form onSubmit={handleAddWA} style={{ display: 'flex', gap: '8px' }}>
          <input type="text" className="form-input" placeholder="e.g. Cloud Security" value={newWA} onChange={e => setNewWA(e.target.value)} required />
          <button type="submit" className="btn btn-primary" style={{ padding: '8px 12px' }}>Add</button>
        </form>

        <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {workareas.map(w => (
            <div key={w.workareaid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', background: 'var(--bg-3)', borderRadius: '6px', fontSize: '0.85rem' }}>
              <span>{w.workareadesc}</span>
              <button className="btn-icon" onClick={() => handleDeleteWA(w.workareaid, w.workareadesc)}>🗑</button>
            </div>
          ))}
        </div>
      </div>

      {/* Technologies Section */}
      <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>💻 Technologies</h3>
        
        <form onSubmit={handleAddTech} style={{ display: 'flex', gap: '8px' }}>
          <input type="text" className="form-input" placeholder="e.g. Kubernetes" value={newTech} onChange={e => setNewTech(e.target.value)} required />
          <button type="submit" className="btn btn-primary" style={{ padding: '8px 12px' }}>Add</button>
        </form>

        <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {techs.map(t => (
            <div key={t.techid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', background: 'var(--bg-3)', borderRadius: '6px', fontSize: '0.85rem' }}>
              <span>{t.techdesc}</span>
              <button className="btn-icon" onClick={() => handleDeleteTech(t.techid, t.techdesc)}>🗑</button>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default MasterData;
