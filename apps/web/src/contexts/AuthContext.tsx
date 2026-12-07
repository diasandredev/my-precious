import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { authClient } from '@/lib/authClient';
import { dbService } from '@/services/db';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

interface AuthContextType {
  user: AppUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isGoogleEnabled: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapAuthError(err: { code?: string; message?: string; status?: number }): Error & { code?: string } {
  const code = err.code ?? '';
  let message = err.message || 'Falha na autenticação';

  if (code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_PASSWORD' || code === 'USER_NOT_FOUND') {
    message = 'Email ou senha inválidos.';
  } else if (code === 'USER_ALREADY_EXISTS' || code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
    message = 'Este email já está cadastrado.';
  } else if (code === 'PASSWORD_TOO_SHORT') {
    message = 'A senha deve ter no mínimo 8 caracteres.';
  } else if (err.status === 429) {
    message = 'Muitas tentativas. Aguarde um momento e tente novamente.';
  }

  const error = new Error(message) as Error & { code?: string };
  error.code = code || undefined;
  return error;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: sessionData, isPending } = authClient.useSession();
  const [isGoogleEnabled, setIsGoogleEnabled] = useState(false);

  const user = useMemo<AppUser | null>(() => {
    const u = sessionData?.user;
    if (!u) return null;
    return {
      uid: u.id,
      email: u.email ?? null,
      displayName: u.name ?? null,
      photoURL: u.image ?? null,
    };
  }, [sessionData?.user]);

  useEffect(() => {
    let active = true;
    api
      .authProviders()
      .then((res) => {
        if (active) setIsGoogleEnabled(Boolean(res.google));
      })
      .catch(() => {
        // ignore provider check errors
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    await dbService.clear();
    const res = await authClient.signIn.email({ email, password });
    if (res.error) {
      throw mapAuthError(res.error);
    }
  }, []);

  const signup = useCallback(async (email: string, password: string) => {
    await dbService.clear();
    const name = email.split('@')[0] || 'User';
    const res = await authClient.signUp.email({ email, password, name });
    if (res.error) {
      throw mapAuthError(res.error);
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    await dbService.clear();
    const res = await authClient.signIn.social({
      provider: 'google',
      callbackURL: '/',
    });
    if (res.error) {
      throw mapAuthError(res.error);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authClient.signOut();
    } finally {
      await dbService.clear();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading: isPending,
        isGoogleEnabled,
        login,
        signup,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
