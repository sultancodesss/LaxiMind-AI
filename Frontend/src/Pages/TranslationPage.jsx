import { useState } from 'react';
import {
  ArrowRightLeft,
  Volume2,
  Copy,
  Check,
  Bookmark,
  Trash2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  API_URL,
  SUPPORTED_LANGUAGES,
  getAuthHeaders,
  getPreferences,
  saveReportToLocal,
} from '../utils/api';

function TranslationPage() {
  const [sourceText, setSourceText] = useState('');
  const [targetText, setTargetText] = useState('');
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState(() => getPreferences().defaultLang || 'es');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleTranslate = async () => {
    if (!sourceText.trim()) return;

    setLoading(true);
    setError('');
    setSaved(false);
    setTargetText('');

    const prefs = getPreferences();
    const targetName =
      SUPPORTED_LANGUAGES.find((l) => l.code === targetLang)?.name || targetLang;
    const sourceName =
      sourceLang === 'auto'
        ? 'auto-detected'
        : SUPPORTED_LANGUAGES.find((l) => l.code === sourceLang)?.name || sourceLang;

    try {
      const res = await fetch(`${API_URL}/api/legal/translate`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          text: sourceText,
          sourceLang: sourceName,
          targetLang: targetName,
          model: prefs.model,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Translation failed (${res.status}).`);
      }

      setTargetText(data.translatedText || '');
    } catch (err) {
      setError(err.message || 'Translation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    if (sourceLang !== 'auto') {
      const prevSource = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSource);
    }
    const prevText = sourceText;
    setSourceText(targetText);
    setTargetText(prevText);
  };

  const handleSpeak = () => {
    if (!targetText || typeof window.speechSynthesis === 'undefined') return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(targetText);
    utterance.lang = targetLang;
    window.speechSynthesis.speak(utterance);
  };

  const handleCopy = () => {
    if (!targetText) return;
    navigator.clipboard.writeText(targetText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = () => {
    if (!targetText) return;
    const langName =
      SUPPORTED_LANGUAGES.find((l) => l.code === targetLang)?.name || targetLang;
    saveReportToLocal({
      type: 'translation',
      title: `Translation to ${langName}`,
      originalText: sourceText,
      resultText: targetText,
      language: langName,
    });
    setSaved(true);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Translation</h1>
          <p className="page-subtitle">
            Translate legal notices, clauses, and correspondence while preserving defined terms.
          </p>
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={handleTranslate}
          disabled={loading || !sourceText.trim()}
        >
          {loading && <Loader2 size={15} className="spin" />}
          <span>{loading ? 'Translating...' : 'Translate'}</span>
        </button>
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>{error}</div>
        </div>
      )}

      <div className="translation-split">
        <div className="translation-pane">
          <div className="translation-pane-top">
            <select
              className="select"
              style={{ width: 'auto', minWidth: 160 }}
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value)}
              aria-label="Source language"
            >
              <option value="auto">Auto-Detect Language</option>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSourceText('')}
              disabled={!sourceText}
              title="Clear source text"
            >
              <Trash2 size={14} />
            </button>
          </div>

          <div className="translation-pane-body">
            <textarea
              className="translation-pane-textarea"
              placeholder="Paste legal text to translate..."
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              maxLength={5000}
            />
          </div>

          <div className="translation-pane-bottom">
            <span>{sourceText.length} / 5000 characters</span>
          </div>
        </div>

        <div className="swap-column">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleSwap}
            title="Swap languages and text"
            aria-label="Swap languages and text"
          >
            <ArrowRightLeft size={15} />
          </button>
        </div>

        <div className="translation-pane">
          <div className="translation-pane-top">
            <select
              className="select"
              style={{ width: 'auto', minWidth: 160 }}
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              aria-label="Target language"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
            <div className="flex-row">
              <button
                type="button"
                className="btn-ghost"
                onClick={handleSpeak}
                disabled={!targetText}
                title="Listen"
              >
                <Volume2 size={14} />
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleCopy}
                disabled={!targetText}
                title="Copy"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleSave}
                disabled={!targetText || saved}
                title="Save to Reports"
              >
                <Bookmark size={14} />
                <span>{saved ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </div>

          <div className="translation-pane-body">
            {loading ? (
              <div className="message-loading-row">
                <Loader2 size={15} className="spin" />
                <span>Translating...</span>
              </div>
            ) : targetText ? (
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.65 }}>
                {targetText}
              </div>
            ) : (
              <div style={{ color: '#737773', fontSize: 13.5 }}>
                Translated output will appear here.
              </div>
            )}
          </div>

          <div className="translation-pane-bottom">
            <span>
              {copied ? 'Copied to clipboard' : saved ? 'Saved to Reports' : 'Ready'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TranslationPage;
