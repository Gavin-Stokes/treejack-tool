import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

export default function AdminPage() {
  const [studies, setStudies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied,  setCopied]  = useState(null);

  useEffect(() => {
    api.getStudies().then(setStudies).finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id, name) => {
    if (!confirm(`Delete "${name}"? This will permanently remove all responses too.`)) return;
    await api.deleteStudy(id);
    setStudies(prev => prev.filter(s => s.id !== id));
  };

  const shareUrl = token => `${window.location.origin}/participate/${token}`;

  const copyLink = async (token) => {
    await navigator.clipboard.writeText(shareUrl(token));
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--color-bg-page)', fontFamily: 'var(--font-primary)' }}>
      {/* Header */}
      <header style={{ backgroundColor: 'var(--color-bg-header)' }} className="sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold" style={{ color: '#fff' }}>Treejack</h1>
            <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.7)' }}>Tree testing tool</p>
          </div>
          <Link
            to="/studies/new"
            className="text-sm font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--color-btn-primary-bg)',
              color: '#fff',
              padding: 'var(--btn-pad-y) var(--btn-pad-x)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            New study
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Loading…</p>
        ) : studies.length === 0 ? (
          <div className="text-center py-20">
            <p className="mb-6" style={{ color: 'var(--color-text-secondary)' }}>No studies yet.</p>
            <Link
              to="/studies/new"
              className="text-sm font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--color-btn-primary-bg)',
                color: '#fff',
                padding: '14px 24px',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              Create your first study
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {studies.map(study => (
              <div
                key={study.id}
                className="p-5 sm:p-6"
                style={{
                  backgroundColor: 'var(--color-bg-card)',
                  borderRadius: 'var(--radius-card)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <h2
                      className="text-base font-semibold"
                      style={{ color: 'var(--color-text-heading)' }}
                    >
                      {study.name}
                    </h2>
                    {study.description && (
                      <p
                        className="text-sm mt-0.5 line-clamp-2"
                        style={{ color: 'var(--color-text-secondary)' }}
                      >
                        {study.description}
                      </p>
                    )}
                    <div
                      className="flex flex-wrap gap-3 mt-2 text-xs"
                      style={{ color: 'var(--color-text-secondary)' }}
                    >
                      <span>{study.task_count} task{study.task_count !== 1 ? 's' : ''}</span>
                      <span>·</span>
                      <span>{study.participant_count} completion{study.participant_count !== 1 ? 's' : ''}</span>
                      <span>·</span>
                      <span>{new Date(study.created_at).toLocaleDateString()}</span>
                    </div>

                    {/* Share link */}
                    <div className="mt-3 flex items-center gap-2 flex-wrap">
                      <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                        Participant link:
                      </span>
                      <code
                        className="text-xs px-2 py-1 truncate max-w-xs"
                        style={{
                          backgroundColor: 'var(--color-neutral-100)',
                          color: 'var(--color-green-900)',
                          borderRadius: 'var(--radius-btn)',
                          border: '1px solid var(--color-border-light)',
                        }}
                      >
                        {shareUrl(study.share_token)}
                      </code>
                      <button
                        onClick={() => copyLink(study.share_token)}
                        className="text-xs shrink-0 hover:underline"
                        style={{ color: 'var(--color-green-900)' }}
                      >
                        {copied === study.share_token ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2 shrink-0">
                    <Link
                      to={`/studies/${study.id}/results`}
                      className="text-sm px-3 py-2 transition-colors hover:opacity-80"
                      style={{
                        border: '1px solid var(--color-border-light)',
                        borderRadius: 'var(--radius-btn)',
                        color: 'var(--color-text-primary)',
                        backgroundColor: '#fff',
                      }}
                    >
                      Results
                    </Link>
                    <Link
                      to={`/studies/${study.id}/edit`}
                      className="text-sm px-3 py-2 transition-colors hover:opacity-80"
                      style={{
                        border: '1px solid var(--color-border-light)',
                        borderRadius: 'var(--radius-btn)',
                        color: 'var(--color-text-primary)',
                        backgroundColor: '#fff',
                      }}
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => handleDelete(study.id, study.name)}
                      className="text-sm px-3 py-2 transition-colors hover:opacity-80"
                      style={{
                        border: '1px solid #fca5a5',
                        borderRadius: 'var(--radius-btn)',
                        color: '#dc2626',
                        backgroundColor: '#fff5f5',
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
