import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Save } from 'lucide-react';
import { SUPPORTED_LANGUAGES, getPreferences } from '../utils/api';

const GROQ_MODELS_LIST = [
  { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B Versatile (Recommended)' },
  { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant (Fast)' },
  { id: 'meta-llama/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout 17B' },
];

function SettingsPage() {
  const initialPrefs = getPreferences();
  const [selectedModel, setSelectedModel] = useState(
    initialPrefs.model || 'llama-3.3-70b-versatile'
  );
  const [defaultLang, setDefaultLang] = useState(initialPrefs.defaultLang || 'es');
  const [prefsSaved, setPrefsSaved] = useState(false);

  const handleSavePrefs = () => {
    localStorage.setItem(
      'leximind_preferences',
      JSON.stringify({ model: selectedModel, defaultLang })
    );
    setPrefsSaved(true);
    setTimeout(() => setPrefsSaved(false), 2000);
  };

  return (
    <div className="page-container narrow">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage language defaults and model preferences for your workspace.
          </p>
        </div>
      </div>

      <section className="settings-section">
        <h2 className="settings-section-heading">Workspace Preferences</h2>
        <p className="settings-section-desc">
          Select your preferred assistant model and default translation language.
        </p>

        <div className="field-group">
          <label htmlFor="modelSelect" className="field-label">
            Default model
          </label>
          <select
            id="modelSelect"
            className="select"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
          >
            {GROQ_MODELS_LIST.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="defaultLang" className="field-label">
            Default translation language
          </label>
          <select
            id="defaultLang"
            className="select"
            value={defaultLang}
            onChange={(e) => setDefaultLang(e.target.value)}
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="btn-primary" onClick={handleSavePrefs}>
          {prefsSaved ? <Check size={15} /> : <Save size={15} />}
          <span>{prefsSaved ? 'Preferences saved' : 'Save preferences'}</span>
        </button>
      </section>

      <section className="settings-section">
        <h2 className="settings-section-heading">Documentation &amp; Legal</h2>
        <p className="settings-section-desc">
          Review usage limits, privacy practices, and workspace guidelines.
        </p>
        <div className="flex-row flex-wrap">
          <Link to="/help" className="btn-secondary">
            Help &amp; Guide
          </Link>
          <Link to="/privacy" className="btn-secondary">
            Privacy Policy
          </Link>
          <Link to="/terms" className="btn-secondary">
            Terms of Service
          </Link>
        </div>
      </section>
    </div>
  );
}

export default SettingsPage;
