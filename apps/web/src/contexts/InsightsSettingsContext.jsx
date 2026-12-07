import { createContext, useContext, useMemo, useEffect, useRef } from 'react';
import { DEFAULT_INSIGHTS_CONFIG } from '../lib/insights';
import { useData } from './DataContext';
import { useAuth } from './AuthContext';

const InsightsSettingsContext = createContext();

export function useInsightsSettings() {
    return useContext(InsightsSettingsContext);
}

export function InsightsSettingsProvider({ children }) {
    const { data, updateSettings, loading } = useData();
    const { user } = useAuth();
    const didInitRef = useRef(false);

    // Derive config from data.settings.insights, merging with defaults
    const insightsConfig = useMemo(() => {
        const savedInsights = data?.settings?.insights || {};

        return {
            ...DEFAULT_INSIGHTS_CONFIG,
            ...savedInsights,
            thresholds: {
                ...DEFAULT_INSIGHTS_CONFIG.thresholds,
                ...(savedInsights.thresholds || {})
            }
        };
    }, [data?.settings?.insights]);

    // Auto-init defaults once if missing
    useEffect(() => {
        if (!loading && user && data?.settings && !data.settings.insights && !didInitRef.current) {
            didInitRef.current = true;
            updateSettings({ insights: DEFAULT_INSIGHTS_CONFIG });
        }
    }, [loading, user, data?.settings, updateSettings]);

    const updateConfig = (newThresholds) => {
        const newConfig = {
            ...insightsConfig,
            thresholds: {
                ...insightsConfig.thresholds,
                ...newThresholds
            }
        };

        updateSettings({ insights: newConfig });
    };

    const resetConfig = () => {
        updateSettings({ insights: DEFAULT_INSIGHTS_CONFIG });
    };

    return (
        <InsightsSettingsContext.Provider value={{ insightsConfig, updateConfig, resetConfig, isLoaded: !loading }}>
            {children}
        </InsightsSettingsContext.Provider>
    );
}
