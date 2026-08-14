// frontend/src/components/CommandPalette.jsx
// ═══ INDUSTRIAL COMMAND PALETTE (Cmd/Ctrl + K) ═══
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';

const COMMANDS = [
  { id: 'dash', title: 'Go to Dashboard', category: 'Navigation', icon: '⚡', action: '/dashboard' },
  { id: 'projects', title: 'View Projects List', category: 'Projects', icon: '📁', action: '/dashboard' },
  { id: 'team', title: 'Manage Team Members', category: 'Team', icon: '👥', action: '/dashboard' },
  { id: 'benchmarks', title: 'Run Algorithmic Benchmarks', category: 'Analytics', icon: '📊', action: '/dashboard' },
  { id: 'theme', title: 'Toggle Theme Mode', category: 'Settings', icon: '🌓', special: 'toggleTheme' },
  { id: 'logout', title: 'Sign Out Session', category: 'Account', icon: '🚪', special: 'logout' }
];

const CommandPalette = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { toggleTheme, logout } = useAuth();
  const { showToast } = useUI();

  // Listen for Cmd+K or Ctrl+K keydown event
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen(prev => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const filteredCommands = COMMANDS.filter(cmd =>
    cmd.title.toLowerCase().includes(query.toLowerCase()) ||
    cmd.category.toLowerCase().includes(query.toLowerCase())
  );

  const handleSelect = (cmd) => {
    setIsOpen(false);
    if (cmd.special === 'toggleTheme') {
      toggleTheme();
      showToast('Theme toggled.', 'info');
    } else if (cmd.special === 'logout') {
      logout();
      showToast('Signed out.', 'info');
    } else if (cmd.action) {
      navigate(cmd.action);
    }
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % Math.max(filteredCommands.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filteredCommands.length) % Math.max(filteredCommands.length, 1));
    } else if (e.key === 'Enter' && filteredCommands[selectedIndex]) {
      e.preventDefault();
      handleSelect(filteredCommands[selectedIndex]);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.65)', backdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '10vh'
      }}
      onClick={() => setIsOpen(false)}
    >
      <div
        style={{
          width: '90%', maxWidth: 580, background: 'var(--bg-2, #12151C)',
          border: '1px solid var(--border, rgba(255,255,255,0.12))', borderRadius: 16,
          boxShadow: '0 20px 50px rgba(0,0,0,0.5)', overflow: 'hidden'
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <span style={{ fontSize: '1.2rem', marginRight: 12, color: 'var(--text-3)' }}>🔍</span>
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search... (ESC to close)"
            value={query}
            onChange={e => { setQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown={handleInputKeyDown}
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              color: '#FFF', fontSize: '1.05rem', fontFamily: 'inherit'
            }}
          />
          <kbd style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.1)', padding: '3px 7px', borderRadius: 6, color: 'var(--text-3)' }}>ESC</kbd>
        </div>

        <div style={{ maxHeight: 340, overflowY: 'auto', padding: 8 }}>
          {filteredCommands.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-3)', fontSize: '0.88rem' }}>
              No matching commands found.
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => (
              <div
                key={cmd.id}
                onClick={() => handleSelect(cmd)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 10, cursor: 'pointer',
                  background: idx === selectedIndex ? 'rgba(99,102,241,0.15)' : 'transparent',
                  color: idx === selectedIndex ? '#FFF' : 'var(--text-2)',
                  transition: 'background .15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: '1.1rem' }}>{cmd.icon}</span>
                  <span style={{ fontSize: '0.92rem', fontWeight: 600 }}>{cmd.title}</span>
                </div>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--text-3)' }}>
                  {cmd.category}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
