import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, Save, AlertCircle, CheckCircle, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { API_URL } from '../../utils/api';

function Profile() {
  const { user, loading, updateUser, getToken, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [loadingName, setLoadingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [nameSuccess, setNameSuccess] = useState(false);

  const [loadingAvatar, setLoadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [avatarSuccess, setAvatarSuccess] = useState(false);

  const fileInputRef = useRef(null);

  if (loading) {
    return (
      <div className="page-container narrow">
        <div className="message-loading-row">
          <Loader2 size={15} className="spin" />
          <span>Loading account...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page-container narrow">
        <div className="page-header">
          <div>
            <h1 className="page-title">Account</h1>
            <p className="page-subtitle">
              Sign in to manage your profile, photo, and saved account conversations.
            </p>
          </div>
        </div>
        <div className="notice info" style={{ marginBottom: 16 }}>
          <span>
            You are currently using a guest session. Basic legal chat and document tools work
            without signing in, while account profile management requires authentication.
          </span>
        </div>
        <div className="flex-row">
          <Link to="/login" className="btn-primary">
            Sign in
          </Link>
          <Link to="/" className="btn-secondary">
            Return to Legal Assistant
          </Link>
        </div>
      </div>
    );
  }

  const handleNameUpdate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoadingName(true);
    setNameError('');
    setNameSuccess(false);

    try {
      const response = await fetch(`${API_URL}/api/users/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ name: name.trim() }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to update display name.');
      }

      updateUser({ name: name.trim() });
      setNameSuccess(true);
      setTimeout(() => setNameSuccess(false), 3000);
    } catch (err) {
      setNameError(err.message);
    } finally {
      setLoadingName(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoadingAvatar(true);
    setAvatarError('');
    setAvatarSuccess(false);

    const formData = new FormData();
    formData.append('avatar', file);

    try {
      const response = await fetch(`${API_URL}/api/users/avatar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getToken()}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to upload photo.');
      }

      const data = await response.json();
      updateUser({ avatar_url: data.avatar_url });
      setAvatarSuccess(true);
      setTimeout(() => setAvatarSuccess(false), 3000);
    } catch (err) {
      setAvatarError(err.message);
    } finally {
      setLoadingAvatar(false);
    }
  };

  return (
    <div className="page-container narrow">
      <div className="page-header">
        <div>
          <h1 className="page-title">Account</h1>
          <p className="page-subtitle">Manage your identity and account preferences.</p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            logout();
            navigate('/');
          }}
        >
          <LogOut size={14} />
          <span>Sign out</span>
        </button>
      </div>

      <div className="profile-identity-row">
        <div
          className="profile-avatar-box"
          onClick={() => fileInputRef.current?.click()}
          title="Update profile photo"
        >
          {user.avatar_url ? (
            <img
              src={
                user.avatar_url.startsWith('http')
                  ? user.avatar_url
                  : `${API_URL}${user.avatar_url}`
              }
              alt={user.name}
            />
          ) : (
            (user.name || 'LM').slice(0, 2).toUpperCase()
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarChange}
            style={{ display: 'none' }}
          />
        </div>

        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{user.name}</div>
          <div style={{ fontSize: 13, color: '#737773', marginBottom: 8 }}>{user.email}</div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={loadingAvatar}
          >
            {loadingAvatar ? <Loader2 size={14} className="spin" /> : <Camera size={14} />}
            <span>{loadingAvatar ? 'Uploading...' : 'Change photo'}</span>
          </button>
        </div>
      </div>

      {avatarError && (
        <div className="notice error" style={{ marginBottom: 16 }}>
          <AlertCircle size={15} />
          <span>{avatarError}</span>
        </div>
      )}
      {avatarSuccess && (
        <div className="notice success" style={{ marginBottom: 16 }}>
          <CheckCircle size={15} />
          <span>Profile photo updated.</span>
        </div>
      )}

      <form onSubmit={handleNameUpdate}>
        <div className="field-group">
          <label htmlFor="displayName" className="field-label">
            Display name
          </label>
          <input
            id="displayName"
            type="text"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="accountEmail" className="field-label">
            Email address
          </label>
          <input
            id="accountEmail"
            type="email"
            className="input"
            value={user.email || ''}
            disabled
          />
          <p className="field-hint">Primary email address cannot be modified.</p>
        </div>

        {nameError && (
          <div className="notice error" style={{ marginBottom: 14 }}>
            <AlertCircle size={15} />
            <span>{nameError}</span>
          </div>
        )}
        {nameSuccess && (
          <div className="notice success" style={{ marginBottom: 14 }}>
            <CheckCircle size={15} />
            <span>Display name saved.</span>
          </div>
        )}

        <button
          type="submit"
          className="btn-primary"
          disabled={loadingName || !name.trim() || name.trim() === user.name}
        >
          {loadingName ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
          <span>{loadingName ? 'Saving...' : 'Save changes'}</span>
        </button>
      </form>
    </div>
  );
}

export default Profile;
