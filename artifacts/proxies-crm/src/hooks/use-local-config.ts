import { useState, useEffect, useCallback } from "react";

export interface GatewayConfig {
  endpoint: string;
  token: string;
  kbFilename: string | null;
  kbContent: string | null;
  kbSize: number | null;
  lastSaved: string | null;
}

const STORAGE_KEY = "proxies_sx_gateway_config";

const DEFAULT_CONFIG: GatewayConfig = {
  endpoint: "",
  token: "",
  kbFilename: null,
  kbContent: null,
  kbSize: null,
  lastSaved: null,
};

export function useLocalConfig() {
  const [config, setConfig] = useState<GatewayConfig>(DEFAULT_CONFIG);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setConfig(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to load config", e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const saveConfig = useCallback((newConfig: Omit<GatewayConfig, "lastSaved">) => {
    const toSave = {
      ...newConfig,
      lastSaved: new Date().toISOString()
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
      setConfig(toSave);
    } catch (e) {
      console.error("Failed to save config", e);
    }
  }, []);

  const clearConfig = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      setConfig(DEFAULT_CONFIG);
    } catch (e) {
      console.error("Failed to clear config", e);
    }
  }, []);

  return {
    config,
    isLoaded,
    saveConfig,
    clearConfig
  };
}