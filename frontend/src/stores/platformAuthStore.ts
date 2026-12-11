import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001/api/v1';

export interface PlatformAdmin {
    id: number;
    email: string;
    name: string;
}

interface PlatformAuthState {
    admin: PlatformAdmin | null;
    accessToken: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;

    login: (email: string, password: string) => Promise<boolean>;
    logout: () => void;
    clearError: () => void;
}

export const usePlatformAuthStore = create<PlatformAuthState>()(
    persist(
        (set) => ({
            admin: null,
            accessToken: null,
            isAuthenticated: false,
            isLoading: false,
            error: null,

            login: async (email: string, password: string) => {
                set({ isLoading: true, error: null });
                try {
                    const response = await axios.post(`${API_URL}/platform/login`, { email, password });
                    const { admin, accessToken } = response.data;

                    set({
                        admin,
                        accessToken,
                        isAuthenticated: true,
                        isLoading: false,
                    });
                    return true;
                } catch (err: unknown) {
                    const axiosErr = err as { response?: { data?: { error?: string } } };
                    const msg = axiosErr.response?.data?.error || 'Giriş yapılamadı';
                    set({
                        error: msg,
                        isLoading: false,
                    });
                    return false;
                }
            },

            logout: () => {
                set({
                    admin: null,
                    accessToken: null,
                    isAuthenticated: false,
                    error: null,
                });
            },

            clearError: () => set({ error: null }),
        }),
        {
            name: 'platform-auth',
        }
    )
);

/**
 * Platform API helper with bearer token
 */
export const platformApi = axios.create({
    baseURL: `${API_URL}/platform`,
});

platformApi.interceptors.request.use((config) => {
    const token = usePlatformAuthStore.getState().accessToken;
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

platformApi.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 || error.response?.status === 403) {
            if (typeof window !== 'undefined' && !window.location.pathname.includes('/platform/login')) {
                usePlatformAuthStore.getState().logout();
                window.location.href = '/platform/login';
            }
        }
        return Promise.reject(error);
    }
);
