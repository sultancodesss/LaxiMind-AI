import { useState } from 'react';
import {
  Search,
  Trash2,
  Eye,
  Download,
  Copy,
  Check,
  X,
} from 'lucide-react';
import MarkdownContent from '../Components/MarkdownContent';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'summarize', label: 'Documents' },
  { id: 'transcribe', label: 'Audio' },
  { id: 'live', label: 'Dictation' },
  { id: 'translation', label: 'Translations' },
];

function readReports() {
  try {
    return JSON.parse(localStorage.getItem('leximind_reports') || '[]');
  } catch {
    return [];
  }
}

function ReportsPage() {
  const [reports, setReports] = useState(() => readReports());
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [selectedReport, setSelectedReport] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleDelete = (id, e) => {
    e?.stopPropagation();
    const updated = reports.filter((r) => r.id !== id);
    localStorage.setItem('leximind_reports', JSON.stringify(updated));
    setReports(updated);
    if (selectedReport?.id === id) setSelectedReport(null);
  };

  const handleClearAll = () => {
    if (!window.confirm('Delete all saved reports? This cannot be undone.')) return;
    localStorage.removeItem('leximind_reports');
    setReports([]);
    setSelectedReport(null);
  };

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = (report) => {
    const content = [
      `LexiMind Report: ${report.title}`,
      `Date: ${new Date(report.date).toLocaleString()}`,
      `Type: ${report.type}`,
      report.duration ? `Duration: ${report.duration}` : '',
      report.fileSize ? `File size: ${report.fileSize}` : '',
      report.language ? `Language: ${report.language}` : '',
      '',
      '--- Source Context ---',
      report.originalText || 'N/A',
      '',
      '--- Output ---',
      report.resultText,
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filtered = reports.filter((r) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      r.title?.toLowerCase().includes(q) ||
      r.resultText?.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filterType === 'all') return true;
    if (filterType === 'transcribe') {
      return r.type === 'transcribe' || r.type === 'transcription';
    }
    if (filterType === 'summarize') {
      return r.type === 'summarize' || r.type === 'summary';
    }
    return r.type === filterType;
  });

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Reports</h1>
          <p className="page-subtitle">
            Saved document analyses, transcripts, and translations stored in your workspace.
          </p>
        </div>
        {reports.length > 0 && (
          <button type="button" className="btn-danger-outline" onClick={handleClearAll}>
            <Trash2 size={14} />
            <span>Clear all</span>
          </button>
        )}
      </div>

      <div className="toolbar-row">
        <div className="search-box">
          <Search size={15} />
          <input
            type="text"
            className="input"
            placeholder="Filter reports by title or content..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="tab-bar" role="tablist">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filterType === t.id}
              className={`tab-btn ${filterType === t.id ? 'active' : ''}`}
              onClick={() => setFilterType(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="ledger-table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Created</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((report) => (
                <tr
                  key={report.id}
                  className="ledger-row"
                  onClick={() => setSelectedReport(report)}
                >
                  <td>
                    <div style={{ fontWeight: 500 }}>{report.title}</div>
                    <div style={{ fontSize: 12.5, color: '#737773', marginTop: 2 }}>
                      {report.resultText?.slice(0, 88)}
                      {report.resultText?.length > 88 ? '...' : ''}
                    </div>
                  </td>
                  <td>
                    <span className="type-tag">{report.type}</span>
                  </td>
                  <td style={{ color: '#737773', whiteSpace: 'nowrap' }}>
                    {new Date(report.date).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </td>
                  <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                    <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => setSelectedReport(report)}
                        title="Open report"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleDownload(report)}
                        title="Download TXT"
                      >
                        <Download size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={(e) => handleDelete(report.id, e)}
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="output-surface" style={{ minHeight: 200 }}>
          <div className="output-empty">
            No saved reports match your filter. Save an analysis, transcript, or translation to see
            it here.
          </div>
        </div>
      )}

      {selectedReport && (
        <div className="modal-backdrop" onClick={() => setSelectedReport(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-panel-header">
              <h2 className="modal-panel-title">{selectedReport.title}</h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setSelectedReport(null)}
                aria-label="Close report"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-panel-body">
              <div style={{ fontSize: 12.5, color: '#737773', marginBottom: 16 }}>
                Created {new Date(selectedReport.date).toLocaleString()}
                {selectedReport.language ? ` · ${selectedReport.language}` : ''}
                {selectedReport.duration ? ` · ${selectedReport.duration}` : ''}
                {selectedReport.fileSize ? ` · ${selectedReport.fileSize}` : ''}
              </div>

              {selectedReport.originalText && (
                <div style={{ marginBottom: 20 }}>
                  <div className="sidebar-section-label" style={{ paddingLeft: 0 }}>
                    Source context
                  </div>
                  <div
                    style={{
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: 12,
                      fontSize: 13,
                      whiteSpace: 'pre-wrap',
                      maxHeight: 160,
                      overflowY: 'auto',
                    }}
                  >
                    {selectedReport.originalText}
                  </div>
                </div>
              )}

              <div className="sidebar-section-label" style={{ paddingLeft: 0 }}>
                Output
              </div>
              <MarkdownContent content={selectedReport.resultText} />
            </div>

            <div className="modal-panel-footer">
              <span style={{ fontSize: 12.5, color: '#254D3B' }}>
                {copied ? 'Copied to clipboard' : ''}
              </span>
              <div className="flex-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => handleCopy(selectedReport.resultText)}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => handleDownload(selectedReport)}
                >
                  <Download size={14} />
                  <span>Download TXT</span>
                </button>
                <button
                  type="button"
                  className="btn-danger-outline"
                  onClick={(e) => handleDelete(selectedReport.id, e)}
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReportsPage;
