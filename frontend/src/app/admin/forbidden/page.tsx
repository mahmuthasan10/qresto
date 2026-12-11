'use client';

import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';

export default function ForbiddenPage() {
    const { role } = useAuthStore();

    // Rolüne göre gidebileceği ana sayfa
    const getHomeUrl = () => {
        if (role === 'kitchen') return '/admin/kitchen';
        if (role === 'waiter') return '/admin/orders';
        return '/admin/dashboard';
    };

    return (
        <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-2xl p-8 text-center shadow-lg border border-gray-200">
                <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <ShieldAlert size={36} />
                </div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Erişim Reddedildi (403)</h1>
                <p className="text-gray-600 text-sm mb-6">
                    Bu sayfaya erişmek için gerekli yetkiye sahip değilsiniz.
                </p>
                <Link
                    href={getHomeUrl()}
                    className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 bg-orange-600 hover:bg-orange-700 text-white font-medium rounded-xl transition-colors shadow-sm"
                >
                    <ArrowLeft size={18} />
                    Yetkili Sayfaya Dön
                </Link>
            </div>
        </div>
    );
}
