'use client';

import { useEffect, useState, use, useCallback } from 'react';
import Link from 'next/link';
import { platformApi } from '@/stores/platformAuthStore';
import {
    ChevronLeft,
    Building2,
    Calendar,
    Banknote,
    TrendingUp,
    Percent,
    ShoppingBag,
    Plus,
    Users,
    Clock,
    Palette
} from 'lucide-react';
import toast from 'react-hot-toast';

interface RestaurantDetail {
    id: number;
    name: string;
    slug: string;
    email: string;
    phone: string | null;
    address: string | null;
    latitude: number;
    longitude: number;
    locationRadius: number;
    sessionTimeout: number;
    logoUrl: string | null;
    isActive: boolean;
    subscriptionPlan: string;
    subscriptionExpiresAt: string | null;
    openingHours?: Record<string, Array<{ open: string; close: string }>>;
    themeSettings?: {
        primaryColor?: string;
        secondaryColor?: string;
        accentColor?: string;
    };
    createdAt: string;
    updatedAt: string;
    _count: {
        tables: number;
        menuItems: number;
        orders: number;
        staff: number;
    };
}

interface StatsData {
    range: number;
    revenue: number;
    orderCount: number;
    averageBasket: number;
    cancellationRate: number;
    statusDistribution: {
        completed: number;
        cancelled: number;
        other: number;
    };
    dailyStats: Array<{ date: string; orderCount: number; revenue: number }>;
    top5Items: Array<{ name: string; quantity: number }>;
    recentOrders: Array<{
        id: number;
        orderNumber: string;
        tableNumber: string;
        status: string;
        totalAmount: number;
        createdAt: string;
    }>;
}

interface FeeItem {
    id: number;
    amount: number;
    source: string;
    periodStart: string;
    periodEnd: string;
    paidAt: string;
    note: string | null;
}

interface StaffItem {
    id: number;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    createdAt: string;
}

