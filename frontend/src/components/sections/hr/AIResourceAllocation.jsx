// frontend/src/components/sections/hr/AIResourceAllocation.jsx
// ═══ INDUSTRIAL PREMIUM REDESIGN v4.0 ═══
import React, { useState, useEffect } from 'react';
import { DB } from '../../../utils/api';
import { useUI } from '../../../context/UIContext';

const AIResourceAllocation = ({ activeTab }) => {
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();
  
  const [projects, setProjects] = useState([]);
  const [selectedProjId, setSelectedProjId] = useState('');
  const [currentProj, setCurrentProj] = useState(null);
  
  // AI analysis results
  const [analyzedSkills, setAnalyzedSkills] = useState(null);
  const [teamHeads, setTeamHeads] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);

  const fetchProjects = async () => {
    const list = await DB.fetch('get_projects');
    if (Array.isArray(list)) {
      setProjects(list.filter(p => p.status === 'planning' || p.status === 'awaiting_team'));
    }
  };

  useEffect(() => {
    fetchProjects();
    // Reset state when tab changes
    setSelectedProjId('');
    setCurrentProj(null);
    setAnalyzedSkills(null);
    setTeamHeads([]);
    setEmployees([]);
  }, [activeTab]);

  const handleProjectChange = (projid) => {
    setSelectedProjId(projid);
    const proj = projects.find(p => p.projectid == projid);
    setCurrentProj(proj || null);
    setAnalyzedSkills(null);
    setTeamHeads([]);
    setEmployees([]);
  };

  const handleAnalyzeProject = async () => {
    if (!selectedProjId) {
      showToast('Select a project first.', 'warning');
      return;
    }
    setLoadingAnalysis(true);
    showLoader('Analyzing project scope and tags…');
    const res = await DB.fetch('team_head_analyze_skills', { projectid: selectedProjId });
    hideLoader();
    setLoadingAnalysis(false);

    if (res.success && Array.isArray(res.skills)) {
      setAnalyzedSkills(res.skills);
      showToast('Project competencies mapped successfully.', 'success');
    } else {
      showToast('Failed to analyze project details.', 'error');
    }
  };

  const handleFindTeamHeads = async () => {
    if (!selectedProjId) return;
    setLoadingAnalysis(true);
    showLoader('Matching suitable team leaders…');
    const res = await DB.fetch('recommend_team_heads', { projectid: selectedProjId });
    hideLoader();
    setLoadingAnalysis(false);

    if (res.success && Array.isArray(res.recommendations)) {
      setTeamHeads(res.recommendations);
      showToast('AI Leadership ranking loaded.', 'success');
    } else {
      showToast('Recommendation model failed.', 'error');
    }
  };

  const handleFindEmployees = async () => {
    if (!selectedProjId) return;
    setLoadingAnalysis(true);
    showLoader('Finding compatible benched developers…');
    const res = await DB.fetch('recommend_employees', { projectid: selectedProjId });
    hideLoader();
    setLoadingAnalysis(false);

    if (res.success && Array.isArray(res.recommendations)) {
      setEmployees(res.recommendations);
      showToast('AI Employee ranking loaded.', 'success');
    } else {
      showToast('Recommendation model failed.', 'error');
    }
  };

  const handleAssignTeamHead = (empid, name) => {
    confirmAction(`Assign '${name}' as Team Head for '${currentProj.name}'?`, async () => {
      showLoader('Assigning Team Head…');
      const res = await DB.post('update_project_payment', {
        projectid: currentProj.projectid,
        project_payment: currentProj.project_payment || 0,
        team_head_bonus: currentProj.team_head_bonus || 0,
        team_head_empid: empid
      });
      hideLoader();
      if (res.success) {
        showToast('Team Head successfully assigned.', 'success');
        fetchProjects();
        setSelectedProjId('');
        setCurrentProj(null);
        setTeamHeads([]);
      } else {
        showToast('Assignment failed.', 'error');
      }
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, animation: 'hrFadeIn 0.3s ease' }}>
      
      {/* Selector Card */}
      <div className="card">
        <div className="card-hd">
          <div className="card-title">🤖 AI Resource Allocation Wizard</div>
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="form-group" style={{ flex: 1, minWidth: 250, margin: 0 }}>
            <label>Select Project Pipeline</label>
            <select className="form-input" value={selectedProjId} onChange={e => handleProjectChange(e.target.value)}>
              <option value="">— Select Planning Project —</option>
              {projects.map(p => <option key={p.projectid} value={p.projectid}>{p.name} (Client: {p.client})</option>)}
            </select>
          </div>

          {activeTab === 'hr-ai-analyze' && (
            <button className="btn btn-primary" onClick={handleAnalyzeProject} disabled={!selectedProjId || loadingAnalysis}>
              🤖 Analyze Competencies
            </button>
          )}

          {activeTab === 'hr-ai-teamhead' && (
            <button className="btn btn-primary" onClick={handleFindTeamHeads} disabled={!selectedProjId || loadingAnalysis}>
              👤 Recommend Team Heads
            </button>
          )}

          {activeTab === 'hr-ai-employee' && (
            <button className="btn btn-primary" onClick={handleFindEmployees} disabled={!selectedProjId || loadingAnalysis}>
              👥 Recommend Developers
            </button>
          )}
        </div>
      </div>

      {/* Results View - Analyze project */}
      {activeTab === 'hr-ai-analyze' && analyzedSkills && (
        <div className="card">
          <div className="card-hd">
            <div className="card-title">🎯 Competencies Required Matrix</div>
          </div>
          <div className="tbl-wrap">
            <table className="dtable">
              <thead>
                <tr>
                  <th>Recommended Role</th>
                  <th>Core Technology</th>
                  <th>Target Work Area</th>
                  <th>Target Exp</th>
                  <th>WA Rating Req</th>
                  <th>Tech Rating Req</th>
                </tr>
              </thead>
              <tbody>
                {analyzedSkills.map((s, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 850 }}>{s.roleName}</td>
                    <td><span className="badge badge-blue">{s.techName}</span></td>
                    <td>{s.areaName}</td>
                    <td style={{ fontWeight: 700 }}>{s.exp} yrs</td>
                    <td><span className="badge badge-purple">{s.wa_skill_lvl}/10</span></td>
                    <td><span className="badge badge-purple">{s.tech_skill_lvl}/10</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Results View - Recommend Team Head */}
      {activeTab === 'hr-ai-teamhead' && teamHeads.length > 0 && (
        <div className="card">
          <div className="card-hd">
            <div className="card-title">👤 AI Recommended Team Leaders</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {teamHeads.map((t, idx) => {
              const matchesMin = t.matchPercent >= 80;
              return (
                <div key={t.empid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 14, background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)', borderLeft: `4px solid ${matchesMin ? 'var(--success)' : 'var(--warning)'}` }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Rank #{idx + 1}: {t.empname}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-3)', marginTop: 4 }}>
                      Dept: {t.department} &bull; Designation: {t.designation} &bull; Workload: <span style={{ color: 'var(--accent-2)' }}>{t.workload}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 900, color: 'var(--success)' }}>{t.matchPercent}% Match</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-3)' }}>Confidence: {t.confidence}%</div>
                    </div>
                    <button className="btn btn-primary btn-sm" onClick={() => handleAssignTeamHead(t.empid, t.empname)}>
                      Assign Head
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Results View - Recommend Employees */}
      {activeTab === 'hr-ai-employee' && employees.length > 0 && (
        <div className="card">
          <div className="card-hd">
            <div className="card-title">👥 AI Recommended Benched Developers</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {employees.map((e, idx) => {
              const matchesMin = e.matchPercent >= 80;
              return (
                <div key={e.empid} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 14, background: 'var(--bg-3)', borderRadius: 'var(--r-md)', border: '1px solid var(--border)', borderLeft: `4px solid ${matchesMin ? 'var(--success)' : 'var(--warning)'}` }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Rank #{idx + 1}: {e.empname}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-3)', marginTop: 4 }}>
                      Role: {e.designation} &bull; Dept: {e.department} &bull; Perf Score: <strong style={{ color: 'var(--success)' }}>{e.performanceRating}/10</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 900, color: 'var(--success)' }}>{e.matchPercent}% Match</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-3)' }}>Confidence: {e.confidence}%</div>
                    </div>
                    <span className="badge badge-muted">Available</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
};

export default AIResourceAllocation;
