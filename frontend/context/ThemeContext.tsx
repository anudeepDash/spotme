'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeColors = {
    background: string;
    foreground: string;
    primary: string;
    secondary: string;
    accent: string;
    muted: string;
    border: string;
};

export type Theme = {
    id: string;
    name: string;
    type: 'light' | 'dark';
    colors: ThemeColors;
};

export const AVAILABLE_THEMES: Theme[] = [
    {
        id: 'light',
        name: 'Light Mode',
        type: 'light',
        colors: {
            background: '#ffffff',
            foreground: '#0f172a', // slate-900
            primary: '#4f46e5',   // indigo-600
            secondary: '#e2e8f0', // slate-200
            accent: '#0ea5e9',    // sky-500
            muted: '#f8fafc',     // slate-50
            border: '#cbd5e1',    // slate-300
        }
    },
    {
        id: 'dark',
        name: 'Dark Mode',
        type: 'dark',
        colors: {
            background: '#0f172a', // slate-900
            foreground: '#f8fafc', // slate-50
            primary: '#6366f1',    // indigo-500
            secondary: '#1e293b',  // slate-800
            accent: '#38bdf8',     // sky-400
            muted: '#1e293b',     // slate-800
            border: '#334155',    // slate-700
        }
    },
    {
        id: 'retro',
        name: 'Indian Maximalism',
        type: 'light',
        colors: {
            background: '#FFF8E7', // Cream/Ivory
            foreground: '#2D0E15', // Dark Maroon
            primary: '#FFD700',    // Gold
            secondary: '#FF007F',  // Rani Pink
            accent: '#0000CD',     // Royal Blue
            muted: '#FF9933',      // Saffron/Orange
            border: '#2D0E15',     // Dark Border
        }
    },
    {
        id: 'retro-dark',
        name: 'Indian Maximalism Night',
        type: 'dark',
        colors: {
            background: '#1A050A', // Deep Dark Maroon
            foreground: '#FFF8E7', // Cream/Ivory
            primary: '#FFD700',    // Gold
            secondary: '#FF1493',  // Deep Pink
            accent: '#4169E1',     // Royal Blue
            muted: '#8B4513',      // Saddle Brown
            border: '#FFD700',     // Gold Border
        }
    }
];

type ThemeContextType = {
    currentTheme: Theme;
    isDarkMode: boolean;
    toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [currentTheme, setCurrentTheme] = useState<Theme>(AVAILABLE_THEMES[2]); // Default to Retro
    const [isDarkMode, setIsDarkMode] = useState(false);

    useEffect(() => {
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme === 'retro-dark') {
            applyTheme('retro-dark');
        } else {
            applyTheme('retro');
        }
    }, []);

    const applyTheme = (themeId: string) => {
        const theme = AVAILABLE_THEMES.find(t => t.id === themeId) || AVAILABLE_THEMES[2];
        setCurrentTheme(theme);
        setIsDarkMode(theme.type === 'dark');
        localStorage.setItem('theme', theme.id);

        const root = document.documentElement;
        root.style.setProperty('--background', theme.colors.background);
        root.style.setProperty('--foreground', theme.colors.foreground);
        root.style.setProperty('--color-primary', theme.colors.primary);
        root.style.setProperty('--color-secondary', theme.colors.secondary);
        root.style.setProperty('--color-accent', theme.colors.accent);
        root.style.setProperty('--color-muted', theme.colors.muted);
        root.style.setProperty('--color-border', theme.colors.border);

        // Also toggle 'dark' class for Tailwind
        if (theme.type === 'dark') {
            root.classList.add('dark');
            root.classList.remove('light');
        } else {
            root.classList.add('light');
            root.classList.remove('dark');
        }
    };

    const toggleTheme = () => {
        if (currentTheme.id === 'retro') {
            applyTheme('retro-dark');
        } else {
            applyTheme('retro');
        }
    };

    return (
        <ThemeContext.Provider value={{ currentTheme, isDarkMode, toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
