'use client';

import { useEffect, useState, useCallback } from 'react';
import { platformApi } from '@/stores/platformAuthStore';
import {
    Store,
    AlertTriangle,
    CreditCard,
    ArrowUpRight,
    TrendingUp,
    ChevronRight,
    RefreshCw
} from 'lucide-react';
import Link from 'next/link';

interface ChartItem {
    key: string;
    label: string;
    amount: number;
}

interface PlatformOverviewStats {
    paidTotal: number;
    totalRestaurants: number;
    activeRestaurants: number;
    expiringIn7Days: number;
    posCommission: number;
    posCommissionBadge: string;
    selectedPeriod: {
        startDate: string;
        endDate: string;
        isDaily: boolean;
        totalPaidInPeriod: number;
    };
    chartSeries: ChartItem[];
    planDistribution: Record<string, number>;
    recentRegistrations: Array<{
        id: number;
        name: string;
        email: string;
        packageName: string;
        createdAt: string;
        isActive: boolean;
    }>;
    recentFees: Array<{
        id: number;
        restaurantId?: number;
        restaurantName: string;
        packageName: string;
        amount: number;
        periodStart: string;
        periodEnd: string;
        paidAt: string;
        note?: string;
    }>;
}

export default function PlatformDashboardPage() {
    const [stats, setStats] = useState<PlatformOverviewStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [filterMode, setFilterMode] = useState<'month' | 'range'>('month');

    // Default current month YYYY-MM
    const today = new Date();
    const currentMonthStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);

    // Range defaults: 30 days ago to today
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
    const [endDate, setEndDate] = useState(today.toISOString().slice(0, 10));

    const fetchStats = useCallback(async () => {
        setLoading(true);
        try {
            let url = '/stats';
            if (filterMode === 'month') {
                url = `/stats?month=${selectedMonth}`;
            } else if (filterMode === 'range') {
                if (startDate && endDate) {
                    url = `/stats?from=${startDate}&to=${endDate}`;
                }
            }
            const res = await platformApi.get(url);
            setStats(res.data);
        } catch (err) {
            console.error('Stats fetch failed', err);
        } finally {
            setLoading(false);
        }
    }, [filterMode, selectedMonth, startDate, endDate]);

    useEffect(() => {
        fetchStats();
    }, [fetchStats]);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount);
    };

    const topCards = [
        {
            title: 'Toplam Bize Ödenen',
            value: formatCurrency(stats?.paidTotal || 0),
            icon: TrendingUp,
            color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
            desc: 'Kümülatif abonelik geliri'
        },
        {
            title: 'Aktif / Toplam İşletme',
            value: `${stats?.activeRestaurants || 0} / ${stats?.totalRestaurants || 0}`,
            icon: Store,
            color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
            desc: 'Hizmet veren restoranlar'
        },
        {
            title: '7 Günde Süresi Dolacak',
            value: stats?.expiringIn7Days || 0,
            icon: AlertTriangle,
            color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
            desc: 'Yenileme yaklaşan işletmeler'
        },
        {
            title: 'Sanal POS Komisyonu',
            value: '0,00 ₺',
            icon: CreditCard,
            color: 'text-slate-400 bg-slate-800 border-slate-700',
            badge: stats?.posCommissionBadge || 'Yakında',
            desc: 'Sanal POS komisyon kasası'
        }
    ];

    const chartItems = stats?.chartSeries || [];
    const maxAmount = Math.max(...chartItems.map(i => i.amount), 100);

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-white">Platform Genel Bakış</h1>
                    <p className="text-sm text-slate-400 mt-1">
                        QResto operatör paneli: abonelik tahsilatları ve işletme metrikleri.
                    </p>
                </div>
                <button
                    onClick={() => fetchStats()}
                    disabled={loading}
                    className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 transition border border-slate-700 disabled:opacity-50"
                >
                    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                    <span>Yenile</span>
                </button>
            </div>

            {/* 4 Top Cards (Section 7.1: No "Bu ay" or "Geçen ay") */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {topCards.map((card, idx) => {
                    const Icon = card.icon;
                    return (
                        <div
                            key={idx}
                            className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-400">{card.title}</span>
                                <div className="flex items-center gap-2">
                                    {card.badge && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 uppercase tracking-wider">
                                            {card.badge}
                                        </span>
                                    )}
                                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center border ${card.color}`}>
                                        <Icon size={16} />
                                    </div>
                                </div>
                            </div>
                            <div className="mt-3">
                                <p className="text-2xl font-bold tracking-tight text-white">{card.value}</p>
                                <p className="text-xs text-slate-500 mt-1">{card.desc}</p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Section 7.1: İstatistik bloğu "Aylık tahsilat" başlığıyla */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h2 className="text-base font-semibold text-white">Aylık Tahsilat</h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Bize ödenen abonelik tutarları (İşletme cirosu bu özete dahil değildir)
                        </p>
                    </div>

                    {/* Filter controls: Month selector OR Date range */}
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-medium">
                            <button
                                type="button"
                                onClick={() => setFilterMode('month')}
                                className={`px-3 py-1.5 rounded-lg transition ${
                                    filterMode === 'month'
                                        ? 'bg-indigo-600 text-white shadow'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                Ay Seç
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterMode('range')}
                                className={`px-3 py-1.5 rounded-lg transition ${
                                    filterMode === 'range'
                                        ? 'bg-indigo-600 text-white shadow'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                Tarih Aralığı
                            </button>
                        </div>

                        {filterMode === 'month' ? (
                            <div className="flex items-center gap-2">
                                <input
                                    type="month"
                                    value={selectedMonth}
                                    onChange={(e) => setSelectedMonth(e.target.value)}
                                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                                />
                            </div>
                        ) : (
                            <div className="flex items-center gap-2">
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                                />
                                <span className="text-slate-500 text-xs">-</span>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Period Total Summary */}
                <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                        Seçili Pencerede Toplam Tahsilat:{' '}
                        <strong className="text-emerald-400 font-semibold text-sm">
                            {formatCurrency(stats?.selectedPeriod?.totalPaidInPeriod || 0)}
                        </strong>
                    </span>
                    <span>
                        {stats?.selectedPeriod?.isDaily ? 'Günlük Görünüm' : 'Aylık Görünüm'}
                    </span>
                </div>

                {/* CSS Bar Chart */}
                <div className="relative pt-6">
                    {loading ? (
                        <div className="h-48 flex items-center justify-center">
                            <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : chartItems.length === 0 ? (
                        <div className="h-48 flex items-center justify-center text-xs text-slate-500">
                            Grafik verisi bulunamadı.
                        </div>
                    ) : (
                        <div className="flex items-end gap-1.5 sm:gap-2 h-48 border-b border-slate-800 pb-1 overflow-x-auto">
                            {chartItems.map((item) => {
                                const pct = Math.max(Math.round((item.amount / maxAmount) * 100), item.amount > 0 ? 6 : 2);
                                return (
                                    <div
                                        key={item.key}
                                        className="flex-1 min-w-[20px] max-w-[48px] flex flex-col items-center gap-1.5 h-full justify-end group relative"
                                    >
                                        <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition pointer-events-none bg-slate-950 border border-slate-700 px-2 py-0.5 rounded text-[10px] text-white whitespace-nowrap z-10 shadow-lg">
                                            {item.key}: {formatCurrency(item.amount)}
                                        </div>
                                        <div
                                            style={{ height: `${pct}%` }}
                                            className={`w-full rounded-t-sm transition-all group-hover:brightness-125 ${
                                                item.amount > 0
                                                    ? 'bg-gradient-to-t from-indigo-600 to-indigo-400'
                                                    : 'bg-slate-800/60'
                                            }`}
                                        />
                                        <span className="text-[10px] text-slate-500 truncate w-full text-center mt-1">
                                            {item.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Alt Tablo: Seçilen aralıktaki tahsilat satırları */}
                <div className="pt-2">
                    <h3 className="text-sm font-semibold text-white mb-3">
                        Dönem İçi Tahsilatlar ({stats?.recentFees?.length || 0})
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-slate-800">
                        <table className="w-full text-left text-xs text-slate-300">
                            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                                <tr>
                                    <th className="py-2.5 px-4 font-semibold">İşletme</th>
                                    <th className="py-2.5 px-4 font-semibold">Paket</th>
                                    <th className="py-2.5 px-4 font-semibold">Tutar</th>
                                    <th className="py-2.5 px-4 font-semibold">Dönem</th>
                                    <th className="py-2.5 px-4 font-semibold">Ödeme Tarihi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/60">
                                {stats?.recentFees && stats.recentFees.length > 0 ? (
                                    stats.recentFees.map((fee) => (
                                        <tr key={fee.id} className="hover:bg-slate-800/30 transition">
                                            <td className="py-3 px-4 font-medium text-white">
                                                {fee.restaurantName}
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                                    {fee.packageName}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 font-semibold text-emerald-400">
                                                {formatCurrency(fee.amount)}
                                            </td>
                                            <td className="py-3 px-4 text-slate-400">
                                                {new Date(fee.periodStart).toLocaleDateString('tr-TR')} - {new Date(fee.periodEnd).toLocaleDateString('tr-TR')}
                                            </td>
                                            <td className="py-3 px-4 text-slate-400">
                                                {new Date(fee.paidAt).toLocaleDateString('tr-TR')}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={5} className="py-6 text-center text-slate-500">
                                            Bu aralıkta tahsilat yok.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Plan Dağılımı ve Son 8 Kayıt */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Plan Dağılımı (Paket adına göre) */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-white mb-1">Plan Dağılımı</h2>
                        <p className="text-xs text-slate-400 mb-6">Kayıtlı işletmelerin aktif paket durumları</p>

                        <div className="space-y-4">
                            {Object.entries(stats?.planDistribution || {}).map(([pkgName, count]) => {
                                const total = stats?.totalRestaurants || 1;
                                const pct = Math.round((count / total) * 100);
                                const isExpired = pkgName === 'expired';
                                return (
                                    <div key={pkgName}>
                                        <div className="flex justify-between text-xs mb-1">
                                            <span className={`font-medium ${isExpired ? 'text-red-400' : 'text-slate-200'}`}>
                                                {isExpired ? 'Süresi Dolmuş / Pasif' : pkgName}
                                            </span>
                                            <span className="text-slate-300 font-bold">{count}</span>
                                        </div>
                                        <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                                            <div
                                                className={`h-full rounded-full ${
                                                    isExpired ? 'bg-red-500' : 'bg-indigo-500'
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="pt-6 mt-6 border-t border-slate-800 text-center">
                        <Link
                            href="/platform/restaurants"
                            className="text-xs text-indigo-400 hover:text-indigo-300 font-medium inline-flex items-center gap-1"
                        >
                            Tüm İşletmeleri İncele <ChevronRight size={14} />
                        </Link>
                    </div>
                </div>

                {/* Son 8 Kayıt */}
                <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h2 className="text-base font-semibold text-white">Son Kayıt Olan 8 İşletme</h2>
                            <p className="text-xs text-slate-400">Platforma en son katılan restoranlar</p>
                        </div>
                        <Link
                            href="/platform/restaurants"
                            className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                        >
                            Tümünü Gör
                        </Link>
                    </div>

                    <div className="divide-y divide-slate-800/80">
                        {stats?.recentRegistrations && stats.recentRegistrations.length > 0 ? (
                            stats.recentRegistrations.map((r) => (
                                <div key={r.id} className="py-3 flex items-center justify-between hover:bg-slate-800/20 px-2 rounded-lg transition">
                                    <div>
                                        <p className="text-sm font-semibold text-white">{r.name}</p>
                                        <p className="text-xs text-slate-500">
                                            {r.email} · {new Date(r.createdAt).toLocaleDateString('tr-TR')}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase bg-indigo-500/10 text-indigo-400 border-indigo-500/20">
                                            {r.packageName}
                                        </span>
                                        <Link
                                            href={`/platform/restaurants/${r.id}`}
                                            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
                                        >
                                            <ArrowUpRight size={16} />
                                        </Link>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <p className="text-xs text-slate-500 py-6 text-center">Henüz kayıtlı restoran yok</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