export default function PlatformRestaurantDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const resolvedParams = use(params);
    const id = resolvedParams.id;

    const [activeTab, setActiveTab] = useState<'stats' | 'settings'>('stats');
    const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
    const [loading, setLoading] = useState(true);

    // Stats tab states
    const [range, setRange] = useState<7 | 30 | 90>(30);
    const [stats, setStats] = useState<StatsData | null>(null);
    const [statsLoading, setStatsLoading] = useState(false);

    // Settings tab: Abonelik
    const [plan, setPlan] = useState('');
    const [expiresAt, setExpiresAt] = useState('');
    const [isActive, setIsActive] = useState(true);
    const [suspendReason, setSuspendReason] = useState('');
    const [updatingSubscription, setUpdatingSubscription] = useState(false);

    // Settings tab: Tahsilat
    const [fees, setFees] = useState<FeeItem[]>([]);
    const [feeAmount, setFeeAmount] = useState('');
    const [feePeriodStart, setFeePeriodStart] = useState('');
    const [feePeriodEnd, setFeePeriodEnd] = useState('');
    const [feePaidAt, setFeePaidAt] = useState(new Date().toISOString().split('T')[0]);
    const [feeNote, setFeeNote] = useState('');
    const [recordingFee, setRecordingFee] = useState(false);

    // Settings tab: Personel
    const [staffList, setStaffList] = useState<StaffItem[]>([]);

    const fetchDetail = useCallback(async () => {
        try {
            const res = await platformApi.get(`/restaurants/${id}`);
            const data: RestaurantDetail = res.data.restaurant;
            setRestaurant(data);
            setPlan(data.subscriptionPlan);
            setIsActive(data.isActive);
            if (data.subscriptionExpiresAt) {
                setExpiresAt(data.subscriptionExpiresAt.slice(0, 10));
            }
        } catch (err) {
            console.error('Fetch detail failed', err);
            toast.error('Restoran detayları alınamadı');
        } finally {
            setLoading(false);
        }
    }, [id]);

    const fetchStats = useCallback(async (r: 7 | 30 | 90) => {
        setStatsLoading(true);
        try {
            const res = await platformApi.get(`/restaurants/${id}/stats`, { params: { range: r } });
            setStats(res.data);
        } catch (err) {
            console.error('Fetch stats failed', err);
        } finally {
            setStatsLoading(false);
        }
    }, [id]);

    const fetchFees = useCallback(async () => {
        try {
            const res = await platformApi.get(`/restaurants/${id}/fees`);
            setFees(res.data.fees);
        } catch (err) {
            console.error('Fetch fees failed', err);
        }
    }, [id]);

    const fetchStaff = useCallback(async () => {
        try {
            const res = await platformApi.get(`/restaurants/${id}/staff`);
            setStaffList(res.data.staff);
        } catch (err) {
            console.error('Fetch staff failed', err);
        }
    }, [id]);

    useEffect(() => {
        fetchDetail();
        fetchStats(range);
        fetchFees();
        fetchStaff();
    }, [fetchDetail, fetchStats, fetchFees, fetchStaff, range]);

    const handleUpdateSubscription = async (e: React.FormEvent) => {
        e.preventDefault();
        if (restaurant && restaurant.isActive && !isActive && !suspendReason.trim()) {
            toast.error('İşletmeyi askıya almak için lütfen bir gerekçe belirtiniz');
            return;
        }

        setUpdatingSubscription(true);
        try {
            await platformApi.patch(`/restaurants/${id}`, {
                subscriptionPlan: plan,
                subscriptionExpiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
                isActive,
                suspendReason: !isActive ? suspendReason : undefined
            });
            toast.success('Abonelik ayarları güncellendi');
            setSuspendReason('');
            fetchDetail();
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { error?: string } } };
            toast.error(axiosErr.response?.data?.error || 'Güncelleme başarısız');
        } finally {
            setUpdatingSubscription(false);
        }
    };

    const handleRecordFee = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = parseFloat(feeAmount);
        if (isNaN(amt) || amt <= 0) {
            toast.error('Geçerli bir tahsilat tutarı girin');
            return;
        }
        if (!feePeriodStart || !feePeriodEnd || !feePaidAt) {
            toast.error('Dönem başlangıç, bitiş ve ödeme tarihi zorunludur');
            return;
        }

        setRecordingFee(true);
        try {
            await platformApi.post(`/restaurants/${id}/fees`, {
                amount: amt,
                periodStart: feePeriodStart,
                periodEnd: feePeriodEnd,
                paidAt: feePaidAt,
                note: feeNote || undefined
            });
            toast.success('Abonelik tahsilatı kaydedildi');
            setFeeAmount('');
            setFeeNote('');
            fetchFees();
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { error?: string } } };
            toast.error(axiosErr.response?.data?.error || 'Tahsilat kaydedilemedi');
        } finally {
            setRecordingFee(false);
        }
    };

    const handleDeactivateStaff = async (staffId: number) => {
        if (!confirm('Bu personeli pasifleştirmek istediğinizden emin misiniz?')) return;
        try {
            await platformApi.patch(`/restaurants/${id}/staff/${staffId}`, { isActive: false });
            toast.success('Personel pasifleştirildi');
            fetchStaff();
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { error?: string } } };
            toast.error(axiosErr.response?.data?.error || 'İşlem başarısız');
        }
    };

    const formatCurrency = (amt: number) => {
        return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amt);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!restaurant) {
        return <div className="text-center py-12 text-slate-400">Restoran bulunamadı</div>;
    }

    const maxDailyRevenue = Math.max(...(stats?.dailyStats.map(d => d.revenue) || [1]), 10);
    const maxDailyOrders = Math.max(...(stats?.dailyStats.map(d => d.orderCount) || [1]), 1);

    return (
        <div className="space-y-6">
            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Link
                        href="/platform/restaurants"
                        className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition"
                    >
                        <ChevronLeft size={20} />
                    </Link>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl font-bold tracking-tight text-white">{restaurant.name}</h1>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${
                                restaurant.isActive
                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                    : 'bg-red-500/10 text-red-400 border-red-500/20'
                            }`}>
                                {restaurant.isActive ? 'Aktif' : 'Askıda'}
                            </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{restaurant.email} · Kayıt: {new Date(restaurant.createdAt).toLocaleDateString('tr-TR')}</p>
                    </div>
                </div>

                {/* Tab Switcher */}
                <div className="flex bg-slate-900 border border-slate-800 p-1 rounded-xl">
                    <button
                        onClick={() => setActiveTab('stats')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                            activeTab === 'stats'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        İstatistik
                    </button>
                    <button
                        onClick={() => setActiveTab('settings')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                            activeTab === 'settings'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        Ayarlar
                    </button>
                </div>
            </div>

            {/* TAB 1: İSTATİSTİK */}
            {activeTab === 'stats' && (
                <div className="space-y-6">
                    {/* Range Filter */}
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-400">
                            Aşağıdaki metrikler işletmenin kendi müşteri siparişlerini gösterir.
                        </p>
                        <div className="flex bg-slate-900 border border-slate-800 p-1 rounded-xl gap-1">
                            {[7, 30, 90].map((r) => (
                                <button
                                    key={r}
                                    onClick={() => setRange(r as 7 | 30 | 90)}
                                    className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                                        range === r
                                            ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/30'
                                            : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    Son {r} Gün
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 4 Cards (Başlıklarında 'İşletme cirosu' / sipariş adedi yazar) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <span className="text-xs text-slate-400">İşletme Cirosu (Toplam)</span>
                            <p className="text-2xl font-bold text-white mt-2">
                                {formatCurrency(stats?.revenue || 0)}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">Son {range} gün tamamlanan siparişler</p>
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <span className="text-xs text-slate-400">İşletme Sipariş Adedi</span>
                            <p className="text-2xl font-bold text-white mt-2">
                                {stats?.orderCount || 0}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">Teslim edilen siparişler</p>
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <span className="text-xs text-slate-400">Ortalama Sepet Tutarı</span>
                            <p className="text-2xl font-bold text-white mt-2">
                                {formatCurrency(stats?.averageBasket || 0)}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">Sipariş başına ortalama</p>
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <span className="text-xs text-slate-400">Sipariş İptal Oranı</span>
                            <p className="text-2xl font-bold text-white mt-2">
                                %{stats?.cancellationRate || 0}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1">İptal edilen sipariş yüzdesi</p>
                        </div>
                    </div>

                    {/* Günlük Sipariş ve Günlük Ciro Çubukları */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Günlük İşletme Cirosu (CSS Çubuk) */}
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <h3 className="text-sm font-semibold text-white mb-1">Günlük İşletme Cirosu</h3>
                            <p className="text-xs text-slate-500 mb-4">Son {range} gün ciro değişimi (TRY)</p>
                            <div className="flex items-end gap-1.5 h-36 border-b border-slate-800 overflow-x-auto pb-1">
                                {(stats?.dailyStats || []).map((d) => {
                                    const pct = Math.max(Math.round((d.revenue / maxDailyRevenue) * 100), 4);
                                    return (
                                        <div key={d.date} className="flex-1 min-w-[8px] flex flex-col items-center justify-end h-full group">
                                            <div
                                                style={{ height: `${pct}%` }}
                                                className="w-full bg-emerald-500/80 hover:bg-emerald-400 rounded-t transition"
                                                title={`${d.date}: ${formatCurrency(d.revenue)}`}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Günlük Sipariş Adedi (CSS Çubuk) */}
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <h3 className="text-sm font-semibold text-white mb-1">Günlük Sipariş Adedi</h3>
                            <p className="text-xs text-slate-500 mb-4">Son {range} gün adet değişimi</p>
                            <div className="flex items-end gap-1.5 h-36 border-b border-slate-800 overflow-x-auto pb-1">
                                {(stats?.dailyStats || []).map((d) => {
                                    const pct = Math.max(Math.round((d.orderCount / maxDailyOrders) * 100), 4);
                                    return (
                                        <div key={d.date} className="flex-1 min-w-[8px] flex flex-col items-center justify-end h-full group">
                                            <div
                                                style={{ height: `${pct}%` }}
                                                className="w-full bg-indigo-500/80 hover:bg-indigo-400 rounded-t transition"
                                                title={`${d.date}: ${d.orderCount} sipariş`}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* En Çok Satan 5 Ürün & Durum Dağılımı */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <h3 className="text-sm font-semibold text-white mb-3">En Çok Satan 5 Ürün</h3>
                            <div className="divide-y divide-slate-800/80">
                                {(stats?.top5Items || []).map((item, idx) => (
                                    <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                            <span className="w-5 text-slate-500 font-bold">{idx + 1}.</span>
                                            <span className="font-medium text-slate-200">{item.name}</span>
                                        </div>
                                        <span className="font-bold text-indigo-400">{item.quantity} adet</span>
                                    </div>
                                ))}
                                {(!stats?.top5Items || stats.top5Items.length === 0) && (
                                    <p className="text-xs text-slate-500 py-3 text-center">Bu dönemde satış yok</p>
                                )}
                            </div>
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                            <h3 className="text-sm font-semibold text-white mb-3">Sipariş Durum Dağılımı</h3>
                            <div className="space-y-3 pt-2">
                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-emerald-400 font-medium">Tamamlanan</span>
                                        <span className="text-white font-bold">{stats?.statusDistribution.completed || 0}</span>
                                    </div>
                                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                                        <div
                                            className="bg-emerald-500 h-full rounded-full"
                                            style={{
                                                width: `${stats?.orderCount ? ((stats.statusDistribution.completed / (stats.statusDistribution.completed + stats.statusDistribution.cancelled + stats.statusDistribution.other)) * 100) : 0}%`
                                            }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-red-400 font-medium">İptal Edilen</span>
                                        <span className="text-white font-bold">{stats?.statusDistribution.cancelled || 0}</span>
                                    </div>
                                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                                        <div
                                            className="bg-red-500 h-full rounded-full"
                                            style={{
                                                width: `${stats?.orderCount ? ((stats.statusDistribution.cancelled / (stats.statusDistribution.completed + stats.statusDistribution.cancelled + stats.statusDistribution.other)) * 100) : 0}%`
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Son 20 Sipariş (Salt Okunur) */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                        <h3 className="text-sm font-semibold text-white mb-1">Son 20 Sipariş (Salt Okunur)</h3>
                        <p className="text-xs text-slate-500 mb-4">Sipariş durumu platform üzerinden değiştirilemez.</p>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-slate-300">
                                <thead className="bg-slate-950/60 uppercase text-slate-500 border-b border-slate-800">
                                    <tr>
                                        <th className="px-4 py-2.5">Sipariş No</th>
                                        <th className="px-4 py-2.5">Masa</th>
                                        <th className="px-4 py-2.5">Durum</th>
                                        <th className="px-4 py-2.5">Tutar</th>
                                        <th className="px-4 py-2.5">Tarih</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {(stats?.recentOrders || []).map((o) => (
                                        <tr key={o.id} className="hover:bg-slate-800/30">
                                            <td className="px-4 py-2.5 font-bold text-white">#{o.orderNumber}</td>
                                            <td className="px-4 py-2.5 text-slate-400">Masa {o.tableNumber}</td>
                                            <td className="px-4 py-2.5">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                    o.status === 'completed'
                                                        ? 'bg-emerald-500/10 text-emerald-400'
                                                        : o.status === 'cancelled'
                                                        ? 'bg-red-500/10 text-red-400'
                                                        : 'bg-amber-500/10 text-amber-400'
                                                }`}>
                                                    {o.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 font-semibold text-white">{formatCurrency(o.totalAmount)}</td>
                                            <td className="px-4 py-2.5 text-slate-500">{new Date(o.createdAt).toLocaleString('tr-TR')}</td>
                                        </tr>
                                    ))}
                                    {(!stats?.recentOrders || stats.recentOrders.length === 0) && (
                                        <tr>
                                            <td colSpan={5} className="py-6 text-center text-slate-500">Kayıtlı sipariş yok</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: AYARLAR */}
            {activeTab === 'settings' && (
                <div className="space-y-6">
                    {/* Blok 1: Abonelik */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                        <h2 className="text-base font-semibold text-white mb-1">1. Abonelik ve Hizmet Durumu</h2>
                        <p className="text-xs text-slate-400 mb-6">
                            Plan değişikliği menüyü silmez. İşletme askıya alınırsa gerekçe zorunludur ve denetim kütüğüne yazılır.
                        </p>

                        <form onSubmit={handleUpdateSubscription} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-400 mb-1">Abonelik Planı</label>
                                    <select
                                        value={plan}
                                        onChange={(e) => setPlan(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                    >
                                        <option value="trial">Deneme (Trial)</option>
                                        <option value="starter">Başlangıç (Starter)</option>
                                        <option value="pro">Pro</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-400 mb-1">Bitiş Tarihi</label>
                                    <input
                                        type="date"
                                        value={expiresAt}
                                        onChange={(e) => setExpiresAt(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="pt-2 border-t border-slate-800">
                                <label className="flex items-center gap-3 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={isActive}
                                        onChange={(e) => setIsActive(e.target.checked)}
                                        className="w-4 h-4 rounded accent-indigo-600"
                                    />
                                    <span className="text-sm font-medium text-white">İşletme Aktif (Hizmet Veriyor)</span>
                                </label>
                                <p className="text-xs text-slate-500 ml-7 mt-0.5">
                                    İşareti kaldırırsanız işletme askıya alınır ve müşteriler sipariş veremez.
                                </p>
                            </div>

                            {!isActive && (
                                <div className="p-4 bg-red-950/20 border border-red-900/40 rounded-xl space-y-2">
                                    <label className="block text-xs font-bold text-red-400 uppercase tracking-wider">
                                        Askıya Alma Gerekçesi (Zorunlu)
                                    </label>
                                    <textarea
                                        rows={2}
                                        required
                                        placeholder="Örn: Ödeme gecikmesi, işletme talebi..."
                                        value={suspendReason}
                                        onChange={(e) => setSuspendReason(e.target.value)}
                                        className="w-full bg-slate-950 border border-red-900/60 rounded-xl p-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-red-500"
                                    />
                                </div>
                            )}

                            <div className="flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={updatingSubscription}
                                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50 transition"
                                >
                                    {updatingSubscription ? 'Kaydediliyor...' : 'Abonelik Ayarlarını Kaydet'}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Blok 2: Tahsilat (PlatformFee) */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
                        <div>
                            <h2 className="text-base font-semibold text-white mb-1">2. Abonelik Tahsilatı</h2>
                            <p className="text-xs text-slate-400">
                                Bu işletmeden tahsil edilen abonelik ödemelerini işleyin. Kaynak her zaman &quot;subscription&quot; olarak kaydedilir.
                            </p>
                        </div>

                        {/* Fee Add Form */}
                        <form onSubmit={handleRecordFee} className="bg-slate-950/60 border border-slate-800 p-4 rounded-xl space-y-3">
                            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Yeni Tahsilat Ekle</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">Tutar (TL)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        placeholder="699"
                                        value={feeAmount}
                                        onChange={(e) => setFeeAmount(e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">Dönem Başı</label>
                                    <input
                                        type="date"
                                        required
                                        value={feePeriodStart}
                                        onChange={(e) => setFeePeriodStart(e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">Dönem Sonu</label>
                                    <input
                                        type="date"
                                        required
                                        value={feePeriodEnd}
                                        onChange={(e) => setFeePeriodEnd(e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">Ödeme Tarihi</label>
                                    <input
                                        type="date"
                                        required
                                        value={feePaidAt}
                                        onChange={(e) => setFeePaidAt(e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
                                    />
                                </div>
                            </div>

                            <div className="flex gap-3 items-center">
                                <input
                                    type="text"
                                    placeholder="Not / Açıklama (Opsiyonel)"
                                    value={feeNote}
                                    onChange={(e) => setFeeNote(e.target.value)}
                                    className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-600"
                                />
                                <button
                                    type="submit"
                                    disabled={recordingFee}
                                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50 whitespace-nowrap transition"
                                >
                                    {recordingFee ? 'İşleniyor...' : 'Tahsilatı Kaydet'}
                                </button>
                            </div>
                        </form>

                        {/* Fee List */}
                        <div className="space-y-2">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Geçmiş Tahsilatlar</h3>
                            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden">
                                {fees.map((f) => (
                                    <div key={f.id} className="p-3 bg-slate-950/40 flex items-center justify-between text-xs">
                                        <div>
                                            <p className="font-semibold text-white">
                                                {formatCurrency(f.amount)} · <span className="text-slate-400 font-normal">Kaynak: {f.source}</span>
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                Ödendi: {new Date(f.paidAt).toLocaleDateString('tr-TR')} · Dönem: {new Date(f.periodStart).toLocaleDateString('tr-TR')} - {new Date(f.periodEnd).toLocaleDateString('tr-TR')}
                                                {f.note ? ` (${f.note})` : ''}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                                {fees.length === 0 && (
                                    <div className="p-6 text-center text-xs text-slate-500">
                                        Bu işletmeye ait henüz bir tahsilat kaydı bulunmamaktadır.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Blok 3: Personel & Ayarlar Salt Okunur */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
                        <div>
                            <h2 className="text-base font-semibold text-white mb-1">3. Personel ve İşletme Ayarları (Salt Okunur)</h2>
                            <p className="text-xs text-slate-400">
                                Platform operatörü şifre göremez veya yeni personel ekleyemez; gerektiğinde personeli pasifleştirebilir.
                            </p>
                        </div>

                        {/* Personel Listesi */}
                        <div className="space-y-3">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                                <Users size={14} /> İşletme Personeli
                            </h3>
                            <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden">
                                {staffList.map((s) => (
                                    <div key={s.id} className="p-3 bg-slate-950/40 flex items-center justify-between text-xs">
                                        <div>
                                            <p className="font-semibold text-white">{s.name} <span className="text-slate-400 font-normal">({s.email})</span></p>
                                            <p className="text-[11px] text-slate-500">Rol: {s.role} · Eklenme: {new Date(s.createdAt).toLocaleDateString('tr-TR')}</p>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                s.isActive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                                            }`}>
                                                {s.isActive ? 'Aktif' : 'Pasif'}
                                            </span>
                                            {s.isActive && (
                                                <button
                                                    onClick={() => handleDeactivateStaff(s.id)}
                                                    className="px-2.5 py-1 bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-800/50 rounded-lg text-[11px] transition"
                                                >
                                                    Pasifleştir
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                                {staffList.length === 0 && (
                                    <div className="p-4 text-center text-xs text-slate-500">Eklenmiş personel yok</div>
                                )}
                            </div>
                        </div>

                        {/* Çalışma Saatleri & Renkler Salt Okunur */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800">
                            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                                    <Clock size={14} /> Çalışma Saatleri (Salt Okunur)
                                </h4>
                                <div className="space-y-1 text-xs text-slate-300">
                                    {restaurant.openingHours ? (
                                        Object.entries(restaurant.openingHours).map(([day, slots]) => (
                                            <div key={day} className="flex justify-between py-0.5 border-b border-slate-900">
                                                <span className="uppercase font-semibold text-slate-400">{day}:</span>
                                                <span>
                                                    {slots && slots.length > 0
                                                        ? slots.map(s => `${s.open} - ${s.close}`).join(', ')
                                                        : 'Kapalı'}
                                                </span>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-slate-500">Belirtilmemiş</p>
                                    )}
                                </div>
                            </div>

                            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                                    <Palette size={14} /> Tema Renkleri (Salt Okunur)
                                </h4>
                                <div className="space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-400">Ana Renk (Primary):</span>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-slate-300">{restaurant.themeSettings?.primaryColor || '#f97316'}</span>
                                            <div
                                                className="w-4 h-4 rounded-full border border-white/20"
                                                style={{ backgroundColor: restaurant.themeSettings?.primaryColor || '#f97316' }}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-400">İkinci Renk (Secondary):</span>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-slate-300">{restaurant.themeSettings?.secondaryColor || '#1f2937'}</span>
                                            <div
                                                className="w-4 h-4 rounded-full border border-white/20"
                                                style={{ backgroundColor: restaurant.themeSettings?.secondaryColor || '#1f2937' }}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-400">Vurgu Renk (Accent):</span>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-slate-300">{restaurant.themeSettings?.accentColor || '#ef4444'}</span>
                                            <div
                                                className="w-4 h-4 rounded-full border border-white/20"
                                                style={{ backgroundColor: restaurant.themeSettings?.accentColor || '#ef4444' }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
