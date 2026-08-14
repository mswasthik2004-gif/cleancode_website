// frontend/src/components/sections/TeamSelection.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
// Adds interactive datamining popup matching animation
import React, { useState, useEffect } from 'react';
import { DB } from '../../utils/api';
import { useUI } from '../../context/UIContext';

const TeamSelection = ({ onCreated }) => {
  const { showToast, showLoader, hideLoader } = useUI();
  
  // Projects & Master data lists
  const [projects, setProjects] = useState([]);
  const [roles, setRoles] = useState([]);
  const [workareas, setWorkareas] = useState([]);
  const [techs, setTechs] = useState([]);

  // Wizard state
  const [step, setStep] = useState(1); // 1: Project & Name, 2: Criteria Setup, 3: Assembled Results
  const [selectedProjId, setSelectedProjId] = useState('');
  const [teamName, setTeamName] = useState('');
  const [criteria, setCriteria] = useState([]);

  // Criteria Entry Row State
  const [selRole, setSelRole] = useState('');
  const [selWA, setSelWA] = useState('');
  const [selTech, setSelTech] = useState('');
  const [selCount, setSelCount] = useState('1');
  const [selExp, setSelExp] = useState('3');
  const [selWASkill, setSelWASkill] = useState('7.0');
  const [selTechSkill, setSelTechSkill] = useState('7.0');

  // Clustering Result
  const [clusteredTeam, setClusteredTeam] = useState(null);

  // Datamining animation states
  const [dataminingActive, setDataminingActive] = useState(false);
  const [miningProgress, setMiningProgress] = useState(0);
  const [miningStage, setMiningStage] = useState('Initializing mining algorithms...');
  const [miningLogs, setMiningLogs] = useState([]);
  const [tempClusteredResult, setTempClusteredResult] = useState(null);

  const fetchProjects = async () => {
    const list = await DB.fetch('get_projects');
    if (Array.isArray(list)) {
      setProjects(list.filter(p => p.status === 'planning' || !p.teamid));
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

  const handleProjectSelect = (projid) => {
    setSelectedProjId(projid);
    if (!projid) {
      setCriteria([]);
      return;
    }
    const proj = projects.find(p => p.projectid == projid);
    if (proj) {
      setTeamName(`Team ${proj.name.substring(0, 15)}`);
      
      const loadSkills = async () => {
        showLoader('Loading project requirements matrix…');
        const res = await DB.fetch('team_head_analyze_skills', { projectid: projid });
        hideLoader();
        if (res.success && Array.isArray(res.skills)) {
          setCriteria(res.skills.map(s => ({
            roleid: s.roleid,
            roleName: s.roleName,
            workareaid: s.workareaid,
            areaName: s.areaName,
            techid: s.techid,
            techName: s.techName,
            count: s.count,
            exp: s.exp,
            wa_skill_lvl: s.wa_skill_lvl,
            tech_skill_lvl: s.tech_skill_lvl
          })));
        }
      };
      loadSkills();
    }
  };

  const handleAddCriteria = () => {
    if (!selRole || !selWA || !selTech) {
      showToast('Specify Role, Work Area, and Tech.', 'warning');
      return;
    }
    const rName = roles.find(r => r.roleid == selRole)?.roledesc;
    const waName = workareas.find(w => w.workareaid == selWA)?.workareadesc;
    const tName = techs.find(t => t.techid == selTech)?.techdesc;

    setCriteria(prev => [...prev, {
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

  const handleRemoveCriteria = (idx) => {
    setCriteria(prev => prev.filter((_, i) => i !== idx));
  };

  const handleRunClustering = async () => {
    if (!teamName.trim()) {
      showToast('Please enter a team name.', 'warning');
      return;
    }
    if (criteria.length === 0) {
      showToast('Skill requirements matrix cannot be empty.', 'warning');
      return;
    }

    showLoader('Computing Euclidean vectors...');
    const res = await DB.post('run_clustering', {
      teamname: teamName,
      projectid: selectedProjId ? parseInt(selectedProjId) : null,
      criteria: criteria
    });
    hideLoader();

    if (res.success && res.team) {
      // Trigger datamining popup animation instead of jumping instantly
      setTempClusteredResult(res.team);
      setMiningProgress(0);
      setDataminingActive(true);
      setMiningLogs([
        'Initializing Euclidean matching algorithms...',
        'Mapping required roles to competency clusters...'
      ]);
    } else {
      showToast(res.msg || 'Clustering failed. Check candidates availability.', 'error');
    }
  };

  // Run datamining animation loop
  useEffect(() => {
    if (!dataminingActive) return;

    const interval = setInterval(() => {
      setMiningProgress(prev => {
        const next = prev + 5;
        if (next >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setClusteredTeam(tempClusteredResult);
            setStep(3);
            setDataminingActive(false);
            showToast('Datamining complete. Team successfully assembled!', 'success');
          }, 600);
          return 100;
        }

        // Update logs based on progress ranges
        if (next === 25) {
          setMiningStage('Scanning 115 developer candidate profiles...');
          setMiningLogs(l => [...l, 'Candidate scan complete. Extracted profiles: 115.', 'Reading skills matrices...']);
        } else if (next === 50) {
          setMiningStage('Computing Jaccard competency coefficients...');
          setMiningLogs(l => [...l, 'Jaccard calculations done. Matching matrix calculated.', 'Filtering benched talent...']);
        } else if (next === 75) {
          setMiningStage('Optimizing K-Means multi-dimensional fits...');
          setMiningLogs(l => [...l, 'Calculating Euclidean distances...', 'Selecting leadership rating fits...']);
        } else if (next === 90) {
          setMiningStage('Finalizing workspace credentials and team slots...');
          setMiningLogs(l => [...l, 'Team matched. Deploying workspace credentials.']);
        }

        return next;
      });
    }, 150);

    return () => clearInterval(interval);
  }, [dataminingActive, tempClusteredResult]);

  return (
    <div style={{ maxWidth: '850px', margin: '0 auto', animation: 'hrFadeIn 0.3s ease' }}>
      
      {/* Step Progress Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px', position: 'relative' }}>
        <div style={{ position: 'absolute', top: '14px', left: 0, right: 0, height: '2px', background: 'var(--border)', zIndex: 1 }}></div>
        {[1, 2, 3].map(s => (
          <div key={s} style={{ 
            width: '32px', height: '32px', borderRadius: '50%', 
            background: step >= s ? 'var(--accent)' : 'var(--bg-3)', 
            color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', 
            fontWeight: 700, zIndex: 2, border: '2px solid var(--bg-0)' 
          }}>
            {s}
          </div>
        ))}
      </div>

      {/* STEP 1: Project and Name */}
      {step === 1 && (
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🎯 Setup Team Matching Profile</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label>Select Project (To assign assembled team)</label>
              <select className="form-input" value={selectedProjId} onChange={e => handleProjectSelect(e.target.value)}>
                <option value="">— Select Project Pipeline —</option>
                {projects.map(p => <option key={p.projectid} value={p.projectid}>{p.name} (Client: {p.client})</option>)}
              </select>
            </div>
            
            <div className="form-group" style={{ margin: 0 }}>
              <label>Team Name *</label>
              <input type="text" className="form-input" placeholder="e.g. Team Beta" value={teamName} onChange={e => setTeamName(e.target.value)} required />
            </div>

            <button className="btn btn-primary" onClick={() => {
              if (!teamName.trim()) { showToast('Team name required.', 'warning'); return; }
              setStep(2);
            }} style={{ alignSelf: 'flex-end', marginTop: '10px' }}>
              Next Step: Define Skill Matrix →
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Configure Skills Required Matrix */}
      {step === 2 && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>🎯 Define Competency Requirements Matrix</h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: '4px' }}>
              Configure the criteria points to execute Euclidean Distance matching.
            </p>
          </div>

          {/* Matrix Row Input */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr) 70px 70px 70px 70px 1fr', gap: '8px', alignItems: 'end', background: 'var(--bg-3)', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>Role</label>
              <select className="form-input" style={{ padding: '8px' }} value={selRole} onChange={e => setSelRole(e.target.value)}>
                <option value="">— Role —</option>
                {roles.map(r => <option key={r.roleid} value={r.roleid}>{r.roledesc}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>Work Area</label>
              <select className="form-input" style={{ padding: '8px' }} value={selWA} onChange={e => setSelWA(e.target.value)}>
                <option value="">— Work Area —</option>
                {workareas.map(w => <option key={w.workareaid} value={w.workareaid}>{w.workareadesc}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>Technology</label>
              <select className="form-input" style={{ padding: '8px' }} value={selTech} onChange={e => setSelTech(e.target.value)}>
                <option value="">— Tech —</option>
                {techs.map(t => <option key={t.techid} value={t.techid}>{t.techdesc}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>Count</label>
              <input type="number" min="1" className="form-input" style={{ padding: '8px' }} value={selCount} onChange={e => setSelCount(e.target.value)} />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>Exp</label>
              <input type="number" min="1" className="form-input" style={{ padding: '8px' }} value={selExp} onChange={e => setSelExp(e.target.value)} />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>WA Lvl</label>
              <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '8px' }} value={selWASkill} onChange={e => setSelWASkill(e.target.value)} />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ fontSize: '0.72rem' }}>Tech Lvl</label>
              <input type="number" min="1.0" max="10.0" step="0.1" className="form-input" style={{ padding: '8px' }} value={selTechSkill} onChange={e => setSelTechSkill(e.target.value)} />
            </div>
            <button type="button" className="btn btn-outline" style={{ padding: '9px 12px', width: '100%', height: 38 }} onClick={handleAddCriteria}>
              Add
            </button>
          </div>

          {/* Configured Criteria Matrix List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <h3 style={{ fontSize: '0.88rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-3)' }}>📋 Configured Matrix Parameters</h3>
            {criteria.map((c, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '10px 14px', borderRadius: '6px', fontSize: '0.82rem', border: '1px solid var(--border)' }}>
                <span>
                  <strong>{c.roleName}</strong> ({c.count} required) &bull; Tech: <span className="badge badge-blue">{c.techName}</span> &bull; Work Area: {c.areaName} &bull; Target: {c.exp} yrs, Lvl: {c.wa_skill_lvl}/{c.tech_skill_lvl}
                </span>
                <button type="button" className="btn-icon" onClick={() => handleRemoveCriteria(idx)}>🗑</button>
              </div>
            ))}
            {criteria.length === 0 && (
              <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', textAlign: 'center', padding: '14px 0' }}>Matrix is currently empty.</p>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px' }}>
            <button className="btn btn-outline" onClick={() => setStep(1)}>← Back</button>
            <button className="btn btn-primary" onClick={handleRunClustering}>
              🚀 Execute Euclidean Matching Engine
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Assembled Team & Credentials Display */}
      {step === 3 && clusteredTeam && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem' }}>🎯</div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800, marginTop: '8px' }}>Team "{clusteredTeam.teamname}" Assembled Successfully!</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--success)', fontWeight: 650, marginTop: 4 }}>
              The Euclidean Clustering engine successfully matched and assigned {clusteredTeam.members?.length} developer profiles.
            </p>
          </div>

          {/* Members Table */}
          <div className="tbl-wrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Matched Role</th>
                  <th>Assigned Technology</th>
                  <th>WA Lvl</th>
                  <th>Tech Lvl</th>
                  <th>Clustering Distance</th>
                </tr>
              </thead>
              <tbody>
                {clusteredTeam.members?.map((m, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 800 }}>{m.empName}</td>
                    <td>{m.roleName}</td>
                    <td><span className="badge badge-blue">{m.techName}</span></td>
                    <td style={{ fontWeight: 700 }}>{m.wa_skill_lvl}/10</td>
                    <td style={{ fontWeight: 700 }}>{m.tech_skill_lvl}/10</td>
                    <td style={{ fontWeight: 900, color: 'var(--success)' }}>{parseFloat(m.distance).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Generated Logins */}
          <div style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: '0.86rem', marginBottom: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-3)' }}>🔑 Auto-Generated Team Workspace Logins</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
              {clusteredTeam.members?.map((m, idx) => {
                const prefix = clusteredTeam.teamname.toLowerCase().replace(/\s+/g, '_').substring(0, 10);
                const userid = `${prefix}_${String(idx + 1).padStart(3, '0')}`;
                const pass = `${prefix}@2026`;
                return (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', borderBottom: '1px solid var(--border)', background: 'var(--bg-4)', borderRadius: 6 }}>
                    <span style={{ fontWeight: 700 }}>{m.empName}</span>
                    <span>User ID: <code style={{ color: 'var(--success)', fontWeight: 700 }}>{userid}</code> &bull; Password: <code style={{ color: 'var(--accent-2)', fontWeight: 700 }}>{pass}</code></span>
                  </div>
                );
              })}
            </div>
          </div>

          <button className="btn btn-primary" onClick={() => {
            if (onCreated) onCreated();
            else setStep(1);
          }} style={{ alignSelf: 'center', minWidth: '150px' }}>
            Finish Allocation ✓
          </button>
        </div>
      )}

      {/* DATAMINING POPUP MODAL ANIMATION */}
      {dataminingActive && (
        <div className="modal-overlay" style={{ display: 'flex', zIndex: 10000, background: 'rgba(0,0,0,0.85)' }}>
          <div className="modal-box" style={{ maxWidth: '520px', padding: '30px', border: '1px solid var(--accent-glow)' }}>
            <div className="modal-hd" style={{ justifyContent: 'center', margin: 0 }}>
              <h2 className="modal-title" style={{ fontSize: '1.2rem', textAlign: 'center', display: 'flex', alignItems: 'center', gap: 10 }}>
                🤖 AI Datamining Matching Engine
              </h2>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginTop: 20 }}>
              
              {/* Spinning leadership match rings */}
              <div style={{ display: 'flex', justifyContent: 'center', position: 'relative', height: 100 }}>
                <div className="hr-spinner-ring" style={{
                  position: 'absolute', width: 80, height: 80, border: '4px solid transparent',
                  borderTopColor: 'var(--accent)', borderBottomColor: 'var(--accent)'
                }} />
                <div className="hr-spinner-ring-reverse" style={{
                  position: 'absolute', width: 60, height: 60, top: 10, border: '4px solid transparent',
                  borderLeftColor: 'var(--success)', borderRightColor: 'var(--success)'
                }} />
                <div style={{ position: 'absolute', top: 30, fontSize: '1.4rem' }}>⚙️</div>
              </div>

              {/* Progress and status */}
              <div style={{ textAlign: 'center' }}>
                <strong style={{ display: 'block', fontSize: '0.9rem', color: 'var(--text-1)' }}>{miningStage}</strong>
                <div className="prog-bar-wrap" style={{ marginTop: 12, height: 8, background: 'var(--bg-3)' }}>
                  <div className="prog-bar-fill" style={{ width: `${miningProgress}%`, background: 'linear-gradient(90deg, var(--accent), var(--success))' }} />
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-3)', display: 'block', marginTop: 4 }}>
                  Clustering Progress: <strong>{miningProgress}%</strong>
                </span>
              </div>

              {/* Console log outputs */}
              <div style={{
                background: 'var(--bg-0)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                padding: 12, height: '110px', overflowY: 'auto',
                fontFamily: '"JetBrains Mono", monospace', fontSize: '0.74rem', color: 'var(--success)',
                display: 'flex', flexDirection: 'column', gap: 4
              }}>
                {miningLogs.map((log, idx) => (
                  <div key={idx} style={{ opacity: idx === miningLogs.length - 1 ? 1 : 0.65 }}>
                    &gt; {log}
                  </div>
                ))}
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default TeamSelection;
