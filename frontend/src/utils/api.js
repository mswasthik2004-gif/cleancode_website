// frontend/src/utils/api.js — API utility wrappers for Vite React
const API_URL = '/api/index.php';

export const DB = {
  async fetch(action, params = {}) {
    const url = new URL(API_URL, window.location.origin);
    url.searchParams.set('action', action);
    for (const [k, v] of Object.entries(params)) {
      if (v !== null && v !== undefined) {
        url.searchParams.set(k, v);
      }
    }

    try {
      const headers = {};
      try {
        const session = JSON.parse(sessionStorage.getItem('tm_session') || '{}');
        if (session.csrf_token) {
          headers['Authorization'] = `Bearer ${session.csrf_token}`;
        }
      } catch (e) {}

      const response = await fetch(url.toString(), {
        headers,
        credentials: 'include'
      });
      
      const contentType = response.headers.get('content-type');
      let data;
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        data = { success: false, msg: text || `HTTP Error ${response.status}` };
      }

      if (!response.ok) {
        return { success: false, msg: data.msg || `HTTP Error ${response.status}` };
      }
      return data;
    } catch (e) {
      console.error(e);
      return { success: false, msg: "Network connection failed. Check if backend server is running." };
    }
  },

  async post(action, body = {}, params = {}) {
    const url = new URL(API_URL, window.location.origin);
    url.searchParams.set('action', action);
    for (const [k, v] of Object.entries(params)) {
      if (v !== null && v !== undefined) {
        url.searchParams.set(k, v);
      }
    }

    try {
      const headers = {
        'Content-Type': 'application/json'
      };
      try {
        const session = JSON.parse(sessionStorage.getItem('tm_session') || '{}');
        if (session.csrf_token) {
          headers['Authorization'] = `Bearer ${session.csrf_token}`;
        }
      } catch (e) {}

      const response = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        credentials: 'include'
      });

      const contentType = response.headers.get('content-type');
      let data;
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        data = { success: false, msg: text || `HTTP Error ${response.status}` };
      }

      if (!response.ok) {
        return { success: false, msg: data.msg || `HTTP Error ${response.status}` };
      }
      return data;
    } catch (e) {
      console.error(e);
      return { success: false, msg: "Network connection failed. Check if backend server is running." };
    }
  }
};
