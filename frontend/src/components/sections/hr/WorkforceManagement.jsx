// frontend/src/components/sections/hr/WorkforceManagement.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../../utils/api';
import { useUI } from '../../../context/UIContext';

// Import existing lists
import EmployeesList from '../EmployeesList';
import CreatedTeams from '../CreatedTeams';

const WorkforceManagement = ({ activeTab }) => {
  const { showToast, showLoader, hideLoader, confirmAction } = useUI();

  // Team heads directory
  const [teamHeads, setTeamHeads] = useState([]);

  // Resumes list
  const [resumes, setResumes] = useState([]);
  const [uploadEmpId, setUploadEmpId] = useState('');
  const [uploadFilename, setUploadFilename] = useState('');
  const [uploadFilepath, setUploadFilepath] = useState('');
  const [uploadAts, setUploadAts] = useState('80');

  // Interactive ATS details
  const [selectedResume, setSelectedResume] = useState(null);
  const [parsedCVDetails, setParsedCVDetails] = useState(null);
  const [parsingLoading, setParsingLoading] = useState(false);

  // Training list
  const [trainings, setTrainings] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseCat, setCourseCat] = useState('Cloud');
  const [courseDur, setCourseDur] = useState('24 hours');
  const [courseAssignee, setCourseAssignee] = useState('');

  // Suggested corporate trainings based on project requirements gaps
  const [suggestedTrainings, setSuggestedTrainings] = useState([]);

  // Certificates list (Approved / Pending reviews)
  const [certs, setCerts] = useState([]);

  // Candidates & Appraisal states (M.Tech additions)
  const [candidates, setCandidates] = useState([]);
  const [appraisalEmp, setAppraisalEmp] = useState('');
  const [appraisalResult, setAppraisalResult] = useState(null);

  const fetchData = async () => {
    if (activeTab === 'hr-workforce-heads') {
      const res = await DB.fetch('get_team_heads_directory');
      if (Array.isArray(res)) setTeamHeads(res);
    } else if (activeTab === 'hr-workforce-resumes') {
      const res = await DB.fetch('get_resumes');
      const emps = await DB.fetch('get_employees');
      const cand = await DB.fetch('get_candidates');
      if (Array.isArray(res)) setResumes(res);
      if (Array.isArray(emps)) setEmployees(emps);
      if (Array.isArray(cand)) setCandidates(cand);
    } else if (activeTab === 'hr-workforce-training') {
      const res = await DB.fetch('get_training_programs');
      const emps = await DB.fetch('get_employees');
      const sugs = await DB.fetch('get_suggested_training');
      if (Array.isArray(res)) setTrainings(res);
      if (Array.isArray(emps)) setEmployees(emps);
      if (Array.isArray(sugs)) setSuggestedTrainings(sugs);
    } else if (activeTab === 'hr-workforce-certs') {
      const res = await DB.fetch('get_requests');
      if (Array.isArray(res)) {
        setCerts(res.filter(r => r.type === 'certification'));
      }
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const handleUploadResumeSubmit = async (e) => {
    e.preventDefault();
    if (!uploadEmpId || !uploadFilename || !uploadFilepath) {
      showToast('Fill in employee ID, resume name, and mock URL path.', 'warning');
      return;
    }
    showLoader('Cataloging resume file…');
    const res = await DB.post('upload_resume_db', {
      empid: parseInt(uploadEmpId),
      filename: uploadFilename,
      filepath: uploadFilepath,
      ats_score: parseInt(uploadAts)
    });
    hideLoader();

    if (res.success) {
      showToast('Resume ATS registry cataloged.', 'success');
      setUploadEmpId('');
      setUploadFilename('');
      setUploadFilepath('');
      fetchData();
    } else {
      showToast('Upload failed.', 'error');
    }
  };

  const handleParseResume = async (resume) => {
    setSelectedResume(resume);
    setParsingLoading(true);
    setParsedCVDetails(null);
    try {
      const details = await DB.fetch('parse_cv_mock', { filename: resume.filename });
      if (details) {
        setParsedCVDetails(details);
      }
    } catch (err) {
      showToast('Failed to parse resume.', 'error');
    } finally {
      setParsingLoading(false);
    }
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    if (!courseTitle) return;

    showLoader('Assigning learning program…');
    const res = await DB.post('add_training_program', {
      title: courseTitle,
      description: courseDesc,
      category: courseCat,
      duration: courseDur,
      assigned_to: courseAssignee ? parseInt(courseAssignee) : null
    });
    hideLoader();

    if (res.success) {
      showToast('Learning course registered successfully.', 'success');
      setCourseTitle('');
      setCourseDesc('');
      setCourseAssignee('');
      fetchData();
    } else {
      showToast('Assign failed.', 'error');
    }
  };

  const handleQuickAssignCourse = async (empid, cTitle, category, duration) => {
    showLoader('Assigning suggested course…');
    const res = await DB.post('add_training_program', {
      title: cTitle,
      description: 'AI recommended course based on upcoming project requirements gaps.',
      category: category,
      duration: duration,
      assigned_to: parseInt(empid)
    });
    hideLoader();
    if (res.success) {
      showToast(`Assigned "${cTitle}" to developer successfully!`, 'success');
      fetchData();
    } else {
      showToast('Assignment failed.', 'error');
    }
  };

  const handleApproveCert = (reqid) => {
    confirmAction('Approve this certificate validation request?', async () => {
      showLoader('Approving…');
      const res = await DB.post('approve_request', { reqid, notes: 'Verified and approved.' });
      hideLoader();
      if (res.success) {
        showToast('Certificate approved.', 'success');
        fetchData();
      } else {
        showToast('Approval failed.', 'error');
      }
    });
  };

  const handleRejectCert = (reqid) => {
    const notes = prompt('Enter decline notes:') || 'Does not match standards.';
    confirmAction('Reject this request?', async () => {
      showLoader('Declining…');
      const res = await DB.post('reject_request', { reqid, notes });
      hideLoader();
      if (res.success) {
        showToast('Certificate declined.', 'success');
        fetchData();
      } else {
        showToast('Action failed.', 'error');
      }
    });
  };

  const handleUpdateCandidateStatus = async (candidateid, status) => {
    showLoader('Updating candidate stage…');
    const res = await DB.post('update_candidate_status', { candidateid, status });
    hideLoader();
    if (res.success) {
      showToast(`Candidate moved to ${status}.`, 'success');
      fetchData();
    } else {
      showToast('Status update failed.', 'error');
    }
  };

  const handleCalculateAppraisal = () => {
    if (!appraisalEmp) {
      showToast('Select an employee for appraisal check.', 'warning');
      return;
    }
    const emp = employees.find(e => e.empid == appraisalEmp);
    if (!emp) return;

    const baseScore = Number(emp.rating || 8.0);
    const certFactor = Math.max(1, emp.certCount || 1);
    const bonusRecommendation = Math.round(baseScore * certFactor * 1250);
    const grade = baseScore >= 9.0 ? 'A+ (Excellent)' : baseScore >= 8.0 ? 'A (Very Good)' : 'B (Satisfactory)';

    setAppraisalResult({
      empname: emp.empname,
      designation: emp.designation,
      score: baseScore,
      certs: emp.certCount || 0,
      grade,
      bonusRecommendation
    });
    showToast('Appraisal calculation compiled successfully.', 'success');
  };

  // Render Submenus
  if (activeTab === 'hr-workforce-employees') {
    return <EmployeesList />;
  }

  if (activeTab === 'hr-workforce-teams') {
    return <CreatedTeams />;
  }

  if (activeTab === 'hr-workforce-heads') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>👨💼 Team Heads Management Directory</h3>
        <div className="tbl-wrap">
          <table className="dtable" style={{ width: '100%', fontSize: '0.86rem' }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Designation</th>
                <th>Department</th>
                <th>Leadership Rating</th>
                <th>Workload status</th>
                <th>Current Status</th>
              </tr>
            </thead>
            <tbody>
              {teamHeads.map(t => (
                <tr key={t.empid}>
                  <td style={{ fontWeight: 700 }}>{t.empname}</td>
                  <td>{t.designation}</td>
                  <td>{t.department}</td>
                  <td style={{ fontWeight: 700, color: 'var(--success)' }}>{t.rating}/10</td>
                  <td>{t.workload === 1 ? 'Busy (Assigned Project)' : 'Idle (0 projects)'}</td>
                  <td>
                    <span className={`badge badge-sm ${t.availability === 'Available' ? 'badge-green' : 'badge-yellow'}`}>
                      {t.availability}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeTab === 'hr-workforce-resumes') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', animation: 'hrFadeIn 0.3s ease' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '20px' }}>

          {/* Resumes directory */}
          <div className="card glass-card" style={{ padding: '24px', borderRadius: '16px', border: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 900, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>📄 Cataloged Resume Registry</span>
              <span style={{ fontSize: '0.72rem', background: 'var(--accent-bg)', color: 'var(--accent)', padding: '3px 8px', borderRadius: '99px', fontWeight: 700 }}>ATS Screening Active</span>
            </h3>
            <div className="tbl-wrap">
              <table className="dtable" style={{ width: '100%', fontSize: '0.84rem', borderCollapse: 'separate', borderSpacing: '0 6px' }}>
                <thead>
                  <tr>
                    {['Employee', 'Resume File', 'ATS Match Score', 'Actions'].map(h => (
                      <th key={h} style={{ padding: '10px 14px', color: 'var(--text-3)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid var(--border)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {resumes.map(r => (
                    <tr key={r.resumeid} onClick={() => handleParseResume(r)} style={{ cursor: 'pointer', background: 'var(--bg-3)', transition: 'transform 0.15s' }} className="hr-table-row">
                      <td style={{ padding: '12px 14px', fontWeight: 700, borderRadius: '8px 0 0 8px' }}>{r.empname}</td>
                      <td style={{ padding: '12px 14px', color: 'var(--text-2)', fontFamily: 'monospace' }}>{r.filename}</td>
                      <td style={{ padding: '12px 14px', fontWeight: 900, color: r.ats_score > 75 ? 'var(--success)' : 'var(--warning)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: r.ats_score > 75 ? 'var(--success)' : 'var(--warning)' }} />
                          {r.ats_score}%
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', borderRadius: '0 8px 8px 0' }}>
                        <button className="btn btn-sm btn-outline" style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 10px', fontSize: '0.74rem', height: '28px', borderRadius: '6px', cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); handleParseResume(r); }}>
                          🔍 Parse CV
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {resumes.length === 0 && <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-3)' }}>No resume records compiled.</div>}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

            {/* Upload CV Form */}
            <div className="card glass-card" style={{ padding: '24px', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: '16px' }}>➕ Register Candidate CV</h3>
              <form onSubmit={handleUploadResumeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-2)', textTransform: 'uppercase' }}>Select Employee</label>
                  <select className="form-input" style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-3)', color: 'var(--text-1)', padding: '0 10px' }} value={uploadEmpId} onChange={e => setUploadEmpId(e.target.value)} required>
                    <option value="">— Choose Member —</option>
                    {employees.map(e => <option key={e.empid} value={e.empid}>{e.empname}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-2)', textTransform: 'uppercase' }}>Resume File Name</label>
                  <input type="text" className="form-input" style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-3)', color: 'var(--text-1)', padding: '0 12px' }} placeholder="e.g. swapnil_cv.pdf" value={uploadFilename} onChange={e => setUploadFilename(e.target.value)} required />
                </div>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-2)', textTransform: 'uppercase' }}>Mock File Storage Path</label>
                  <input type="text" className="form-input" style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-3)', color: 'var(--text-1)', padding: '0 12px' }} placeholder="/uploads/resumes/swapnil.pdf" value={uploadFilepath} onChange={e => setUploadFilepath(e.target.value)} required />
                </div>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-2)' }}>
                    <span>ATS Matching Score Threshold</span>
                    <strong style={{ color: 'var(--accent)' }}>{uploadAts}%</strong>
                  </div>
                  <input type="range" min="30" max="100" className="form-input" value={uploadAts} onChange={e => setUploadAts(e.target.value)} style={{ padding: 0, height: '24px', cursor: 'pointer' }} />
                </div>
                <button type="submit" className="btn btn-primary" style={{ padding: '10px', height: '38px', border: 'none', background: 'var(--accent)', color: '#fff', borderRadius: '8px', cursor: 'pointer', fontWeight: 800 }}>Upload & Scan Resume</button>
              </form>
            </div>

            {/* Interactive ATS CV Parser panel */}
            {(selectedResume || parsingLoading) && (
              <div className="card glass-card" style={{ border: '1px solid var(--accent-glow)', background: 'rgba(255,255,255,0.02)', padding: '24px', borderRadius: '16px' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  🚀 ATS Semantic CV Analyser
                </h3>
                {parsingLoading ? (
                  <div style={{ textAlign: 'center', padding: '24px' }}>
                    <div className="loader-spin" style={{ margin: '0 auto 12px' }}></div>
                    <p style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>Executing NLP token extraction...</p>
                  </div>
                ) : parsedCVDetails ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.82rem', animation: 'hrFadeIn 0.2s ease' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-3)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                      <span style={{ fontSize: '0.74rem' }}>File: <strong>{selectedResume.filename}</strong></span>
                      <span style={{ fontSize: '0.76rem', padding: '3px 8px', borderRadius: '99px', background: 'var(--success-bg)', color: 'var(--success)', fontWeight: 800 }}>
                        ATS Grade: {parsedCVDetails.ats_score}%
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div style={{ background: 'var(--bg-3)', padding: '8px 12px', borderRadius: '8px' }}>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700 }}>Contact Email</span>
                        <div style={{ fontWeight: 600, color: 'var(--text-1)', marginTop: 2 }}>{parsedCVDetails.email}</div>
                      </div>
                      <div style={{ background: 'var(--bg-3)', padding: '8px 12px', borderRadius: '8px' }}>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-3)', fontWeight: 700 }}>Contact Mobile</span>
                        <div style={{ fontWeight: 600, color: 'var(--text-1)', marginTop: 2 }}>{parsedCVDetails.phone}</div>
                      </div>
                    </div>

                    <div>
                      <strong style={{ fontSize: '0.74rem', color: 'var(--text-2)' }}>Experience Timeline Summary</strong>
                      <div style={{ color: 'var(--text-1)', marginTop: '4px', background: 'var(--bg-3)', padding: '10px', borderRadius: '8px', borderLeft: '3px solid var(--accent)' }}>{parsedCVDetails.experience}</div>
                    </div>

                    <div>
                      <strong style={{ fontSize: '0.74rem', color: 'var(--text-2)' }}>Core Technical Skills Discovered</strong>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                        {parsedCVDetails.skills.map((s, idx) => (
                          <span key={idx} className="badge badge-sm badge-blue" style={{ background: 'rgba(56,189,248,0.1)', color: '#38bdf8', padding: '3px 8px', borderRadius: 4, fontWeight: 700 }}>{s}</span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <strong style={{ fontSize: '0.74rem', color: 'var(--text-2)' }}>Validated Sections Found</strong>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px', fontSize: '0.72rem' }}>
                        {parsedCVDetails.sections_found.map((sec, idx) => (
                          <span key={idx} style={{ background: 'var(--bg-3)', padding: '3px 8px', borderRadius: '4px', color: '#4ade80', fontWeight: 600 }}>
                            ✓ {sec}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
        {/* 📋 Recruitment Hiring Board (Applicant Kanban) (M.Tech Integration) */}
        <div className="card glass-card" style={{ gridColumn: '1 / -1', marginTop: '20px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '16px' }}>📋 Recruitment Hiring Pipeline (Applicant tracking)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            {['Applied', 'Reviewing', 'Interviewing', 'Offered', 'Rejected'].map(col => {
              const list = candidates.filter(c => c.status === col);
              return (
                <div key={col} style={{ background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px', minHeight: '240px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontWeight: 800, fontSize: '0.78rem', borderBottom: '2px solid var(--border)', paddingBottom: '6px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{col.toUpperCase()}</span>
                    <span style={{ opacity: 0.7 }}>{list.length}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                    {list.map(c => (
                      <div key={c.candidateid} style={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px', fontSize: '0.78rem' }}>
                        <div style={{ fontWeight: 700, marginBottom: '4px' }}>{c.name}</div>
                        <div style={{ color: 'var(--text-3)', fontSize: '0.68rem', marginBottom: '6px' }}>{c.skills} · {c.experience}</div>
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                          {col !== 'Applied' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              style={{ padding: '2px 6px', fontSize: '0.62rem', height: '20px', minWidth: '20px' }}
                              onClick={() => {
                                const stages = ['Applied', 'Reviewing', 'Interviewing', 'Offered', 'Rejected'];
                                const idx = stages.indexOf(col);
                                handleUpdateCandidateStatus(c.candidateid, stages[idx - 1]);
                              }}
                            >
                              ◀
                            </button>
                          )}
                          {col !== 'Rejected' && col !== 'Offered' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              style={{ padding: '2px 6px', fontSize: '0.62rem', height: '20px', minWidth: '20px' }}
                              onClick={() => {
                                const stages = ['Applied', 'Reviewing', 'Interviewing', 'Offered', 'Rejected'];
                                const idx = stages.indexOf(col);
                                handleUpdateCandidateStatus(c.candidateid, stages[idx + 1]);
                              }}
                            >
                              ▶
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {list.length === 0 && <div style={{ textAlign: 'center', fontSize: '0.7rem', color: 'var(--text-3)', margin: 'auto' }}>No applicants</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    );
  }

  if (activeTab === 'hr-workforce-training') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
        <div className="card glass-card">
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '14px' }}>🎓 Active Corporate Training Programs</h3>
          <div className="tbl-wrap">
            <table className="dtable" style={{ width: '100%', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th>Course Title</th>
                  <th>Category</th>
                  <th>Duration</th>
                  <th>Assigned Student</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {trainings.map(t => (
                  <tr key={t.courseid}>
                    <td style={{ fontWeight: 700 }}>{t.title}</td>
                    <td><span className="badge badge-sm badge-blue">{t.category}</span></td>
                    <td>{t.duration}</td>
                    <td>{t.assigneeName || 'Self Learning'}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ flex: 1, background: 'var(--bg-3)', height: '6px', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ width: `${t.learning_progress}%`, height: '100%', background: 'var(--accent)' }}></div>
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>{t.learning_progress}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Assign Course Form */}
          <div className="card glass-card">
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '14px' }}>➕ Create & Assign Course</h3>
            <form onSubmit={handleCreateCourse} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group">
                <label>Course Title *</label>
                <input type="text" className="form-input" placeholder="e.g. AWS Security Essentials" value={courseTitle} onChange={e => setCourseTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Description</label>
                <input type="text" className="form-input" placeholder="Brief details..." value={courseDesc} onChange={e => setCourseDesc(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label>Category</label>
                  <select className="form-input" value={courseCat} onChange={e => setCourseCat(e.target.value)}>
                    <option value="Cloud">Cloud</option>
                    <option value="Web Development">Web Development</option>
                    <option value="AI Skills">AI Skills</option>
                    <option value="Security">Security</option>
                    <option value="DevOps">DevOps</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Duration</label>
                  <input type="text" className="form-input" placeholder="e.g. 24 hours" value={courseDur} onChange={e => setCourseDur(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label>Assign to Developer</label>
                <select className="form-input" value={courseAssignee} onChange={e => setCourseAssignee(e.target.value)}>
                  <option value="">— Self Enrollment —</option>
                  {employees.map(e => <option key={e.empid} value={e.empid}>{e.empname}</option>)}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" style={{ padding: '10px' }}>Assign Course</button>
            </form>
          </div>

          {/* AI Skills Gap Suggested Training */}
          <div className="card glass-card" style={{ border: '1px solid var(--accent-glow)', background: 'rgba(255,255,255,0.03)' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              💡 AI Skills Gap Recommendations
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginBottom: '12px', lineHeight: 1.4 }}>
              These suggestions pair benched developers lacking required technologies for planning projects with matching courses.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {suggestedTrainings.map((s, idx) => (
                <div key={idx} style={{ background: 'var(--bg-3)', padding: '12px', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{s.empname} <span style={{ color: 'var(--text-3)', fontWeight: 'normal' }}>({s.roleName})</span></div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--error)', marginTop: '2px' }}>⚠️ Skill Gap: {s.gapTech}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--accent)', marginTop: '4px', fontWeight: 600 }}>🎓 Course: {s.courseTitle}</div>
                  </div>
                  <button className="btn btn-sm btn-outline" style={{ fontSize: '0.74rem', height: '28px', padding: '0 8px' }} onClick={() => handleQuickAssignCourse(s.empid, s.courseTitle, s.category, s.duration)}>
                    Assign
                  </button>
                </div>
              ))}
              {suggestedTrainings.length === 0 && (
                <div style={{ textAlign: 'center', padding: '12px', color: 'var(--text-3)', fontSize: '0.8rem' }}>
                  No active skills gap recommendations discovered.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 📊 Salary Appraisal & Performance Bonus Calculator (M.Tech Integration) */}
        <div className="card glass-card" style={{ gridColumn: '1 / -1', marginTop: '20px', padding: '24px', borderRadius: '16px', border: '1px solid var(--border)' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 900, marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📊 Salary Appraisal & Performance Bonus Engine</span>
            <span style={{ fontSize: '0.72rem', background: 'rgba(251,191,36,0.12)', color: '#fbbf24', padding: '3px 8px', borderRadius: '99px', fontWeight: 700 }}>MCDA Evaluator Active</span>
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '24px', alignItems: 'flex-start' }}>
            <div style={{ background: 'var(--bg-3)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <div className="form-group" style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 800, color: 'var(--text-2)' }}>Select Employee for Review</label>
                <select className="form-input" value={appraisalEmp} onChange={e => setAppraisalEmp(e.target.value)} style={{ height: '40px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-4)', color: 'var(--text-1)', padding: '0 12px', width: '100%', outline: 'none' }}>
                  <option value="">— Choose Member —</option>
                  {employees.map(e => <option key={e.empid} value={e.empid}>{e.empname} ({e.designation})</option>)}
                </select>
              </div>
              <button type="button" className="btn btn-primary" style={{ width: '100%', height: '42px', border: 'none', background: 'var(--accent)', color: '#fff', borderRadius: '8px', cursor: 'pointer', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={handleCalculateAppraisal}>
                ⚡ Compile Performance & Bonus
              </button>
            </div>
            <div>
              {appraisalResult ? (
                <div style={{
                  background: 'linear-gradient(135deg, rgba(251,191,36,0.06), rgba(108,99,255,0.03))',
                  padding: '20px', borderRadius: '12px', border: '1px solid rgba(251,191,36,0.25)',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                  animation: 'hrFadeIn 0.22s ease'
                }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: '0.96rem', fontWeight: 900, color: 'var(--text-1)', borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                    🎯 Compiled Evaluation Report: <span style={{ color: '#fbbf24' }}>{appraisalResult.empname}</span>
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-2)' }}>Role Designation:</span>
                      <strong>{appraisalResult.designation}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: 'var(--text-2)' }}>Base Performance Rating:</span>
                      <strong style={{ color: 'var(--success)', fontSize: '0.9rem' }}>{appraisalResult.score}/10</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-2)' }}>Verified Credentials:</span>
                      <strong>{appraisalResult.certs} cert(s)</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-2)' }}>Appraisal Grade Scale:</span>
                      <strong style={{ color: 'var(--accent)', textTransform: 'uppercase' }}>{appraisalResult.grade}</strong>
                    </div>
                    <hr style={{ borderColor: 'var(--border)', margin: '6px 0' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(74,222,128,0.06)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(74,222,128,0.15)' }}>
                      <span style={{ color: 'var(--text-2)', fontSize: '0.78rem', fontWeight: 600 }}>Recommended Annual Bonus:</span>
                      <strong style={{ color: 'var(--success)', fontSize: '1.2rem', fontFamily: 'monospace' }}>${appraisalResult.bonusRecommendation.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--text-3)', fontSize: '0.82rem', textAlign: 'center', padding: '20px' }}>
                  Select an employee from the dropdown and click calculate to view appraisal grades and recommended bonuses.
                </p>
              )}
            </div>
          </div>
        </div>

      </div>
    );
  }

  if (activeTab === 'hr-workforce-certs') {
    return (
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>🏆 Skill Certificates Review Center</h3>
        <div className="tbl-wrap">
          <table className="dtable" style={{ width: '100%', fontSize: '0.86rem' }}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Employee Name</th>
                <th>Certificate Details</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {certs.map(c => {
                const payload = JSON.parse(c.data || '{}');
                return (
                  <tr key={c.reqid}>
                    <td><code>#{c.reqid}</code></td>
                    <td style={{ fontWeight: 700 }}>{c.empname}</td>
                    <td>
                      <strong>{payload.name}</strong> ({payload.issuer})
                      {payload.url && <div style={{ fontSize: '0.72rem' }}><a href={payload.url} target="_blank" rel="noopener noreferrer">Link</a></div>}
                    </td>
                    <td>
                      <span className={`badge badge-sm ${c.status === 'approved' ? 'badge-green' : (c.status === 'rejected' ? 'badge-red' : 'badge-yellow')}`}>
                        {c.status}
                      </span>
                    </td>
                    <td style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                      {c.status === 'pending' && (
                        <>
                          <button className="btn btn-sm btn-success" onClick={() => handleApproveCert(c.reqid)}>Approve</button>
                          <button className="btn btn-sm btn-danger" onClick={() => handleRejectCert(c.reqid)}>Reject</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {certs.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-3)' }}>
                    No certificates await review.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Fallback for Skills Matrix Tab
  return (
    <div className="card glass-card">
      <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>🎯 Competencies & Skill Mapping Matrix</h3>
      <p style={{ fontSize: '0.85rem', color: 'var(--text-2)', lineHeight: 1.6 }}>
        Access the Skill Matrix directly inside the <a href="#" onClick={(e) => { e.preventDefault(); showToast('Direct redirecting to employee profiles directory...', 'info'); }}>Employee Directory</a> profile grids.
        Select any employee and click <strong>View Skills</strong> to catalog, add, or delete programming languages, databases, or soft skills directly.
      </p>
    </div>
  );
};

export default WorkforceManagement;
