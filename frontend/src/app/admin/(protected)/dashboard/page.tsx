'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardBody, CardHeader, Badge } from '@/components/ui';
import {
    ClipboardList,
    DollarSign,
    Users,
    TrendingUp,
    Clock,
    AlertCircle,
    ArrowRight,
    Sparkles,
    Grid3X3
} from 'lucide-react';
import api from '@/lib/api';
import { useSocket } from '@/lib/socket';
import { useAuthStore } from '@/stores/authStore';
import toast from 'react-hot-toast';

interface DashboardStats {
    todayOrders: number;
    todayRevenue: number;
    activeTables: number;
    averageOrderValue: number;
    totalTables?: number;
}

interface Order {
    id: number;
    orderNumber: string;
    tableNumber: string | number;
    status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';
    totalAmount: number;
    createdAt: string;
    orderItems: Array<{
        itemName: string;
        quantity: number;
    }>;
}

const PLAN_TABLE_LIMITS: Record<string, number> = {
    trial: 5,
    starter: 15,
    pro: 60,
};

export default function DashboardPage() {
    const router = useRouter();
    const { restaurant, role = 'owner' } = useAuthStore();
    const [stats, setStats] = useState<DashboardStats>({
        todayOrders: 0,
        todayRevenue: 0,
        activeTables: 0,
        averageOrderValue: 0,
        totalTables: 0,
    });
    const [activeOrders, setActiveOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showOnboardingBanner, setShowOnboardingBanner] = useState(false);
    const socket = useSocket();

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const dismissed = localStorage.getItem('onboarding-dismissed');
            if (!dismissed) {
                setShowOnboardingBanner(true);
            }
        }
    }, []);

    const fetchDashboardData = useCallback(async () => {
        try {
            // Fetch stats
            const [statsResponse, ordersResponse, tablesResponse] = await Promise.all([
                api.get('/restaurant/stats'),
                api.get('/orders', { params: { limit: 20 } }),
                api.get('/tables').catch(() => ({ data: { tables: [] } }))
            ]);

            const s = statsResponse.data.stats;
            const tablesCount = tablesResponse.data.tables?.length || 0;

            setStats({
                todayOrders: s?.todayOrders || 0,
                todayRevenue: Number(s?.todayRevenue) || 0,
                activeTables: s?.activeTables || 0,
                averageOrderValue: Number(s?.averageOrderValue) || 0,
                totalTables: tablesCount,
            });

            // Sadece açık siparişler: pending, confirmed, preparing, ready
            const openOrders = (ordersResponse.data.orders || []).filter((o: Order) =>
                ['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)
            );
            setActiveOrders(openOrders);
        } catch (error) {
            console.error('Dashboard data fetch error:', error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchDashboardData();

        // 20 saniyede bir polling
        const interval = setInterval(fetchDashboardData, 20000);
        return () => clearInterval(interval);
    }, [fetchDashboardData]);

    // WebSocket listeners for real-time updates
    useEffect(() => {
        if (!socket || !socket.connected) return;

        const handleNewOrder = (order: Order) => {
            setActiveOrders(prev => [order, ...prev.filter(o => o.id !== order.id)]);
            setStats(prev => ({
                ...prev,
                todayOrders: prev.todayOrders + 1,
                todayRevenue: prev.todayRevenue + Number(order.totalAmount || 0),
            }));
            toast.success(`Yeni sipariş: #${order.orderNumber}`);
        };

        const handleOrderStatusUpdate = (data: { orderId: number; status: string }) => {
            if (['completed', 'cancelled'].includes(data.status)) {
                setActiveOrders(prev => prev.filter(order => order.id !== data.orderId));
            } else {
                setActiveOrders(prev =>
                    prev.map(order =>
                        order.id === data.orderId
                            ? { ...order, status: data.status as Order['status'] }
                            : order
                    )
                );
            }
        };

        socket.on('new_order', handleNewOrder);
        socket.on('order_status_updated', handleOrderStatusUpdate);

        return () => {
            socket.off('new_order', handleNewOrder);
            socket.off('order_status_updated', handleOrderStatusUpdate);
        };
    }, [socket]);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('tr-TR', {
            style: 'currency',
            currency: 'TRY',
            minimumFractionDigits: 0,
        }).format(amount);
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    };

    const getStatusBadge = (status: Order['status']) => {
        const statusMap = {
            pending: 'pending',
            confirmed: 'confirmed',
            preparing: 'preparing',
            ready: 'ready',
            completed: 'completed',
            cancelled: 'cancelled',
        } as const;
        return statusMap[status] || 'pending';
    };

    // Plan şeridi hesaplamaları (Yalnız sahip)
    const planName = restaurant?.subscriptionPlan || 'trial';
    const maxTables = PLAN_TABLE_LIMITS[planName] || 5;
    const tableUsage = `${stats.totalTables || 0}/${maxTables}`;
    
    let daysRemaining = null;
    let isUrgentTrial = false;
    if (restaurant?.subscriptionExpiresAt) {
        const diffMs = new Date(restaurant.subscriptionExpiresAt).getTime() - Date.now();
        daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        if (planName === 'trial' && daysRemaining <= 3) {
            isUrgentTrial = true;
        }
    }

    const statCards = [
        {
            title: 'Bugün Sipariş',
            value: stats.todayOrders,
            icon: ClipboardList,
            color: 'orange',
        },
        {
            title: 'Bugün Gelir',
            value: formatCurrency(stats.todayRevenue),
            icon: DollarSign,
            color: 'green',
        },
        {
            title: 'Aktif Masa',
            value: stats.activeTables,
            icon: Users,
            color: 'blue',
        },
        {
            title: 'Ort. Sipariş',
            value: formatCurrency(stats.averageOrderValue),
            icon: TrendingUp,
            color: 'purple',
        },
    ];

    const colorClasses = {
        orange: 'bg-orange-100 text-orange-600',
        green: 'bg-green-100 text-green-600',
        blue: 'bg-blue-100 text-blue-600',
        purple: 'bg-purple-100 text-purple-600',
    };

    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="h-24 bg-gray-200 rounded-xl animate-pulse" />
                    ))}
                </div>
                <div className="h-64 bg-gray-200 rounded-xl animate-pulse" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Onboarding Banner */}
            {showOnboardingBanner && role === 'owner' && (
                <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-xl p-4 shadow-sm flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/20 rounded-lg">
                            <Sparkles size={20} />
                        </div>
                        <div>
                            <p className="font-semibold text-sm">Hızlı Kurulum Sihirbazı</p>
                            <p className="text-xs text-white/90">Menünüzü ve masalarınızı 4 adımda dakikalar içinde hazırlayın.</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => {
                                localStorage.setItem('onboarding-dismissed', 'true');
                                setShowOnboardingBanner(false);
                            }}
                            className="text-xs text-white/80 hover:text-white"
                        >
                            Kapat
                        </button>
                        <Link
                            href="/admin/onboarding"
                            className="px-3.5 py-1.5 bg-white text-orange-600 font-semibold text-xs rounded-lg hover:bg-orange-50 transition shadow-sm"
                        >
                            Sihirbazı Başlat
                        </Link>
                    </div>
                </div>
            )}

            {/* Plan Info Ribbon (Yalnız Sahip Görür) */}
            {role === 'owner' && (
                <div className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex flex-wrap items-center justify-between gap-3 ${
                    isUrgentTrial
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-white border-gray-200 text-gray-700 shadow-sm'
                }`}>
                    <div className="flex items-center gap-4">
                        <span>
                            <strong className="uppercase font-bold tracking-wider text-orange-600">{planName}</strong> Planı
                        </span>
                        <span className="text-gray-300">|</span>
                        <span>
                            Masa Kullanımı: <strong className="text-gray-900 font-semibold">{tableUsage}</strong>
                        </span>
                        {daysRemaining !== null && (
                            <>
                                <span className="text-gray-300">|</span>
                                <span>
                                    Kalan Süre: <strong className="text-gray-900 font-semibold">{daysRemaining} gün</strong>
                                </span>
                            </>
                        )}
                    </div>

                    {isUrgentTrial && (
                        <div className="flex items-center gap-1.5 text-amber-700 font-semibold">
                            <AlertCircle size={14} />
                            <span>Deneme sürenizin bitmesine 3 günden az kaldı!</span>
                        </div>
                    )}
                </div>
            )}

            {/* Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {statCards.map((stat) => {
                    const Icon = stat.icon;
                    return (
                        <Card key={stat.title} variant="stat">
                            <CardBody className="flex items-center gap-4">
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colorClasses[stat.color as keyof typeof colorClasses]}`}>
                                    <Icon className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                                    <p className="text-sm text-gray-500">{stat.title}</p>
                                </div>
                            </CardBody>
                        </Card>
                    );
                })}
            </div>

            {/* Active Orders */}
            <Card>
                <CardHeader className="flex items-center justify-between">
                    <div>
                        <h2 className="font-bold text-gray-900">Bugünün Açık Siparişleri</h2>
                        <p className="text-xs text-gray-500 mt-0.5">Hazırlık ve servis aşamasındaki siparişler</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 bg-orange-100 text-orange-700 rounded-full">
                        {activeOrders.length} açık sipariş
                    </span>
                </CardHeader>
                <CardBody className="p-0">
                    {activeOrders.length === 0 ? (
                        <div className="p-12 text-center">
                            <ClipboardList className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                            <p className="text-gray-600 font-medium">Bugün henüz sipariş yok</p>
                            <Link
                                href="/admin/tables"
                                className="inline-flex items-center gap-1 text-sm text-orange-600 hover:text-orange-700 font-semibold mt-2"
                            >
                                <Grid3X3 size={16} />
                                Masalar Sayfasına Git
                                <ArrowRight size={14} />
                            </Link>
                        </div>
                    ) : (
                        <div className="divide-y divide-gray-100">
                            {activeOrders.map((order) => {
                                const firstTwoItems = order.orderItems
                                    .slice(0, 2)
                                    .map(item => `${item.quantity}x ${item.itemName}`)
                                    .join(', ');
                                const extraCount = order.orderItems.length - 2;

                                return (
                                    <div
                                        key={order.id}
                                        onClick={() => router.push(`/admin/orders?id=${order.id}`)}
                                        className="p-4 flex items-center justify-between hover:bg-orange-50/50 transition cursor-pointer"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-3">
                                                <span className="font-bold text-gray-900 tracking-wide">#{order.orderNumber}</span>
                                                <span className="font-semibold text-xs px-2 py-0.5 bg-gray-100 text-gray-700 rounded">
                                                    Masa {order.tableNumber}
                                                </span>
                                                <Badge status={getStatusBadge(order.status)} />
                                            </div>
                                            <p className="text-xs text-gray-600">
                                                {firstTwoItems}
                                                {extraCount > 0 && ` +${extraCount} ürün daha`}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold text-gray-900 text-sm">{formatCurrency(order.totalAmount)}</p>
                                            <p className="text-xs text-gray-400 flex items-center justify-end gap-1 mt-0.5">
                                                <Clock className="w-3 h-3" />
                                                {formatTime(order.createdAt)}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardBody>
            </Card>
        </div>
    );
}
