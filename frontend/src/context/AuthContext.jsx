// frontend/src/context/AuthContext.jsx
import React, { createContext, useState, useEffect, useContext } from 'react';
import { DB } from '../utils/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem('tm_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('tm_theme') || 'dark';
  });

  // Sync theme to DOM html attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tm_theme', theme);
  }, [theme]);

  const login = (sessionData) => {
    sessionStorage.setItem('tm_session', JSON.stringify(sessionData));
    setSession(sessionData);
  };

  const logout = () => {
    sessionStorage.removeItem('tm_session');
    setSession(null);
  };

  // Silent refresh every 10 minutes if session is active
  useEffect(() => {
    if (!session || !session.refresh_token) return;

    const runSilentRefresh = async () => {
      try {
        const data = await DB.post('refresh_token', { refresh_token: session.refresh_token });
        if (data.success && data.session) {
          sessionStorage.setItem('tm_session', JSON.stringify(data.session));
          setSession(data.session);
          console.log("[AuthContext] Silent token refresh successful.");
        } else {
          console.warn("[AuthContext] Silent refresh failed or token expired, logging out.");
          logout();
        }
      } catch (err) {
        console.error("[AuthContext] Error in silent refresh:", err);
      }
    };

    const interval = setInterval(runSilentRefresh, 10 * 60 * 1000); // 10 minutes
    return () => clearInterval(interval);
  }, [session]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <AuthContext.Provider value={{ session, login, logout, theme, setTheme, toggleTheme }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
