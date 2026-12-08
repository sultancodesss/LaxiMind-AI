import { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Copy,
  Check,
  Bookmark,
  Download,
  Trash2,
  AlertCircle,
  Loader2,
  Send,
} from 'lucide-react';
import MarkdownContent from '../Components/MarkdownContent';
import {
  API_URL,
  getAuthHeaders,
  getPreferences,
  readFileSnippet,
  saveReportToLocal,
} from '../utils/api';

const MODES = [
  {
    id: 'summary',
    label: 'Executive Summary',
    instruction:
      'Provide a structured executive summary with key legal points, important dates and obligations, potential risks, and suggested questions for legal counsel.',
  },
  {
    id: 'legal',
    label: 'Legal Analysis',
    instruction:
      'Examine clauses, rights, liabilities, indemnification, governing law, and ambiguous provisions in plain legal language.',
  },
  {
    id: 'action_items',
    label: 'Action Items',
    instruction:
      'Extract concrete obligations, deadlines, deliverables, and responsible parties as a structured checklist.',
  },
  {
    id: 'custom',
    label: 'Custom Query',
    instruction: '',
  },
];

function DocumentsPage() {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('summary');
  const [jurisdiction, setJurisdiction] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const [followupInput, setFollowupInput] = useState('');
  const [followups, setFollowups] = useState([]);
  const [followupLoading, setFollowupLoading] = useState(false);

  const fileInputRef = useRef(null);

  const handleFilePick = async (selected) => {
    if (!selected) return;
    setError('');
    setSaved(false);
    setFile(selected);

    const snippet = await readFileSnippet(selected);
    if (snippet) {
      setText(snippet);
    }

    try {
      const formData = new FormData();
      formData.append('document', selected);
      await fetch(`${API_URL}/api/documents/upload`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
        credentials: 'include',
      });
    } catch {
      // Non-blocking
    }
  };

  const handleAnalyze = async () => {
    const contentToAnalyze = text.trim();
    if (!contentToAnalyze) {
      setError('Paste document text or upload a text/markdown document to analyze.');
      return;
    }
    if (mode === 'custom' && !customPrompt.trim()) {
      setError('Enter a custom instruction for your query.');
      return;
    }

    setLoading(true);
    setError('');
    setResult('');
    setSaved(false);
    setFollowups([]);

    const prefs = getPreferences();
    const modeObj = MODES.find((m) => m.id === mode);
    const endpoint = mode === 'summary' ? '/api/legal/summarize' : '/api/legal/analyze';

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          content: contentToAnalyze,
          jurisdiction: jurisdiction.trim() || undefined,
          mode: modeObj?.label,
          customPrompt: mode === 'custom' ? customPrompt.trim() : modeObj?.instruction,
          model: prefs.model,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Document analysis failed (${res.status}).`);
      }

      setResult(data.summary || data.analysis || '');
    } catch (err) {
      setError(err.message || 'Document analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleFollowup = async (e) => {
    e.preventDefault();
    if (!followupInput.trim() || followupLoading || !text.trim()) return;

    const q = followupInput.trim();
    setFollowupInput('');
    setFollowups((prev) => [...prev, { role: 'user', content: q }]);
    setFollowupLoading(true);

    const prefs = getPreferences();

    try {
      const res = await fetch(`${API_URL}/api/legal/analyze`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          content: `Document:\n${text.slice(0, 16000)}\n\nQuestion:\n${q}`,
          jurisdiction: jurisdiction.trim() || undefined,
          customPrompt:
            'Answer the user question strictly based on the provided document. State clearly if the document does not address the point.',
          model: prefs.model,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setFollowups((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.ok ? data.analysis : data.error || 'Follow-up query failed.',
        },
      ]);
    } catch (err) {
      setFollowups((prev) => [
        ...prev,
        { role: 'assistant', content: err.message || 'Unable to answer follow-up.' },
      ]);
    } finally {
      setFollowupLoading(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!result) return;
    const blob = new Blob([result], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(file?.name || 'document_analysis').replace(/\.[^.]+$/, '')}_analysis.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    if (!result) return;
    const modeLabel = MODES.find((m) => m.id === mode)?.label || 'Analysis';
    const titleBase = file?.name || text.slice(0, 36).trim() || 'Legal Document';
    saveReportToLocal({
      type: 'summarize',
      title: `${modeLabel}: ${titleBase}`,
      originalText: text.slice(0, 4000),
      resultText: result,
    });
    setSaved(true);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Documents</h1>
          <p className="page-subtitle">
            Examine contracts, policies, and legal notices for obligations, deadlines, and risks.
          </p>
        </div>

        <div className="tab-bar" role="tablist" aria-label="Analysis mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              className={`tab-btn ${mode === m.id ? 'active' : ''}`}
              onClick={() => setMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="workbench-grid">
        <div className="workbench-pane">
          <div
            className="dropzone-flat"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.[0]) handleFilePick(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.pdf,.doc,.docx"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
              style={{ display: 'none' }}
            />
            <UploadCloud size={22} style={{ color: '#737773', marginBottom: 6 }} />
            <div style={{ fontWeight: 500, fontSize: 13.5 }}>
              Drop a document here or click to browse
            </div>
            <div style={{ fontSize: 12, color: '#737773', marginTop: 2 }}>
              TXT, MD, CSV auto-load into the editor; PDF and DOCX upload as references
            </div>
          </div>

          {file && (
            <div className="file-selected-row">
              <div className="flex-row" style={{ minWidth: 0 }}>
                <FileText size={15} style={{ color: '#254D3B', flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {file.name}
                </span>
                <span style={{ fontSize: 12, color: '#737773' }}>
                  ({(file.size / 1024).toFixed(1)} KB)
                </span>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setFile(null)}
                aria-label="Clear file"
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label htmlFor="docText" className="field-label">
              Document text
            </label>
            <textarea
              id="docText"
              className="textarea"
              style={{ minHeight: 220 }}
              placeholder="Paste contract clauses, terms, or legal correspondence..."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginBottom: 0 }}>
            <label htmlFor="jurisdiction" className="field-label">
              Jurisdiction (optional)
            </label>
            <input
              id="jurisdiction"
              type="text"
              className="input"
              placeholder="e.g., California, US · England & Wales · EU GDPR"
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
            />
          </div>

          {mode === 'custom' && (
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label htmlFor="customInstruction" className="field-label">
                Custom instruction
              </label>
              <input
                id="customInstruction"
                type="text"
                className="input"
                placeholder="e.g., Compare termination notice periods and liability caps"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
              />
            </div>
          )}

          <button
            type="button"
            className="btn-primary"
            onClick={handleAnalyze}
            disabled={loading || !text.trim()}
          >
            {loading && <Loader2 size={15} className="spin" />}
            <span>{loading ? 'Analyzing document...' : 'Run analysis'}</span>
          </button>
        </div>

        <div className="output-surface">
          <div className="output-surface-header">
            <span className="output-surface-title">Analysis Memo</span>
            {result && (
              <div className="flex-row">
                <button type="button" className="btn-ghost" onClick={handleCopy}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button type="button" className="btn-ghost" onClick={handleDownload}>
                  <Download size={13} />
                  <span>TXT</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleSave}
                  disabled={saved}
                >
                  <Bookmark size={13} />
                  <span>{saved ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="output-surface-body">
            {loading ? (
              <div className="message-loading-row">
                <Loader2 size={15} className="spin" />
                <span>Reviewing document...</span>
              </div>
            ) : error ? (
              <div className="notice error">
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>{error}</div>
              </div>
            ) : result ? (
              <MarkdownContent content={result} />
            ) : (
              <div className="output-empty">
                Select an analysis mode and paste or upload text to generate a structured review.
              </div>
            )}
          </div>

          {result && (
            <div className="followup-section">
              {followups.length > 0 && (
                <div className="followup-messages">
                  {followups.map((item, idx) => (
                    <div key={idx} className={`followup-msg ${item.role}`}>
                      <strong style={{ fontSize: 11.5, color: '#737773', display: 'block', marginBottom: 2 }}>
                        {item.role === 'user' ? 'Question' : 'LexiMind'}
                      </strong>
                      <MarkdownContent content={item.content} />
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleFollowup} className="followup-form">
                <input
                  type="text"
                  className="input"
                  placeholder="Ask a follow-up question about this document..."
                  value={followupInput}
                  onChange={(e) => setFollowupInput(e.target.value)}
                  disabled={followupLoading}
                />
                <button
                  type="submit"
                  className="btn-secondary"
                  disabled={!followupInput.trim() || followupLoading}
                >
                  {followupLoading ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DocumentsPage;
