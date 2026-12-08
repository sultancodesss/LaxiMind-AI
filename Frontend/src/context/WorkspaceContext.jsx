import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_URL, getAuthHeaders } from '../utils/api';
import { useAuth } from './AuthContext';

const WorkspaceContext = createContext(null);

const LOCAL_CONVS_KEY = 'leximind_local_conversations';

function readLocalConversations() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_CONVS_KEY) || '[]');
  } catch {
    return [];
  }
}

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState(() => readLocalConversations());
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [guestUsage, setGuestUsage] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const refreshGuestStatus = useCallback(async () => {
    if (user) {
      setGuestUsage(null);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/auth/guest-status`, {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data.type === 'guest' && typeof data.limit === 'number') {
          setGuestUsage({
            used: data.used || 0,
            limit: data.limit,
            remaining: data.remaining ?? Math.max(0, data.limit - (data.used || 0)),
          });
        } else {
          setGuestUsage(null);
        }
      }
    } catch {
      // Backend offline; keep current state
    }
  }, [user]);

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/conversations`, {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.conversations)) {
          setConversations(data.conversations);
          return;
        }
      }
    } catch {
      // Fall back to locally cached conversations
    }
    setConversations(readLocalConversations());
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      refreshConversations();
      refreshGuestStatus();
    });
    return () => {
      active = false;
    };
  }, [user, refreshConversations, refreshGuestStatus]);

  const upsertLocalConversation = useCallback((conv) => {
    setConversations((prev) => {
      const filtered = prev.filter((c) => String(c.id) !== String(conv.id));
      const next = [conv, ...filtered];
      try {
        localStorage.setItem(LOCAL_CONVS_KEY, JSON.stringify(next.slice(0, 40)));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const deleteConversation = useCallback(
    async (conversationId) => {
      setConversations((prev) => {
        const next = prev.filter((c) => String(c.id) !== String(conversationId));
        try {
          localStorage.setItem(LOCAL_CONVS_KEY, JSON.stringify(next));
          localStorage.removeItem(`leximind_conv_${conversationId}`);
        } catch {
          // Ignore
        }
        return next;
      });

      if (String(activeConversationId) === String(conversationId)) {
        setActiveConversationId(null);
      }

      if (!String(conversationId).startsWith('local_')) {
        try {
          await fetch(`${API_URL}/api/conversations/${conversationId}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
            credentials: 'include',
          });
        } catch {
          // Ignore network error on delete
        }
      }
    },
    [activeConversationId]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        conversations,
        activeConversationId,
        setActiveConversationId,
        guestUsage,
        setGuestUsage,
        sidebarOpen,
        setSidebarOpen,
        refreshConversations,
        refreshGuestStatus,
        upsertLocalConversation,
        deleteConversation,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
