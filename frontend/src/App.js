import React, { useEffect, useState } from 'react';
import "./App.css";
import { BrowserRouter as Router, Routes, Route, useNavigate } from 'react-router-dom';
import Navbar from './Navbar';
import Stats from './Stats';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000';

function Dashboard() {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [targetUrl, setTargetUrl] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [formState, setFormState] = useState({ loading: false, error: '', success: '' });
  const [createdShortUrl, setCreatedShortUrl] = useState('');
  const [search, setSearch] = useState('');

  const navigate = useNavigate();
  const codeRe = /^[A-Za-z0-9]{6,8}$/;

  const fetchLinks = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/links`);
      if (!res.ok) throw new Error(`Fetch failed ${res.status}`);
      const data = await res.json();
      setLinks(data);
    } catch (err) {
      setError(err.message || 'Failed to load links');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLinks(); }, []);

  const createLink = async (e) => {
    e && e.preventDefault();
    setFormState({ loading: true, error: '', success: '' });
    setCreatedShortUrl('');

    if (!targetUrl) return setFormState({ loading: false, error: 'Target URL required' });
    try { new URL(targetUrl); } catch (err) { return setFormState({ loading: false, error: 'Invalid URL' }); }

    if (customCode && !codeRe.test(customCode)) {
      return setFormState({ loading: false, error: 'Custom code must be 6-8 alphanumeric chars' });
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_url: targetUrl, code: customCode || undefined }),
      });

      const data = await res.json();
      if (!res.ok) {
        return setFormState({ loading: false, error: data.error || 'Create failed', success: '' });
      }

      const redirect = `${API_BASE_URL}/${data.code}`;
      const stats = `${window.location.origin}/code/${data.code}`;
      setCreatedShortUrl({ redirect, stats });
      setFormState({ loading: false, error: '', success: `Created ${data.code}` });
      setTargetUrl('');
      setCustomCode('');
      await fetchLinks();
    } catch (err) {
      setFormState({ loading: false, error: err.message || 'Server error', success: '' });
    }
  };

  const deleteLink = async (code) => {
    if (!window.confirm(`Delete ${code}?`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/links/${code}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      await fetchLinks();
    } catch (err) {
      alert(err.message || 'Failed to delete');
    }
  };

  const copy = async (text) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(text); } catch (_) { window.prompt('Copy', text); }
    } else {
      window.prompt('Copy', text);
    }
  };

  const openClientStats = (code) => {
    navigate(`/code/${code}`);
  };

  return (
    <div style={{ padding: 20, fontFamily: 'Arial, sans-serif' }}>
      <h1>TinyLink</h1>

      <section style={{ marginBottom: 20, maxWidth: 800 }}>
        <h2>Create short link</h2>
        <form onSubmit={createLink} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            placeholder="https://example.com/page"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            style={{ flex: 1, padding: 8 }}
            disabled={formState.loading}
          />
          <input
            placeholder="Custom code (optional)"
            value={customCode}
            onChange={(e) => setCustomCode(e.target.value)}
            style={{ width: 220, padding: 8 }}
            disabled={formState.loading}
          />
          <button type="submit" disabled={formState.loading} style={{ padding: '8px 12px' }}>
            {formState.loading ? 'Creating…' : 'Create'}
          </button>
        </form>
        {formState.error && <p style={{ color: 'red' }}>{formState.error}</p>}
        {formState.success && (<p style={{ color: 'green' }}>{formState.success}</p>)}
          {createdShortUrl && (
            <div style={{ marginTop: 8 }}>
              <div style={{ marginBottom: 6 }}><strong>Redirect short URL:</strong> <span style={{ marginRight: 8 }}>{createdShortUrl.redirect}</span></div>
              <div style={{ marginBottom: 6 }}><strong>Stats URL (client):</strong> <span style={{ marginRight: 8 }}>{createdShortUrl.stats}</span></div>
              <button onClick={() => copy(createdShortUrl.redirect)} style={{ marginRight: 8 }}>Copy redirect URL</button>
              <button onClick={() => copy(createdShortUrl.stats)} style={{ marginRight: 8 }}>Copy stats URL</button>
              <button onClick={() => window.open(createdShortUrl.stats, '_blank')} style={{ marginLeft: 6 }}>Open stats</button>
            </div>
          )}
      </section>

      <section style={{ maxWidth: 1000 }}>
        <h2>Links</h2>
        <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
          <input placeholder="Search by code or URL" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1, padding: 8 }} />
        </div>
        {loading && <p>Loading...</p>}
        {error && <p style={{ color: 'red' }}>{error}</p>}
        {!loading && links.length === 0 && <p>No links yet.</p>}

        {!loading && links.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: 8 }}>Code</th>
                <th style={{ textAlign: 'left', padding: 8 }}>Target</th>
                <th style={{ textAlign: 'left', padding: 8 }}>Clicks</th>
                <th style={{ textAlign: 'left', padding: 8 }}>Last Clicked</th>
                <th style={{ textAlign: 'left', padding: 8 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {links.filter(l => {
                if (!search) return true;
                const s = search.toLowerCase();
                return (l.code && l.code.toLowerCase().includes(s)) || (l.target_url && l.target_url.toLowerCase().includes(s));
              }).map((l) => (
                <tr key={l.id}>
                  <td style={{ padding: 8, fontWeight: 600 }}>{l.code}</td>
                  <td style={{ padding: 8, maxWidth: 480, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={l.target_url}>{l.target_url}</td>
                  <td style={{ padding: 8 }}>{l.total_clicks}</td>
                  <td style={{ padding: 8 }}>{l.last_clicked_at ? new Date(l.last_clicked_at).toLocaleString() : '-'}</td>
                  <td style={{ padding: 8 }}>
                    <button onClick={() => copy(`${API_BASE_URL}/${l.code}`)} style={{ marginRight: 8 }}>Copy</button>
                    <button onClick={() => openClientStats(l.code)} style={{ marginRight: 8 }}>Open (client)</button>
                    <button onClick={() => navigate(`/code/${l.code}`)} style={{ marginRight: 8 }}>Stats</button>
                    <button onClick={() => deleteLink(l.code)} style={{ color: 'red' }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <Navbar />
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/code/:code" element={<Stats apiBase={API_BASE_URL} />} />
      </Routes>
    </Router>
  );
}
