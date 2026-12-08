import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Plus,
  MessageSquare,
  FileText,
  Mic,
  Languages,
  FolderOpen,
  Settings,
  LogIn,
  LogOut,
  Menu,
  X,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { API_URL } from '../utils/api';

const PAGE_TITLES = [
  { match: /^\/$/, title: 'Legal Assistant' },
  { match: /^\/chat/, title: 'Legal Assistant' },
  { match: /^\/documents|^\/document-analysis|^\/legal-summary|^\/dashboard\/ai/, title: 'Documents' },
  { match: /^\/transcription|^\/dashboard\/upload|^\/dashboard\/live/, title: 'Transcription' },
  { match: /^\/translation|^\/dashboard\/translation/, title: 'Translation' },
  { match: /^\/reports|^\/saved-reports|^\/history|^\/dashboard\/reports/, title: 'Reports' },
  { match: /^\/settings|^\/dashboard\/setting/, title: 'Settings' },
  { match: /^\/account|^\/dashboard\/profile/, title: 'Account' },
  { match: /^\/help/, title: 'Help & Guide' },
  { match: /^\/privacy/, title: 'Privacy Policy' },
  { match: /^\/terms/, title: 'Terms of Service' },
  { match: /^\/login|^\/register/, title: 'Sign in' },
];

function WorkspaceLayout({ children }) {
  const { user, logout } = useAuth();
  const {
    conversations,
    activeConversationId,
    setActiveConversationId,
    guestUsage,
    sidebarOpen,
    setSidebarOpen,
    deleteConversation,
  } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();

  const matchedTitle =
    PAGE_TITLES.find((item) => item.match.test(location.pathname))?.title || 'Legal Workspace';

  const activeConv = conversations.find(
    (c) => String(c.id) === String(activeConversationId)
  );
  const topbarTitle =
    (location.pathname === '/' || location.pathname.startsWith('/chat')) && activeConv
      ? activeConv.title
      : matchedTitle;

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setSidebarOpen(false);
    navigate('/');
  };

  const handleSelectConversation = (convId) => {
    setActiveConversationId(convId);
    setSidebarOpen(false);
    navigate('/');
  };

  const handleSignOut = () => {
    logout();
    setSidebarOpen(false);
    navigate('/');
  };

  const closeMobile = () => setSidebarOpen(false);

  return (
    <div className="app-shell">
      <div
        className={`mobile-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={closeMobile}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Workspace navigation">
        <div className="sidebar-header">
          <Link to="/" className="wordmark" onClick={handleNewConversation}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#254D3B"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
              <path d="M8 7h8" />
              <path d="M8 11h6" />
            </svg>
            <span className="wordmark-text">LexiMind</span>
          </Link>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={closeMobile}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-new-chat-wrap">
          <button
            type="button"
            className="btn-new-chat"
            onClick={handleNewConversation}
          >
            <Plus size={15} />
            <span>New conversation</span>
          </button>
        </div>

        <div className="sidebar-scroll">
          <nav className="sidebar-nav-group" aria-label="Primary tools">
            <NavLink
              to="/"
              end
              onClick={closeMobile}
              className={({ isActive }) =>
                `sidebar-link ${isActive && !activeConversationId ? 'active' : ''}`
              }
            >
              <MessageSquare size={15} />
              <span>Legal Assistant</span>
            </NavLink>

            <NavLink
              to="/documents"
              onClick={closeMobile}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <FileText size={15} />
              <span>Documents</span>
            </NavLink>

            <NavLink
              to="/transcription"
              onClick={closeMobile}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <Mic size={15} />
              <span>Transcription</span>
            </NavLink>

            <NavLink
              to="/translation"
              onClick={closeMobile}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <Languages size={15} />
              <span>Translation</span>
            </NavLink>

            <NavLink
              to="/reports"
              onClick={closeMobile}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <FolderOpen size={15} />
              <span>Reports</span>
            </NavLink>
          </nav>

          <div>
            <div className="sidebar-section-label">Conversation history</div>
            <div className="history-list">
              {conversations.length > 0 ? (
                conversations.slice(0, 15).map((conv) => {
                  const isActive =
                    (location.pathname === '/' || location.pathname.startsWith('/chat')) &&
                    String(activeConversationId) === String(conv.id);
                  return (
                    <div
                      key={conv.id}
                      className={`history-item-row ${isActive ? 'active' : ''}`}
                    >
                      <button
                        type="button"
                        className="history-item-btn"
                        onClick={() => handleSelectConversation(conv.id)}
                        title={conv.title}
                      >
                        {conv.title || 'Untitled conversation'}
                      </button>
                      <button
                        type="button"
                        className="history-delete-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteConversation(conv.id);
                        }}
                        aria-label={`Delete ${conv.title || 'conversation'}`}
                        title="Delete conversation"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="history-empty">No prior conversations</div>
              )}
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <NavLink
            to="/settings"
            onClick={closeMobile}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <Settings size={15} />
            <span>Settings</span>
          </NavLink>

          {user ? (
            <div className="sidebar-user-row">
              <Link to="/account" className="sidebar-user-link" onClick={closeMobile}>
                <span className="avatar-chip">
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
                </span>
                <span className="sidebar-user-name">{user.name || 'Account'}</span>
              </Link>
              <button
                type="button"
                className="icon-btn-subtle"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <NavLink
              to="/login"
              onClick={closeMobile}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <LogIn size={15} />
              <span>Sign in</span>
            </NavLink>
          )}
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={16} />
            </button>
            <span className="topbar-title">{topbarTitle}</span>
          </div>

          <div className="topbar-right">
            {!user && guestUsage && (
              <span className="session-pill" title="24-hour guest session limit">
                Guest · {guestUsage.remaining}/{guestUsage.limit} left
              </span>
            )}
            <Link to="/help" className="topbar-link">
              Help
            </Link>
            {!user && (
              <Link to="/login" className="topbar-signin-btn">
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}

export default WorkspaceLayout;
