"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, clearToken, getToken, getUserId, setToken as persistToken } from "@/lib/api";
import { ApiError } from "@/lib/api";
import type { AuthResponse, Bootstrap } from "@/lib/types";

type Toast = { kind: "error" | "success" | "info"; text: string };

type AppContextValue = {
  bootstrap: Bootstrap | null;
  loading: boolean;
  error: string | null;
  userId: string;
  authenticated: boolean;
  authReady: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    family_name?: string;
    city?: string;
  }) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  toast: Toast | null;
  notify: (toast: Toast) => void;
  clearToast: () => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const load = useCallback(async () => {
    if (!getToken()) {
      setBootstrap(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api<Bootstrap>("/bootstrap");
      setBootstrap(data);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearToken();
        setTokenState(null);
        setBootstrap(null);
        setError("სესია ამოიწურა — გთხოვთ თავიდან შეხვიდეთ.");
      } else {
        setError(err instanceof Error ? err.message : "ბექენდთან კავშირი ვერ დამყარდა.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setTokenState(getToken());
    setAuthReady(true);
    void load();
    const onChange = () => {
      setTokenState(getToken());
      void load();
    };
    window.addEventListener("family-ai-auth-changed", onChange);
    return () => window.removeEventListener("family-ai-auth-changed", onChange);
  }, [load]);

  const applyAuth = useCallback(
    async (result: AuthResponse) => {
      persistToken(result.token);
      setTokenState(result.token);
      setError(null);
      await load();
      return result;
    },
    [load],
  );

  const login = useCallback(
    async (email: string, password: string) =>
      applyAuth(
        await api<AuthResponse>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      ),
    [applyAuth],
  );

  const register = useCallback(
    async (payload: { full_name: string; email: string; password: string; family_name?: string; city?: string }) =>
      applyAuth(
        await api<AuthResponse>("/auth/register", {
          method: "POST",
          body: JSON.stringify(payload),
        }),
      ),
    [applyAuth],
  );

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // The local token is cleared regardless of network state.
    }
    clearToken();
    setTokenState(null);
    setBootstrap(null);
    setError(null);
    setToast({ kind: "info", text: "სესია დასრულდა." });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    // Keep the legacy user key aligned with the authenticated identity.
    if (bootstrap?.identity?.user_id && getUserId() !== bootstrap.identity.user_id) {
      window.localStorage.setItem("family-ai-user", bootstrap.identity.user_id);
    }
  }, [bootstrap]);

  const value = useMemo(
    () => ({
      bootstrap,
      loading,
      error,
      userId: bootstrap?.identity?.user_id ?? "",
      authenticated: Boolean(token),
      authReady,
      login,
      register,
      logout,
      refresh: load,
      toast,
      notify: setToast,
      clearToast: () => setToast(null),
    }),
    [bootstrap, loading, error, token, authReady, login, register, logout, load, toast],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
