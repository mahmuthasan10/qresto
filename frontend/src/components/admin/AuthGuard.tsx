'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore, StaffRole } from '@/stores/authStore';

interface AuthGuardProps {
    children: React.ReactNode;
}

const ROLE_PERMISSIONS: Record<StaffRole, string[]> = {
    owner: ['*'],
    manager: ['/admin/dashboard', '/admin/menu', '/admin/tables', '/admin/orders', '/admin/kitchen', '/admin/treats', '/admin/analytics'],
    waiter: ['/admin/orders', '/admin/treats'],
    kitchen: ['/admin/kitchen', '/admin/orders'],
};

export default function AuthGuard({ children }: AuthGuardProps) {
    const router = useRouter();
    const pathname = usePathname();
    const { isAuthenticated, accessToken, role = 'owner' } = useAuthStore();

    const isReady = isAuthenticated && !!accessToken;

    useEffect(() => {
        if (!isAuthenticated || !accessToken) {
            router.replace('/admin/login');
            return;
        }

        // Rol erişim kontrolü (URL üzerinden izinsiz giriş denemesi)
        if (pathname && !pathname.includes('/admin/forbidden') && !pathname.includes('/admin/login')) {
            const allowedPaths = ROLE_PERMISSIONS[role] || [];
            if (!allowedPaths.includes('*')) {
                const hasAccess = allowedPaths.some(p => pathname === p || pathname.startsWith(`${p}/`));
                if (!hasAccess) {
                    router.replace('/admin/forbidden');
                }
            }
        }
    }, [isAuthenticated, accessToken, role, pathname, router]);

    if (!isReady) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-100">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-gray-600">Yükleniyor...</p>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
