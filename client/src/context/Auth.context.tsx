import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import useCallApi from '@/hook/useCallApi';
import { tokenStorage } from '@/libs/api';
import type { AboutMeResponse } from '@/response/AuthResponse';
import { getMe } from '@/service/AuthService';

interface AuthContextValue {
  user: AboutMeResponse | null;
  isAuthenticated: boolean;
  loading: boolean;
  refreshUser: () => Promise<AboutMeResponse | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAuthenticated: false,
  loading: false,
  refreshUser: async () => null,
  logout: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AboutMeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !!tokenStorage.get());
  const { execute } = useCallApi({ showErrorToast: false });

  const loadCurrentUser = async (signal?: AbortSignal): Promise<AboutMeResponse | null> => {
    if (!tokenStorage.get()) {
      setUser(null);
      setLoading(false);
      return null;
    }

    setLoading(true);
    const response = await execute(() => getMe(signal), signal);
    if (signal?.aborted) return null;

    if (response && !('failed' in response) && response.result) {
      setUser(response.result);
      setLoading(false);
      return response.result;
    }

    setUser(null);
    setLoading(false);
    return null;
  };

  const syncOnMount = useEffectEvent((signal: AbortSignal) => {
    void loadCurrentUser(signal);
  });

  useEffect(() => {
    if (!tokenStorage.get()) return;
    const controller = new AbortController();
    syncOnMount(controller.signal);
    return () => controller.abort();
  }, []);

  const refreshUser = () => loadCurrentUser();

  const logout = () => {
    tokenStorage.remove();
    setUser(null);
    setLoading(false);
  };

  return (
    <AuthContext
      value={{
        user,
        isAuthenticated: user !== null,
        loading,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
