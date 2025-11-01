"use client";

import { useMemo, useState } from 'react';

async function findLeads(query, limit) {
  const res = await fetch('/api/find', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, limit })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || 'Request failed');
  }
  return await res.json();
}

function toCsv(leads) {
  const rows = [
    ['Title', 'Website', 'Emails', 'ContactPage', 'Snippet']
  ];
  for (const l of leads) {
    rows.push([
      l.title ?? '',
      l.website ?? '',
      (l.emails || []).join('; '),
      l.contactPage ?? '',
      l.snippet ?? ''
    ].map(v => '"' + String(v).replaceAll('"', '""') + '"'));
  }
  return rows.map(r => r.join(',')).join('\n');
}

export default function Home() {
  const [keywords, setKeywords] = useState('marketing agencies in austin');
  const [location, setLocation] = useState('');
  const [limit, setLimit] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [leads, setLeads] = useState([]);

  const query = useMemo(() => {
    return [keywords, location].filter(Boolean).join(' ');
  }, [keywords, location]);

  const handleSearch = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await findLeads(query, limit);
      setLeads(data.leads || []);
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    const csv = toCsv(leads);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main style={{
      minHeight: '100vh',
      background: 'linear-gradient(180deg,#0b1020,#0a0d18)',
      color: '#fff',
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, \"Helvetica Neue\", Arial, \"Apple Color Emoji\", \"Segoe UI Emoji\"'
    }}>
      <div style={{ maxWidth: 980, margin: '0 auto', padding: '40px 20px' }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: -0.5 }}>Lead Finder Agent</h1>
        <p style={{ opacity: 0.8, marginTop: 6 }}>Search the web, extract emails, export to CSV.</p>

        <form onSubmit={handleSearch} style={{
          marginTop: 24,
          display: 'grid',
          gap: 12,
          gridTemplateColumns: '1fr 280px 140px 140px'
        }}>
          <input
            value={keywords}
            onChange={e => setKeywords(e.target.value)}
            placeholder="Keywords (e.g., SaaS companies, realtors, dentists)"
            style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid #223', background: '#0f162e', color: '#fff' }}
          />
          <input
            value={location}
            onChange={e => setLocation(e.target.value)}
            placeholder="Location (optional)"
            style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid #223', background: '#0f162e', color: '#fff' }}
          />
          <select value={limit} onChange={e => setLimit(Number(e.target.value))}
            style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid #223', background: '#0f162e', color: '#fff' }}>
            {[5,10,15].map(n => <option key={n} value={n}>{n} sites</option>)}
          </select>
          <button disabled={loading} type="submit" style={{
            borderRadius: 10,
            background: loading ? '#2a3359' : '#4f46e5',
            color: '#fff',
            border: 'none',
            fontWeight: 700
          }}>{loading ? 'Searching?' : 'Find Leads'}</button>
        </form>

        {error && (
          <div style={{ marginTop: 16, background: '#3b1d1d', border: '1px solid #5f2a2a', padding: 12, borderRadius: 10, color: '#ffbaba' }}>
            {error}
          </div>
        )}

        <div style={{ marginTop: 28, display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Results</h2>
          <div style={{ opacity: 0.7 }}>({leads.length})</div>
          <div style={{ flex: 1 }} />
          <button onClick={handleExportCsv} disabled={!leads.length} style={{
            padding: '10px 12px', borderRadius: 10, border: '1px solid #223', background: leads.length ? '#0f162e' : '#0c1130', color: '#fff'
          }}>Export CSV</button>
        </div>

        <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
          {leads.map((l, idx) => (
            <div key={idx} style={{
              padding: 14,
              borderRadius: 12,
              border: '1px solid #223',
              background: '#0f162e'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <a href={l.website} target="_blank" rel="noreferrer" style={{ color: '#93c5fd', fontWeight: 700, textDecoration: 'none' }}>{l.title || l.website}</a>
                {l.contactPage && <a href={l.contactPage} target="_blank" rel="noreferrer" style={{ color: '#60a5fa', fontSize: 14 }}>(contact)</a>}
                <div style={{ opacity: 0.7, fontSize: 12 }}>{new URL(l.website).hostname}</div>
              </div>
              {l.snippet && <div style={{ marginTop: 6, opacity: 0.8 }}>{l.snippet}</div>}
              {!!(l.emails && l.emails.length) && (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {l.emails.map((e, i) => (
                    <a key={i} href={`mailto:${e}`} style={{
                      padding: '6px 10px', borderRadius: 999, border: '1px solid #334155', background: '#0b1229', color: '#e2e8f0', textDecoration: 'none', fontSize: 14
                    }}>{e}</a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
