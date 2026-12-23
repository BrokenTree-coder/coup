"use client";

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_URL } from '@/config/env';

const TOKEN_STORAGE_KEY = 'coupAuthToken';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem('coupPlayerId');
    setToken(null);
    setUser(null);
  }, []);

  // Restaura e valida token salvo ao carregar a aplicação
  useEffect(() => {
    let active = true;
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);

    if (!storedToken) {
      Promise.resolve().then(() => {
        if (active) setIsAuthLoading(false);
      });
      return () => { active = false; };
    }

    fetch(`${API_URL}/api/auth/me`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${storedToken}`,
      },
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          clearSession();
          return;
        }
        const data = await res.json();
        if (data.success && data.user) {
          setToken(storedToken);
          setUser(data.user);
        } else {
          clearSession();
        }
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setIsAuthLoading(false);
      });

    return () => { active = false; };
  }, [clearSession]);

  const authenticate = useCallback(async (endpoint, loginName, password) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ login: loginName, password }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.token) {
        return {
          success: false,
          message: data.message || 'Falha na autenticação.',
        };
      }

      localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      setToken(data.token);
      setUser(data.user);

      return { success: true, user: data.user };
    } catch {
      return {
        success: false,
        message: 'Erro de conexão com o servidor de autenticação.',
      };
    }
  }, []);

  const login = useCallback(
    (loginName, password) => authenticate('login', loginName, password),
    [authenticate]
  );

  const register = useCallback(
    (loginName, password) => authenticate('register', loginName, password),
    [authenticate]
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthLoading,
        login,
        register,
        logout: clearSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
