import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/handleApiError';

export type StaffRole = 'owner' | 'manager' | 'waiter' | 'kitchen';

export interface Restaurant {
    id: number;
    name: string;
    slug: string;
    email: string;
    phone?: string;
    address?: string;
    latitude: number;
    longitude: number;
    locationRadius: number;
    sessionTimeout: number;
    logoUrl?: string;
    subscriptionPlan: string;
    subscriptionExpiresAt?: string | null;
    openingHours?: Record<string, unknown> | null;
    role?: StaffRole;
    themeSettings?: {
        primaryColor?: string;
        secondaryColor?: string;
        accentColor?: string;
        fontFamily?: string;
        borderRadius?: string;
    };
}

export interface StaffUser {
    id: number;
    name: string;
    email: string;
    role: StaffRole;
}

interface AuthState {
    restaurant: Restaurant | null;
    staff: StaffUser | null;
    role: StaffRole;
    accessToken: string | null;
    refreshToken: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;

    login: (email: string, password: string) => Promise<boolean>;
    register: (data: RegisterData) => Promise<boolean>;
    logout: () => void;
    updateRestaurant: (data: Partial<Restaurant>) => void;
    clearError: () => void;
}

interface RegisterData {
    name: string;
    email: string;
    password: string;
    phone?: string;
    address?: string;
    latitude: number;
    longitude: number;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            restaurant: null,
            staff: null,
            role: 'owner',
            accessToken: null,
            refreshToken: null,
            isAuthenticated: false,
            isLoading: false,
            error: null,

            login: async (email: string, password: string) => {
                set({ isLoading: true, error: null });
                try {
                    const response = await api.post('/auth/login', { email, password });
                    const { restaurant, staff, role = 'owner', accessToken, refreshToken } = response.data;

                    localStorage.setItem('accessToken', accessToken);
                    localStorage.setItem('refreshToken', refreshToken);

                    set({
                        restaurant,
                        staff: staff || null,
                        role: (role || 'owner') as StaffRole,
                        accessToken,
                        refreshToken,
                        isAuthenticated: true,
                        isLoading: false,
                    });
                    return true;
                } catch (err) {
                    set({
                        error: getApiErrorMessage(err, 'Giriş yapılırken hata oluştu'),
                        isLoading: false,
                    });
                    return false;
                }
            },

            register: async (data: RegisterData) => {
                set({ isLoading: true, error: null });
                try {
                    const response = await api.post('/auth/register', data);
                    const { restaurant, accessToken, refreshToken } = response.data;

                    localStorage.setItem('accessToken', accessToken);
                    localStorage.setItem('refreshToken', refreshToken);

                    set({
                        restaurant,
                        staff: null,
                        role: 'owner',
                        accessToken,
                        refreshToken,
                        isAuthenticated: true,
                        isLoading: false,
                    });
                    return true;
                } catch (err) {
                    set({
                        error: getApiErrorMessage(err, 'Kayıt olurken hata oluştu'),
                        isLoading: false,
                    });
                    return false;
                }
            },

            logout: () => {
                localStorage.removeItem('accessToken');
                localStorage.removeItem('refreshToken');
                set({
                    restaurant: null,
                    staff: null,
                    role: 'owner',
                    accessToken: null,
                    refreshToken: null,
                    isAuthenticated: false,
                    error: null,
                });
            },

            updateRestaurant: (data: Partial<Restaurant>) => {
                const current = get().restaurant;
                if (current) {
                    set({ restaurant: { ...current, ...data } });
                }
            },

            clearError: () => set({ error: null }),
        }),
        {
            name: 'auth-storage',
            partialize: (state) => ({
                restaurant: state.restaurant,
                staff: state.staff,
                role: state.role,
                accessToken: state.accessToken,
                refreshToken: state.refreshToken,
                isAuthenticated: state.isAuthenticated,
            }),
        }
    )
);
