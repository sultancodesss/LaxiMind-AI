const isLocalBrowser =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const API_URL = (
  import.meta.env.VITE_API_URL ||
  (isLocalBrowser ? 'http://localhost:5000' : 'https://laximind-ai.onrender.com')
).replace(/\/$/, '');

const DEPRECATED_MODELS = new Set(['mixtral-8x7b-32768', 'gemma2-9b-it', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct']);

export function getPreferences() {
  try {
    const raw = localStorage.getItem('leximind_preferences');
    if (raw) {
      const parsed = JSON.parse(raw);
      const model =
        parsed.model && !DEPRECATED_MODELS.has(parsed.model)
          ? parsed.model
          : 'openai/gpt-oss-120b';
      return { ...parsed, model };
    }
  } catch {
    // Ignore malformed preferences
  }
  return { model: 'openai/gpt-oss-120b', defaultLang: 'es' };
}

export function getAuthHeaders(extra = {}) {
  const token = localStorage.getItem('laximind_token');
  const headers = { ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function saveReportToLocal({ type, title, originalText, resultText, duration, fileSize, language }) {
  try {
    const existing = JSON.parse(localStorage.getItem('leximind_reports') || '[]');
    const report = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      title,
      date: new Date().toISOString(),
      originalText: originalText || '',
      resultText: resultText || '',
      ...(duration ? { duration } : {}),
      ...(fileSize ? { fileSize } : {}),
      ...(language ? { language } : {}),
    };
    existing.unshift(report);
    localStorage.setItem('leximind_reports', JSON.stringify(existing));
    return report;
  } catch {
    return null;
  }
}

/**
 * Reads plain text from uploaded text-based files in the browser so documents
 * can be immediately included in chat or legal analysis prompts.
 */
export async function readFileSnippet(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const textExts = ['txt', 'md', 'csv', 'json', 'log', 'rtf'];
  if (textExts.includes(ext) || file.type.startsWith('text/')) {
    const text = await file.text();
    return text.slice(0, 24000);
  }
  return null;
}

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ar', name: 'Arabic' },
  { code: 'zh', name: 'Chinese (Simplified)' },
  { code: 'ja', name: 'Japanese' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ru', name: 'Russian' },
  { code: 'ko', name: 'Korean' },
  { code: 'nl', name: 'Dutch' },
  { code: 'tr', name: 'Turkish' },
];
