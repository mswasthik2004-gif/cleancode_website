// frontend/src/context/UIContext.jsx
import React, { createContext, useContext, useState } from 'react';

const UIContext = createContext();

export const UIProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [loader, setLoader] = useState({ show: false, text: 'Processing…' });
  const [modal, setModal] = useState({
    show: false,
    title: '',
    body: null,
    confirmText: 'OK',
    cancelText: 'Cancel',
    onConfirm: null,
    onCancel: null,
    danger: false,
    wide: false,
    hideCancel: false
  });

  const showToast = (msg, type = 'info', dur = 3500) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, msg, type, show: true }]);
    setTimeout(() => {
      setToasts(prev => prev.map(t => t.id === id ? { ...t, show: false } : t));
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, 400);
    }, dur);
  };

  const showLoader = (text = 'Processing…') => {
    setLoader({ show: true, text });
  };

  const hideLoader = () => {
    setLoader(prev => ({ ...prev, show: false }));
  };

  const showModal = (config) => {
    setModal({
      show: true,
      title: config.title || 'Modal',
      body: config.body || null,
      confirmText: config.confirmText || 'OK',
      cancelText: config.cancelText || 'Cancel',
      onConfirm: config.onConfirm || null,
      onCancel: config.onCancel || null,
      danger: config.danger || false,
      wide: config.wide || false,
      hideCancel: config.hideCancel || false
    });
  };

  const closeModal = () => {
    setModal(prev => ({ ...prev, show: false }));
  };

  const confirmAction = (msg, onConfirm, onCancel) => {
    showModal({
      title: 'Confirm Action',
      body: <p style={{ fontSize: '0.95rem' }}>{msg}</p>,
      confirmText: 'Yes, Proceed',
      danger: true,
      onConfirm,
      onCancel
    });
  };

  return (
    <UIContext.Provider value={{ showToast, showLoader, hideLoader, showModal, closeModal, confirmAction }}>
      {children}

      {/* Global Toast Container */}
      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map(t => {
            const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
            return (
              <div key={t.id} className={`toast ${t.type} ${t.show ? 'show' : ''}`}>
                <span className="toast-icon">{icons[t.type] || 'ℹ'}</span>
                <span>{t.msg}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Global Loader Overlay */}
      {loader.show && (
        <div className="loader-overlay active">
          <div className="loader-box">
            <div className="loader-spinner"></div>
            <p className="loader-text">{loader.text}</p>
          </div>
        </div>
      )}

      {/* Global Modal Overlay */}
      {modal.show && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={(e) => {
          if (e.target.classList.contains('modal-overlay')) {
            closeModal();
            if (modal.onCancel) modal.onCancel();
          }
        }}>
          <div className={`modal-box ${modal.wide ? 'modal-wide' : ''}`}>
            <div className="modal-hd">
              <h2 className="modal-title">{modal.title}</h2>
              <button className="modal-close" onClick={() => {
                closeModal();
                if (modal.onCancel) modal.onCancel();
              }}>✕</button>
            </div>
            <div className="modal-body">
              {modal.body}
            </div>
            <div className="modal-ft" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24 }}>
              {!modal.hideCancel && (
                <button className="btn btn-outline" onClick={() => {
                  closeModal();
                  if (modal.onCancel) modal.onCancel();
                }}>{modal.cancelText}</button>
              )}
              <button className={`btn ${modal.danger ? 'btn-danger' : 'btn-primary'}`} onClick={async () => {
                if (modal.onConfirm) {
                  const res = await modal.onConfirm();
                  if (res === false) return; // prevent close
                }
                closeModal();
              }}>{modal.confirmText}</button>
            </div>
          </div>
        </div>
      )}
    </UIContext.Provider>
  );
};

export const useUI = () => useContext(UIContext);
