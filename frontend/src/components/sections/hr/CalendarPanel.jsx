// frontend/src/components/sections/hr/CalendarPanel.jsx
import React, { useState, useEffect } from 'react';
import { DB } from '../../../utils/api';
import { useUI } from '../../../context/UIContext';

const CalendarPanel = () => {
  const { showToast, showLoader, hideLoader } = useUI();
  
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form states
  const [title, setTitle] = useState('');
  const [type, setType] = useState('meeting');
  const [startDate, setStartDate] = useState('');
  const [desc, setDesc] = useState('');

  const fetchCalendar = async () => {
    setLoading(true);
    const list = await DB.fetch('get_calendar_events');
    if (Array.isArray(list)) {
      setEvents(list);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCalendar();
  }, []);

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!title || !startDate) return;

    showLoader('Scheduling event…');
    const res = await DB.post('add_calendar_event', {
      title,
      type,
      start_date: startDate,
      description: desc
    });
    hideLoader();

    if (res.success) {
      showToast('Event successfully added to calendar.', 'success');
      setTitle('');
      setStartDate('');
      setDesc('');
      fetchCalendar();
    } else {
      showToast('Failed to schedule event.', 'error');
    }
  };

  if (loading) return <div className="loader-box"><div className="loader-spin"></div><p>Fetching scheduled timelines…</p></div>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px' }}>
      
      {/* List of events */}
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>📅 Cleancode Corporate Calendar</h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {events.map(ev => {
            const colors = {
              meeting: { emoji: '💬', bg: 'rgba(56,189,248,0.1)', border: 'var(--accent)' },
              deadline: { emoji: '🚨', bg: 'rgba(248,113,113,0.1)', border: 'var(--error)' },
              leave: { emoji: '🌴', bg: 'rgba(251,191,36,0.1)', border: 'var(--warning)' },
              review: { emoji: '📊', bg: 'rgba(74,222,128,0.1)', border: 'var(--success)' },
              training: { emoji: '🎓', bg: 'rgba(167,139,250,0.1)', border: '#a78bfa' }
            };
            const config = colors[ev.type] || { emoji: '📅', bg: 'var(--bg-3)', border: 'var(--border)' };

            return (
              <div 
                key={ev.eventid} 
                style={{
                  display: 'flex', gap: '14px', alignItems: 'center', padding: '12px 16px',
                  background: config.bg, borderRadius: '8px', borderLeft: `4px solid ${config.border}`
                }}
              >
                <div style={{ fontSize: '1.5rem' }}>{config.emoji}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{ev.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-2)', marginTop: '2px' }}>{ev.description}</div>
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 'bold', color: 'var(--text-3)' }}>
                  {ev.start_date.split(' ')[0]}
                </div>
              </div>
            );
          })}
          {events.length === 0 && (
            <p style={{ color: 'var(--text-3)', fontSize: '0.82rem', textAlign: 'center', padding: '24px' }}>
              No corporate events listed.
            </p>
          )}
        </div>
      </div>

      {/* Quick Scheduler Form */}
      <div className="card glass-card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '14px' }}>➕ Schedule New Event</h3>
        
        <form onSubmit={handleAddEvent} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          
          <div className="form-group">
            <label>Event Name *</label>
            <input type="text" className="form-input" placeholder="e.g. AWS Cloud Security Summit" value={title} onChange={e => setTitle(e.target.value)} required />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div className="form-group">
              <label>Event Type</label>
              <select className="form-input" value={type} onChange={e => setType(e.target.value)}>
                <option value="meeting">💬 Meeting</option>
                <option value="deadline">🚨 Project Deadline</option>
                <option value="leave">🌴 Annual Leave</option>
                <option value="review">📊 Quarterly Review</option>
                <option value="training">🎓 Training Class</option>
              </select>
            </div>
            <div className="form-group">
              <label>Scheduled Date *</label>
              <input type="date" className="form-input" value={startDate} onChange={e => setStartDate(e.target.value)} required />
            </div>
          </div>

          <div className="form-group">
            <label>Short Description</label>
            <input type="text" className="form-input" placeholder="Venue details or credentials..." value={desc} onChange={e => setDesc(e.target.value)} />
          </div>

          <button type="submit" className="btn btn-primary" style={{ padding: '10px' }}>Schedule Event</button>
        </form>
      </div>

    </div>
  );
};

export default CalendarPanel;
