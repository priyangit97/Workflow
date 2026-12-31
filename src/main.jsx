import React, { useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';
import { createRoot } from 'react-dom/client';
import '../supabase-config.js';
import './styles.css';

function WorkflowApp() {
  useEffect(() => {
    window.supabase = { createClient };
    window.XLSX = XLSX;
    window.init?.();
  }, []);

  return (
    <>
      <main className="w">
        <div className="app-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1>Kadamba TeamHub</h1>
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button id="notifyBtn" className="btn s o" style={{ display: 'none', background: '#fff', color: '#3730a3', border: '1px solid #c7d2fe' }} onClick={() => window.enableBrowserNotifications?.()}>🔔 Enable alerts</button>
            <button id="xl" className="btn s o" style={{ display: 'none', color: '#fff', borderColor: 'rgba(255,255,255,.6)' }} onClick={() => window.exportXlsx?.()}>⬇ Excel</button>
            <button id="lo" className="btn s o" style={{ display: 'none' }} onClick={() => window.logout?.()}>Log out</button>
          </span>
        </div>
        <p className="sub" id="who">Leave management for your team in one place.</p>
        <p className="nt" id="nt">Central database: Supabase. Configure your project before signing in.</p>
        <nav id="nav" aria-label="Main navigation" />
        <div id="app" aria-live="polite">
          <div className="app-loader" role="status" aria-label="Loading your workspace">
            <span className="app-loader-mark" aria-hidden="true"><i /></span>
            <strong>Loading your workspace</strong>
            <span className="app-loader-track" aria-hidden="true"><i /></span>
            <small>Getting your team space ready…</small>
          </div>
        </div>
      </main>
      <div id="t" role="status" aria-live="polite" />
      <div id="tp" className="tp" style={{ display: 'none' }} />
    </>
  );
}

createRoot(document.getElementById('root')).render(<WorkflowApp />);


import './coder-dashboard.css';

import './monthly-target.css';
