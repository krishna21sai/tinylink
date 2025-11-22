import React from 'react';
import { Link } from 'react-router-dom';

export default function Navbar() {
  return (
    <nav style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 20px', background: '#222', color: '#fff' }}>
      <div style={{ fontWeight: 700 }}>
        <Link to="/" style={{ color: '#61dafb', textDecoration: 'none' }}>TinyLink</Link>
      </div>
      <div style={{ flex: 1 }} />
      <div>
        <Link to="/" style={{ color: '#fff', marginRight: 12, textDecoration: 'none' }}>Dashboard</Link>
        <a href="/" style={{ color: '#bbb', textDecoration: 'none' }}>About</a>
      </div>
    </nav>
  );
}
