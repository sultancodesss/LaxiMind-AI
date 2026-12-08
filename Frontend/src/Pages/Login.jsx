import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { API_URL } from '../utils/api';

function Login() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { login } = useAuth();
  const { refreshConversations, refreshGuestStatus } = useWorkspace();

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload =
      mode === 'login'
        ? { email: formData.email, password: formData.password }
        : { name: formData.name, email: formData.email, password: formData.password };

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Authentication failed. Please check your details.');
        setLoading(false);
        return;
      }

      login(data.token, data.user);

      // Migrate any guest conversations into the authenticated account
      try {
        await fetch(`${API_URL}/api/conversations/migrate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${data.token}`,
          },
          credentials: 'include',
          body: JSON.stringify({}),
        });
      } catch {
        // Non-blocking
      }

      await Promise.all([refreshConversations(), refreshGuestStatus()]);
      navigate('/');
    } catch {
      setError('Cannot connect to server. Please verify the backend is running.');
      setLoading(false);
    }
  };

  return (
    <div className="auth-page-wrap">
      <div className="auth-panel">
        <h1 className="auth-title">
          {mode === 'login' ? 'Sign in to LexiMind' : 'Create your account'}
        </h1>
        <p className="auth-subtitle">
          {mode === 'login'
            ? 'Preserve conversation history and access private account settings.'
            : 'Keep your legal research threads and account profile across sessions.'}
        </p>

        {error && (
          <div className="notice error" style={{ marginBottom: 16 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="field-group">
              <label htmlFor="name" className="field-label">
                Full name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                className="input"
                placeholder="Jane Doe"
                value={formData.name}
                onChange={handleChange}
                required
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="email" className="field-label">
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="input"
              placeholder="name@firm.com"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="input"
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
              value={formData.password}
              onChange={handleChange}
              minLength={mode === 'register' ? 6 : undefined}
              required
            />
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', marginTop: 4 }}
            disabled={loading}
          >
            {loading && <Loader2 size={15} className="spin" />}
            <span>
              {loading
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
            </span>
          </button>
        </form>

        <div
          style={{
            marginTop: 18,
            paddingTop: 16,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 13,
          }}
        >
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: 0 }}
            onClick={() => {
              setMode((prev) => (prev === 'login' ? 'register' : 'login'));
              setError('');
            }}
          >
            {mode === 'login' ? 'Create an account' : 'Already have an account? Sign in'}
          </button>

          <Link to="/" style={{ color: '#737773' }}>
            Continue as guest
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
