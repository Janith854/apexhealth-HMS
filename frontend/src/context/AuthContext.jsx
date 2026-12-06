import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_KEY, USER_KEY } from '../services/api';
import AuthContext from './AuthContextValue';

const clearStoredSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

const saveSession = (data) => {
  if (!data?.token || !data?._id || !data?.role) {
    throw new Error('The server returned an incomplete authentication response.');
  }
  const user = {
    id: data._id,
    name: data.name,
    email: data.email,
    role: data.role,
  };
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const storedUser = localStorage.getItem(USER_KEY);
      const parsedUser = storedUser ? JSON.parse(storedUser) : null;
      if (token && parsedUser?.id && parsedUser?.role) {
        return parsedUser;
      }
    } catch {
      clearStoredSession();
    }
    clearStoredSession();
    return null;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener('apexhealth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('apexhealth:unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', credentials);
      const nextUser = saveSession(data);
      setUser(nextUser);
      return nextUser;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (details) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', details);
      const nextUser = saveSession(data);
      setUser(nextUser);
      return nextUser;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout }), [
    user,
    loading,
    login,
    register,
    logout,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
