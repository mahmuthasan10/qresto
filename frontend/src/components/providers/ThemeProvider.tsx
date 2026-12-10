'use client';

import { useEffect } from 'react';

export interface ThemeSettings {
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    fontFamily?: string;
    borderRadius?: string;
}

interface ThemeProviderProps {
    themeSettings?: ThemeSettings | null;
    children: React.ReactNode;
}

export default function ThemeProvider({ themeSettings, children }: ThemeProviderProps) {
    useEffect(() => {
        const root = document.documentElement;

        const primary = themeSettings?.primaryColor || '#f97316';
        const secondary = themeSettings?.secondaryColor || '#1f2937';
        const accent = themeSettings?.accentColor || '#ef4444';

        root.style.setProperty('--primary', primary);
        root.style.setProperty('--secondary', secondary);
        root.style.setProperty('--accent', accent);

        if (themeSettings?.fontFamily) {
            root.style.setProperty('--font-family', themeSettings.fontFamily);
        }
        if (themeSettings?.borderRadius) {
            root.style.setProperty('--radius', themeSettings.borderRadius);
        }
    }, [themeSettings]);

    return <>{children}</>;
}
