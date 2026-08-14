// frontend/src/components/sections/hr/AnalyticsPanel.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../../utils/api';
import { useUI } from '../../../context/UIContext';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
  AreaChart,
  Area,
  CartesianGrid
} from 'recharts';

const CHART_COLORS = ['#6c63ff', '#38bdf8', '#4ade80', '#fbbf24', '#f87171', '#a78bfa', '#ec4899'];

const AnalyticsPanel = ({ activeTab }) => {
  const { showToast } = useUI();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // ── STATE & VALUES FOR MCDA SIMULATOR ────────────────────────
  const [wSkill, setWSkill] = useState(40);
  const [wCert, setWCert] = useState(15);
  const [wPerf, setWPerf] = useState(25);
  const [wExp, setWExp] = useState(20);
  const [wPenalty, setWPenalty] = useState(30);

  useEffect(() => {
    const fetchAnalytics = async () => {
      setLoading(true);
      const res = await DB.fetch('get_hr_analytics');
      if (res) {
        setData(res);
      }
      setLoading(false);
    };
    fetchAnalytics();
  }, [activeTab]);

  const handleExportCSV = (reportName) => {
    let csvContent = "data:text/csv;charset=utf-8,";
    
    if (reportName === 'employees') {
      csvContent += "Metric,Count\n";
      data.availability?.forEach(item => {
        csvContent += `"${item.name}",${item.value}\n`;
      });
    } else if (reportName === 'skills') {
      csvContent += "Skill Technology,Count\n";
      data.skillsDist?.forEach(item => {
        csvContent += `"${item.name}",${item.value}\n`;
      });
    } else {
      csvContent += "Category,Quantity\n";
      data.projectStatusDist?.forEach(item => {
        csvContent += `"${item.name}",${item.value}\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `cleancode_${reportName}_report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Report '${reportName}' downloaded as CSV.`, 'success');
  };

  if (loading || !data) return <div className="loader-box"><div className="loader-spin"></div><p>Rendering analytics boards…</p></div>;

  if (activeTab === 'hr-analytics-workforce') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* Row 1: Pie and Donut */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
          
          <div className="card glass-card">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '14px' }}>👥 Employee Availability Ratio</h3>
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={data.availability} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                    {data.availability?.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card glass-card">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '14px' }}>🏢 Department Distribution</h3>
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={data.deptDist} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {data.deptDist?.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[(index + 2) % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>

        {/* Row 2: Bar charts */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
          
          <div className="card glass-card">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '14px' }}>💻 Technology Skills Concentration</h3>
            <div style={{ width: '100%', height: '260px' }}>
              <ResponsiveContainer>
                <BarChart data={data.skillsDist} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="skillsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6c63ff" stopOpacity={0.85}/>
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.15}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-3)" fontSize={11} />
                  <YAxis stroke="var(--text-3)" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-2)', borderColor: 'var(--border)', color: 'var(--text-1)', borderRadius: 8 }} />
                  <Bar dataKey="value" fill="url(#skillsGrad)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card glass-card">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '14px' }}>💼 Experience Level Brackets</h3>
            <div style={{ width: '100%', height: '260px' }}>
              <ResponsiveContainer>
                <BarChart data={data.expLevelDist} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.85}/>
                      <stop offset="95%" stopColor="#4ade80" stopOpacity={0.15}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-3)" fontSize={10} />
                  <YAxis stroke="var(--text-3)" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-2)', borderColor: 'var(--border)', color: 'var(--text-1)', borderRadius: 8 }} />
                  <Bar dataKey="value" fill="url(#expGrad)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>

      </div>
    );
  }

  if (activeTab === 'hr-analytics-projects') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '20px' }}>
          
          <div className="card glass-card">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '14px' }}>📋 Project Pipeline Statuses</h3>
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={data.projectStatusDist} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" label>
                    {data.projectStatusDist?.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[(index + 3) % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card glass-card">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '14px' }}>📈 Monthly Project Operations</h3>
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <AreaChart data={data.monthlyCompletion} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="areaCompleted" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4ade80" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#4ade80" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="areaActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6c63ff" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#6c63ff" stopOpacity={0.0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-3)" fontSize={11} />
                  <YAxis stroke="var(--text-3)" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-2)', borderColor: 'var(--border)', color: 'var(--text-1)', borderRadius: 8 }} />
                  <Legend />
                  <Area type="monotone" dataKey="completed" stroke="#4ade80" strokeWidth={2} fill="url(#areaCompleted)" />
                  <Area type="monotone" dataKey="active" stroke="#6c63ff" strokeWidth={2} fill="url(#areaActive)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>
      </div>
    );
  }

  // ── VALUES FOR MCDA SIMULATOR (State moved to top) ────────────────────────

  const applyPreset = (preset) => {
    if (preset === 'burnout') {
      setWSkill(30); setWCert(10); setWPerf(20); setWExp(10); setWPenalty(80);
    } else if (preset === 'quality') {
      setWSkill(45); setWCert(20); setWPerf(25); setWExp(10); setWPenalty(10);
    } else if (preset === 'bench') {
      setWSkill(20); setWCert(10); setWPerf(10); setWExp(10); setWPenalty(100);
    } else {
      setWSkill(40); setWCert(15); setWPerf(25); setWExp(20); setWPenalty(30);
    }
  };

  const SIMULATION_EMPLOYEES = [
    { name: "Aarav Sharma", designation: "Senior Architect", skillMatch: 95, certs: 5, performance: 9.6, workload: 1, expYears: 12 },
    { name: "Priya Patel", designation: "Frontend Engineer", skillMatch: 85, certs: 1, performance: 8.2, workload: 0, expYears: 3 },
    { name: "Rohan Das", designation: "DevOps Specialist", skillMatch: 40, certs: 6, performance: 9.0, workload: 0, expYears: 7 },
    { name: "Sneha Reddy", designation: "Mid-level Developer", skillMatch: 75, certs: 2, performance: 6.8, workload: 0, expYears: 5 },
    { name: "Vikram Malhotra", designation: "Lead Consultant", skillMatch: 90, certs: 3, performance: 9.4, workload: 1, expYears: 10 },
    { name: "Ananya Rao", designation: "Junior Developer", skillMatch: 60, certs: 0, performance: 7.5, workload: 0, expYears: 1 }
  ];

  // Calculate dynamic MCDA scores (aligned with Dissertation Chapter 5.1.2)
  const simCandidates = SIMULATION_EMPLOYEES.map(emp => {
    // 1. SkillScore (Jaccard percentage)
    const skillScore = emp.skillMatch;
    
    // 2. CertScore = min(100, certsCount * 25)
    const certScore = Math.min(100, emp.certs * 25);
    
    // 3. RankScore (Trainee/Junior=40, Mid=60, Senior=80, Lead Architect/Consultant=90+)
    const rankScore = emp.designation === "Senior Architect" ? 90 
      : (emp.designation === "Lead Consultant" ? 90 
      : (emp.designation === "DevOps Specialist" ? 80 
      : (emp.designation === "Mid-level Developer" ? 60 
      : 40)));
      
    // 4. PerfScore = performanceRating * 10
    const perfScore = emp.performance * 10;
    
    const totalWeight = wSkill + wCert + wPerf + wExp;
    const baseScore = totalWeight > 0 
      ? ((skillScore * wSkill) + (certScore * wCert) + (perfScore * wPerf) + (rankScore * wExp)) / totalWeight
      : 0;
      
    // Apply penalty
    const penaltyVal = emp.workload === 1 ? wPenalty : 0;
    const finalScore = Math.max(0, Math.min(100, baseScore - penaltyVal));
    
    return {
      ...emp,
      baseScore: Math.round(baseScore),
      penalty: Math.round(penaltyVal),
      score: Math.round(finalScore)
    };
  }).sort((a, b) => b.score - a.score);

  // Dynamic diagnostics based on weights
  const topCandidate = simCandidates[0];
  const simWarnings = [];
  
  if (topCandidate && topCandidate.workload === 1 && wPenalty < 40) {
    simWarnings.push({
      type: 'danger',
      title: '🔥 High Burnout & Double-Booking Risk',
      desc: `The top recommended candidate is '${topCandidate.name}' (Senior), who is already allocated to another project. Increase the Workload Penalty weight to prioritize benched developers.`
    });
  }
  
  if (topCandidate && topCandidate.skillMatch < 70 && wSkill < 30) {
    simWarnings.push({
      type: 'warning',
      title: '⚠️ Technical Skill Gap Deficit',
      desc: `The top pick has only a ${topCandidate.skillMatch}% skill overlap with project requirements. Increase the Jaccard Skill Overlap weight to ensure technical alignment.`
    });
  }

  if (wCert < 10) {
    simWarnings.push({
      type: 'info',
      title: '📋 Credentials Verification Bypassed',
      desc: 'Certification weights are too low. The match engine might assign uncertified developers over employees with verified professional credentials.'
    });
  }

  if (wPerf > 55) {
    simWarnings.push({
      type: 'warning',
      title: '🔒 Performance Exclusion Bias',
      desc: 'Performance history is weighted heavily. Highly-performing seniors will be selected repeatedly while benched junior staff are permanently excluded.'
    });
  }

  if (activeTab === 'hr-analytics-ai') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* Header Introduction */}
        <div className="card glass-card" style={{ padding: '20px', borderRadius: '16px' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 900, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🤖 MCDA Multi-Criteria Match Weight Simulator</span>
            <span style={{ fontSize: '0.7rem', background: 'rgba(167, 139, 250, 0.15)', color: '#a78bfa', padding: '3px 8px', borderRadius: '99px', fontWeight: 800 }}>Decision Sandbox</span>
          </h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-2)', lineHeight: 1.5, margin: 0 }}>
            Simulate and adjust weight parameters for the Multi-Criteria Decision Analysis (MCDA) team selection algorithm. 
            Drag sliders in real-time to watch candidate suitability indexes adapt and identify potential allocation risks.
          </p>
        </div>

        {/* Simulator Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '20px' }}>
          
          {/* Controls Panel */}
          <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
              <strong style={{ fontSize: '0.88rem' }}>⚙️ Parameter Controls</strong>
              <div style={{ display: 'flex', gap: '4px' }}>
                {['default', 'burnout', 'quality', 'bench'].map(p => (
                  <button key={p} onClick={() => applyPreset(p)} style={{
                    padding: '3px 6px', fontSize: '0.64rem', fontWeight: 700, borderRadius: '4px',
                    border: 'none', cursor: 'pointer', background: 'var(--bg-3)', color: 'var(--text-2)', textTransform: 'capitalize'
                  }}>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Slider 1 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ color: '#38bdf8' }}>Jaccard Skill Overlap Weight</span>
                  <span>{wSkill}%</span>
                </div>
                <input type="range" min="0" max="100" value={wSkill} onChange={e => setWSkill(Number(e.target.value))} style={{ cursor: 'pointer' }} />
              </div>

              {/* Slider 2 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ color: '#ec4899' }}>Professional Certifications Weight</span>
                  <span>{wCert}%</span>
                </div>
                <input type="range" min="0" max="100" value={wCert} onChange={e => setWCert(Number(e.target.value))} style={{ cursor: 'pointer' }} />
              </div>

              {/* Slider 3 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ color: '#4ade80' }}>Performance Review Weight</span>
                  <span>{wPerf}%</span>
                </div>
                <input type="range" min="0" max="100" value={wPerf} onChange={e => setWPerf(Number(e.target.value))} style={{ cursor: 'pointer' }} />
              </div>

              {/* Slider 4 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ color: '#a78bfa' }}>Experience / Seniority Weight</span>
                  <span>{wExp}%</span>
                </div>
                <input type="range" min="0" max="100" value={wExp} onChange={e => setWExp(Number(e.target.value))} style={{ cursor: 'pointer' }} />
              </div>

              {/* Slider 5 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ color: '#f87171' }}>Workload Restraint Penalty</span>
                  <span>{wPenalty}%</span>
                </div>
                <input type="range" min="0" max="100" value={wPenalty} onChange={e => setWPenalty(Number(e.target.value))} style={{ cursor: 'pointer' }} />
              </div>
            </div>

            {/* AI Diagnosis Output */}
            <div style={{ background: 'var(--bg-3)', padding: '14px', borderRadius: '12px', border: '1px dashed var(--border)', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: '120px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>🤖 Real-Time Allocation Risk Diagnostics</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '150px', overflowY: 'auto' }}>
                {simWarnings.map((w, idx) => (
                  <div key={idx} style={{ 
                    padding: '8px 10px', borderRadius: '6px', fontSize: '0.74rem',
                    background: w.type === 'danger' ? 'rgba(248,113,113,0.08)' : w.type === 'warning' ? 'rgba(251,191,36,0.08)' : 'rgba(56,189,248,0.08)',
                    borderLeft: `3px solid ${w.type === 'danger' ? '#f87171' : w.type === 'warning' ? '#fbbf24' : '#38bdf8'}`
                  }}>
                    <strong style={{ color: w.type === 'danger' ? '#f87171' : w.type === 'warning' ? '#fbbf24' : '#38bdf8', display: 'block', marginBottom: 2 }}>{w.title}</strong>
                    <div style={{ color: 'var(--text-2)', fontSize: '0.7rem' }}>{w.desc}</div>
                  </div>
                ))}
                {simWarnings.length === 0 && (
                  <div style={{ color: '#4ade80', fontWeight: 700, fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 6, margin: 'auto 0' }}>
                    ✅ Allocation weights balanced. No critical allocation risks detected.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Results Table & Chart */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* Live Rankings Card */}
            <div className="card glass-card" style={{ padding: '20px' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: '12px' }}>📊 Sorted Suitability Index Rankings</h3>
              <div className="tbl-wrap">
                <table style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 4px', color: 'var(--text-3)' }}>Rank</th>
                      <th style={{ textAlign: 'left', padding: '6px 4px', color: 'var(--text-3)' }}>Name</th>
                      <th style={{ textAlign: 'left', padding: '6px 4px', color: 'var(--text-3)' }}>Role</th>
                      <th style={{ textAlign: 'center', padding: '6px 4px', color: 'var(--text-3)' }}>Workload</th>
                      <th style={{ textAlign: 'center', padding: '6px 4px', color: 'var(--text-3)' }}>Jaccard Match</th>
                      <th style={{ textAlign: 'right', padding: '6px 4px', color: 'var(--text-3)' }}>MCDA Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simCandidates.map((c, idx) => (
                      <tr key={c.name} style={{ borderBottom: '1px solid var(--border)', background: idx === 0 ? 'rgba(108, 99, 255, 0.04)' : 'transparent' }}>
                        <td style={{ padding: '8px 4px', fontWeight: 800 }}>#{idx + 1}</td>
                        <td style={{ padding: '8px 4px', fontWeight: 700, color: idx === 0 ? '#6c63ff' : 'var(--text-1)' }}>{c.name}</td>
                        <td style={{ padding: '8px 4px', color: 'var(--text-2)' }}>{c.designation}</td>
                        <td style={{ padding: '8px 4px', textAlign: 'center' }}>
                          <span style={{ fontSize: '0.66rem', padding: '2px 6px', borderRadius: 4, background: c.workload === 1 ? 'rgba(248,113,113,0.1)' : 'rgba(74,222,128,0.1)', color: c.workload === 1 ? '#f87171' : '#4ade80', fontWeight: 700 }}>
                            {c.workload === 1 ? 'Busy' : 'Idle'}
                          </span>
                        </td>
                        <td style={{ padding: '8px 4px', textAlign: 'center', fontWeight: 700, color: '#38bdf8' }}>{c.skillMatch}%</td>
                        <td style={{ padding: '8px 4px', textAlign: 'right', fontWeight: 900, fontSize: '0.84rem' }}>
                          <span style={{ color: c.score >= 80 ? '#4ade80' : c.score >= 50 ? '#fbbf24' : '#f87171' }}>
                            {c.score}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recharts Bar Graph for Visualising Overlaps */}
            <div className="card glass-card" style={{ padding: '16px 20px' }}>
              <h3 style={{ fontSize: '0.86rem', fontWeight: 800, marginBottom: '12px' }}>📊 Suitability Index Graph Match</h3>
              <div style={{ width: '100%', height: '160px' }}>
                <ResponsiveContainer>
                  <BarChart data={simCandidates} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} opacity={0.2} />
                    <XAxis dataKey="name" stroke="var(--text-3)" fontSize={9} />
                    <YAxis stroke="var(--text-3)" fontSize={10} domain={[0, 100]} />
                    <Tooltip contentStyle={{ backgroundColor: 'var(--bg-2)', borderColor: 'var(--border)', color: 'var(--text-1)', borderRadius: 8, fontSize: 11 }} />
                    <Bar dataKey="score" fill="#6c63ff" radius={[4, 4, 0, 0]}>
                      {simCandidates.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? '#6c63ff' : '#38bdf8'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>

        </div>

      </div>
    );
  }

  // Reports view
  return (
    <div className="card glass-card">
      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: '14px' }}>📊 HR Reporting Center</h3>
      <p style={{ fontSize: '0.85rem', color: 'var(--text-2)', marginBottom: '20px' }}>
        Export directory logs, team matrix ratios, and skill counts to clean format tables.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        
        <div style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '10px', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '8px' }}>👥</div>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Workforce Report</h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', margin: '4px 0 14px' }}>Employee rosters & availability logs</p>
          <button className="btn btn-sm btn-primary" style={{ width: '100%' }} onClick={() => handleExportCSV('employees')}>
            📥 Export CSV
          </button>
        </div>

        <div style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '10px', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '8px' }}>💻</div>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Technology Skills Report</h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', margin: '4px 0 14px' }}>Skills coverage statistics</p>
          <button className="btn btn-sm btn-primary" style={{ width: '100%' }} onClick={() => handleExportCSV('skills')}>
            📥 Export CSV
          </button>
        </div>

        <div style={{ background: 'var(--bg-3)', padding: '16px', borderRadius: '10px', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '8px' }}>📋</div>
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Projects Pipeline Report</h4>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-3)', margin: '4px 0 14px' }}>Active and completed status audits</p>
          <button className="btn btn-sm btn-primary" style={{ width: '100%' }} onClick={() => handleExportCSV('projects')}>
            📥 Export CSV
          </button>
        </div>

      </div>
    </div>
  );
};

export default AnalyticsPanel;
