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
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Treejack</h1>
            <p className="text-xs text-gray-400 mt-0.5">Tree testing tool</p>
          </div>
          <Link
            to="/studies/new"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            + New Study
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <p className="text-gray-400 text-sm">Loading…</p>
        ) : studies.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-400 mb-6">No studies yet.</p>
            <Link
              to="/studies/new"
              className="bg-blue-600 text-white px-6 py-3 rounded-xl font-medium hover:bg-blue-700 transition-colors"
            >
              Create your first study
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {studies.map(study => (
              <div key={study.id} className="bg-white rounded-xl border border-gray-200 p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{study.name}</h2>
                    {study.description && (
                      <p className="text-sm text-gray-500 mt-0.5 line-clamp-2">{study.description}</p>
                    )}
                    <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                      <span>{study.task_count} task{study.task_count !== 1 ? 's' : ''}</span>
                      <span>·</span>
                      <span>{study.participant_count} completion{study.participant_count !== 1 ? 's' : ''}</span>
                      <span>·</span>
                      <span>{new Date(study.created_at).toLocaleDateString()}</span>
                    </div>

                    {/* Share link */}
                    <div className="mt-3 flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-gray-400">Participant link:</span>
                      <code className="text-xs bg-gray-50 border border-gray-100 px-2 py-1 rounded text-blue-600 truncate max-w-xs">
                        {shareUrl(study.share_token)}
                      </code>
                      <button
                        onClick={() => copyLink(study.share_token)}
                        className="text-xs text-blue-600 hover:underline shrink-0"
                      >
                        {copied === study.share_token ? '✓ Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2 shrink-0">
                    <Link
                      to={`/studies/${study.id}/results`}
                      className="text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 transition-colors"
                    >
                      Results
                    </Link>
                    <Link
                      to={`/studies/${study.id}/edit`}
                      className="text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 transition-colors"
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => handleDelete(study.id, study.name)}
                      className="text-sm px-3 py-2 rounded-lg border border-red-100 hover:bg-red-50 text-red-500 transition-colors"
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
