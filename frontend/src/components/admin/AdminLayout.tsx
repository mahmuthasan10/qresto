'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore, StaffRole } from '@/stores/authStore';
import {
    LayoutDashboard,
    UtensilsCrossed,
    Grid3X3,
    ClipboardList,
    Settings,
    LogOut,
    Menu as MenuIcon,
    X,
    Gift,
    BarChart3,
    ChefHat,
    Users
} from 'lucide-react';

interface SidebarProps {
    isOpen: boolean;
    onClose: () => void;
}

interface MenuItemDef {
    id: string;
    label: string;
    icon: React.ElementType;
    href: string;
    allowedRoles: StaffRole[];
}

const allMenuItems: MenuItemDef[] = [
    { id: 'dashboard', label: 'Özet', icon: LayoutDashboard, href: '/admin/dashboard', allowedRoles: ['owner', 'manager'] },
    { id: 'menu', label: 'Menü', icon: UtensilsCrossed, href: '/admin/menu', allowedRoles: ['owner', 'manager'] },
    { id: 'tables', label: 'Masalar', icon: Grid3X3, href: '/admin/tables', allowedRoles: ['owner', 'manager'] },
    { id: 'orders', label: 'Siparişler', icon: ClipboardList, href: '/admin/orders', allowedRoles: ['owner', 'manager', 'waiter', 'kitchen'] },
    { id: 'kitchen', label: 'Mutfak', icon: ChefHat, href: '/admin/kitchen', allowedRoles: ['owner', 'manager', 'kitchen'] },
    { id: 'treats', label: 'İkramlar', icon: Gift, href: '/admin/treats', allowedRoles: ['owner', 'manager', 'waiter'] },
    { id: 'analytics', label: 'Analitik', icon: BarChart3, href: '/admin/analytics', allowedRoles: ['owner', 'manager'] },
    { id: 'settings', label: 'Ayarlar', icon: Settings, href: '/admin/settings', allowedRoles: ['owner'] },
];

const roleLabels: Record<StaffRole, string> = {
    owner: 'Sahip',
    manager: 'Yönetici',
    waiter: 'Garson',
    kitchen: 'Mutfak'
};

function Sidebar({ isOpen, onClose }: SidebarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const { restaurant, role = 'owner', logout } = useAuthStore();

    const handleLogout = () => {
        logout();
        router.push('/admin/login');
    };

    const visibleItems = allMenuItems.filter(item => item.allowedRoles.includes(role));

    return (
        <>
            {/* Overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                    onClick={onClose}
                />
            )}

            {/* Sidebar */}
            <aside
                className={`fixed inset-y-0 left-0 z-50 w-64 bg-gray-900 text-white transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
            >
                {/* Logo */}
                <div className="h-16 flex items-center justify-between px-6 border-b border-gray-800">
                    <Link href="/admin/dashboard" className="flex items-center gap-3">
                        <span className="text-2xl">🍕</span>
                        <span className="text-xl font-bold">QResto</span>
                    </Link>
                    <button
                        onClick={onClose}
                        className="lg:hidden p-1 text-gray-400 hover:text-white"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Restaurant & Role Info */}
                <div className="px-6 py-4 border-b border-gray-800">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">İşletme</p>
                    <p className="font-semibold text-white truncate mt-0.5">{restaurant?.name || 'Yükleniyor...'}</p>
                    <div className="mt-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-500/20 text-orange-400 border border-orange-500/30">
                            {roleLabels[role] || 'Sahip'}
                        </span>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="p-4 space-y-1 overflow-y-auto max-h-[calc(100vh-210px)]">
                    {visibleItems.map((item) => {
                        const isActive = pathname === item.href || (item.href !== '/admin/dashboard' && pathname?.startsWith(item.href));
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.id}
                                href={item.href}
                                onClick={onClose}
                                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl font-medium text-sm transition-colors ${isActive
                                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/30'
                                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                                    }`}
                            >
                                <Icon size={18} />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                {/* Logout */}
                <div className="absolute bottom-4 left-4 right-4">
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-400 hover:text-red-400 hover:bg-gray-800 rounded-xl transition-colors"
                    >
                        <LogOut size={18} />
                        Çıkış Yap
                    </button>
                </div>
            </aside>
        </>
    );
}

interface AdminLayoutProps {
    children: React.ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const { restaurant, role = 'owner', logout } = useAuthStore();
    const pathname = usePathname();
    const router = useRouter();

    const getCurrentTitle = () => {
        const currentItem = allMenuItems.find(item => pathname === item.href || (item.href !== '/admin/dashboard' && pathname?.startsWith(item.href)));
        return currentItem?.label || 'Admin Panel';
    };

    const handleLogout = () => {
        logout();
        router.push('/admin/login');
    };

    return (
        <div className="min-h-screen bg-gray-100">
            <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

            {/* Main Content */}
            <div className="lg:ml-64">
                {/* Top Bar (6.10: Restoran adı, Rol etiketi, Çıkış, Zil yok) */}
                <header className="h-16 bg-white shadow-sm flex items-center justify-between px-6 sticky top-0 z-30">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="lg:hidden p-2 -ml-2 text-gray-600 hover:text-gray-900"
                        >
                            <MenuIcon size={24} />
                        </button>
                        <h1 className="text-lg font-bold text-gray-900">
                            {getCurrentTitle()}
                        </h1>
                    </div>

                    <div className="flex items-center gap-4">
                        <span className="hidden sm:inline-block font-semibold text-gray-800 text-sm">
                            {restaurant?.name}
                        </span>

                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-100 text-orange-700">
                            {roleLabels[role] || 'Sahip'}
                        </span>

                        <button
                            onClick={handleLogout}
                            title="Çıkış Yap"
                            className="p-2 text-gray-500 hover:text-red-600 rounded-lg hover:bg-gray-100 transition-colors"
                        >
                            <LogOut size={18} />
                        </button>
                    </div>
                </header>

                {/* Page Content */}
                <main className="p-4 lg:p-6">
                    {children}
                </main>
            </div>
        </div>
    );
}
