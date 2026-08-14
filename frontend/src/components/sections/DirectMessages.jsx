// frontend/src/components/sections/DirectMessages.jsx
import React, { useState, useEffect, useRef } from 'react';
import { DB } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';

const DirectMessages = () => {
  const { session } = useAuth();
  const { showToast } = useUI();
  
  const [contacts, setContacts] = useState([]);
  const [activeContact, setActiveContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState('');
  
  // New conversation selector
  const [employees, setEmployees] = useState([]);
  const [startUserId, setStartUserId] = useState('');

  const chatEndRef = useRef(null);

  const fetchInbox = async () => {
    if (!session) return;
    const list = await DB.fetch('get_inbox_contacts', { userid: session.userid });
    if (Array.isArray(list)) {
      setContacts(list);
    }
  };

  const fetchEmployeesList = async () => {
    const list = await DB.fetch('get_employees');
    if (Array.isArray(list)) {
      // Exclude self and map employee logins (emp_0XX)
      const formatted = list
        .map(e => ({
          userid: `emp_${String(e.empid).padStart(3, '0')}`,
          name: e.empname
        }))
        .filter(e => e.userid !== session.userid);
      setEmployees(formatted);
    }
  };

  const fetchDMs = async () => {
    if (!activeContact) return;
    const list = await DB.fetch('get_direct_messages', { from: session.userid, to: activeContact.userid });
    if (Array.isArray(list)) {
      setMessages(list);
    }
    // Mark as read
    await DB.fetch('mark_dm_read', { from: activeContact.userid, to: session.userid });
  };

  useEffect(() => {
    fetchInbox();
    fetchEmployeesList();
    const interval = setInterval(fetchInbox, 8000);
    return () => clearInterval(interval);
  }, [session]);

  useEffect(() => {
    fetchDMs();
    const interval = setInterval(fetchDMs, 4000); // Fast poll active chat
    return () => clearInterval(interval);
  }, [activeContact]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!content.trim() || !activeContact) return;

    const res = await DB.post('send_direct_message', {
      from: session.userid,
      fromName: session.fullname,
      to: activeContact.userid,
      toName: activeContact.name,
      content: content.trim()
    });

    if (res.success) {
      setContent('');
      fetchDMs();
      fetchInbox();
    } else {
      showToast('Failed to send message.', 'error');
    }
  };

  const handleStartConversation = () => {
    if (!startUserId) return;
    const emp = employees.find(e => e.userid === startUserId);
    if (emp) {
      // Add to contact list if not exists, and set active
      setActiveContact(emp);
      setStartUserId('');
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '20px', height: '480px' }}>
      
      {/* Sidebar Contacts */}
      <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '16px', overflowY: 'auto' }}>
        <h3 style={{ fontSize: '0.9rem', fontWeight: 800 }}>✉️ Inbox Contacts</h3>
        
        {/* Start Chat Dropdown */}
        <div style={{ display: 'flex', gap: '4px' }}>
          <select className="form-input" style={{ padding: '6px', fontSize: '0.78rem', flex: 1 }} value={startUserId} onChange={e => setStartUserId(e.target.value)}>
            <option value="">— Select Colleague —</option>
            {employees.map(e => <option key={e.userid} value={e.userid}>{e.name}</option>)}
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleStartConversation} style={{ padding: '6px 10px' }}>
            Go
          </button>
        </div>

        {/* Contacts list */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, overflowY: 'auto' }}>
          {contacts.map(c => {
            const isActive = activeContact?.userid === c.userid;
            return (
              <div
                key={c.userid}
                onClick={() => setActiveContact({ userid: c.userid, name: c.name })}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px',
                  background: isActive ? 'var(--accent-glow)' : 'var(--bg-3)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  border: isActive ? '1px solid var(--accent)' : '1px solid transparent'
                }}
              >
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '6px' }}>
                  <strong>{c.name}</strong>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.lastMsg}</div>
                </div>
                {c.unread > 0 && (
                  <span className="badge badge-red" style={{ padding: '2px 5px', fontSize: '0.65rem' }}>{c.unread}</span>
                )}
              </div>
            );
          })}
          {contacts.length === 0 && (
            <p style={{ color: 'var(--text-3)', fontSize: '0.78rem', textAlign: 'center', margin: 'auto 0' }}>No active chats.</p>
          )}
        </div>
      </div>

      {/* Messages Viewport */}
      <div className="card glass-card" style={{ display: 'flex', flexDirection: 'column', padding: '16px', height: '100%' }}>
        {activeContact ? (
          <>
            {/* Header */}
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '10px', marginBottom: '14px', fontWeight: 700 }}>
              💬 Chatting with {activeContact.name}
            </div>

            {/* Bubble list */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px', marginBottom: '14px' }}>
              {messages.map(m => {
                const isMe = m.from_userid === session.userid;
                return (
                  <div key={m.dmid} style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '75%',
                    alignItems: isMe ? 'flex-end' : 'flex-start'
                  }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-3)', marginBottom: '2px' }}>
                      {m.timestamp.substring(11, 16)}
                    </span>
                    <div style={{
                      background: isMe ? 'var(--accent)' : 'var(--bg-3)',
                      color: isMe ? 'white' : 'var(--text-1)',
                      padding: '8px 12px',
                      borderRadius: isMe ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                      fontSize: '0.85rem',
                      lineBreak: 'anywhere'
                    }}>
                      {m.content}
                    </div>
                  </div>
                );
              })}
              {messages.length === 0 && (
                <p style={{ color: 'var(--text-3)', fontSize: '0.8rem', textAlign: 'center', margin: 'auto' }}>No messages exchanged. Say hello!</p>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input bar */}
            <form onSubmit={handleSend} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                className="form-input"
                placeholder={`Type a message to ${activeContact.name}...`}
                value={content}
                onChange={e => setContent(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" style={{ padding: '8px 16px' }}>Send</button>
            </form>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-3)' }}>
            <span style={{ fontSize: '2.5rem' }}>✉️</span>
            <p style={{ marginTop: '10px' }}>Select a contact from the inbox list or start a new chat with a colleague.</p>
          </div>
        )}
      </div>

    </div>
  );
};

export default DirectMessages;
