import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function Stats({ apiBase }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const res = await fetch(`${apiBase}/api/links/${code}`);
        if (!res.ok) throw new Error(`Not found (${res.status})`);
        const json = await res.json();
        setData(json);
      } catch (err) {
        setError(err.message || 'Failed to load');
      } finally {
        setLoading(false);
      }
    })();
  }, [apiBase, code]);

  const copy = async (text) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(text); } catch (_) { window.prompt('Copy', text); }
    } else {
      window.prompt('Copy', text);
    }
  };

  if (loading) return <div style={{ padding: 20 }}>Loading…</div>;
  if (error) return (
    <div style={{ padding: 20 }}>
      <p style={{ color: 'red' }}>{error}</p>
      <button onClick={() => navigate(-1)}>Back</button>
    </div>
  );

  return (
    <div style={{ padding: 20 }}>
      <h2>Stats for {code}</h2>
      {!data && <p>No data.</p>}
      {data && (
        <div style={{ maxWidth: 800 }}>
          <p><strong>Redirect short URL:</strong> {apiBase}/{data.code}</p>
          <p><strong>Stats page (client):</strong> {window.location.origin}/code/{data.code}</p>
          <p><strong>Target URL:</strong> <a href={data.target_url} target="_blank" rel="noreferrer">{data.target_url}</a></p>
          <p><strong>Clicks:</strong> {data.total_clicks}</p>
          <p><strong>Last clicked:</strong> {data.last_clicked_at ? new Date(data.last_clicked_at).toLocaleString() : '-'}</p>
          <div style={{ marginTop: 12 }}>
            <button onClick={() => copy(`${window.location.origin}/code/${data.code}`)} style={{ marginRight: 8 }}>Copy short URL</button>
            <button onClick={() => window.open(data.target_url, '_blank')} style={{ marginRight: 8 }}>Visit target</button>
            <button onClick={() => navigate(-1)}>Back</button>
          </div>
        </div>
      )}
    </div>
  );
}
