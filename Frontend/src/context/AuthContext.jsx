import { createContext, useContext, useState, useEffect } from 'react';
import { API_URL } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('laximind_token')));

  useEffect(() => {
    const token = localStorage.getItem('laximind_token');
    if (!token) return;

    let cancelled = false;
    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.user) {
          setUser(data.user);
        } else {
          localStorage.removeItem('laximind_token');
        }
      })
      .catch(() => {
        if (!cancelled) localStorage.removeItem('laximind_token');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = (token, userData) => {
    localStorage.setItem('laximind_token', token);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('laximind_token');
    setUser(null);
  };

  const updateUser = (newData) => {
    setUser((prev) => (prev ? { ...prev, ...newData } : newData));
  };

  const getToken = () => localStorage.getItem('laximind_token');

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser, getToken }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
