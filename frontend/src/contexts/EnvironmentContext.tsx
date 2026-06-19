import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import type { Environment } from '../types';

interface EnvironmentContextType {
  activeEnvironment: Environment | null;
  setActiveEnvironment: (env: Environment) => void;
  clearEnvironment: () => void;
}

const ENV_KEY = 'az_active_env';

const EnvironmentContext = createContext<EnvironmentContextType | null>(null);

function loadEnvironment(): Environment | null {
  try {
    const raw = localStorage.getItem(ENV_KEY);
    return raw ? (JSON.parse(raw) as Environment) : null;
  } catch {
    return null;
  }
}

export function EnvironmentProvider({ children }: { children: ReactNode }) {
  const [activeEnvironment, setActive] = useState<Environment | null>(loadEnvironment);

  const setActiveEnvironment = useCallback((env: Environment) => {
    localStorage.setItem(ENV_KEY, JSON.stringify(env));
    setActive(env);
  }, []);

  const clearEnvironment = useCallback(() => {
    localStorage.removeItem(ENV_KEY);
    setActive(null);
  }, []);

  return (
    <EnvironmentContext.Provider value={{ activeEnvironment, setActiveEnvironment, clearEnvironment }}>
      {children}
    </EnvironmentContext.Provider>
  );
}

export function useEnvironment() {
  const ctx = useContext(EnvironmentContext);
  if (!ctx) throw new Error('useEnvironment must be used inside EnvironmentProvider');
  return ctx;
}
