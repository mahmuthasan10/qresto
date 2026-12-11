'use client';

import { useEffect, useState, useCallback } from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui';
import {
    ClipboardList,
    DollarSign,
    TrendingUp,
    Users,
    Sparkles,
    RefreshCw
} from 'lucide-react';
import api from '@/lib/api';

interface Summary {
    totalOrders: number;
    totalRevenue: number;
    averageOrderValue: number;
    activeTables: number;
    cancelledOrders: number;
    completionRate: number;
}

interface TrendItem {
    label: string;
    date?: string;
    hour?: number;
    orders: number;
    revenue: number;
}

interface TopItem {
    rank: number;
    name: string;
    totalQuantity: number;
    totalRevenue: number;
}

interface StatusItem {
    status: string;
    label: string;
    count: number;
    color: string;
}

export default function AnalyticsPage() {
    const [scope, setScope] = useState<'daily' | 'last_30_days' | 'all'>('daily');
    const [isHourly, setIsHourly] = useState(false);
    const [summary, setSummary] = useState<Summary | null>(null);
    const [dailyTrend, setDailyTrend] = useState<TrendItem[]>([]);
    const [topItems, setTopItems] = useState<TopItem[]>([]);
    const [statusDist, setStatusDist] = useState<StatusItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // Filter controls for last_30_days and all
    const today = new Date();
    const currentMonthStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const [allFilterMode, setAllFilterMode] = useState<'month' | 'range'>('month');
    const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);

    // Range defaults:
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
    const [endDate, setEndDate] = useState(today.toISOString().slice(0, 10));

    const fetchAnalytics = useCallback(async () => {
        setIsLoading(true);
        try {
            let queryParams = '';
            if (scope === 'last_30_days') {
                if (startDate && endDate) {
                    queryParams = `?from=${startDate}&to=${endDate}`;
                }
            } else if (scope === 'all') {
                if (allFilterMode === 'month') {
                    queryParams = `?month=${selectedMonth}`;
                } else if (startDate && endDate) {
                    queryParams = `?from=${startDate}&to=${endDate}`;
                }
            }

            const [sumRes, trendRes, topRes, distRes] = await Promise.all([
                api.get(`/analytics/summary${queryParams}`),
                api.get(`/analytics/daily${queryParams}`),
                api.get(`/analytics/top-items${queryParams}&limit=10`),
                api.get(`/analytics/status-distribution${queryParams}`)
            ]);

            setSummary(sumRes.data.summary);
            setDailyTrend(trendRes.data.dailyTrend || []);
            setIsHourly(!!trendRes.data.isHourly);
            setTopItems(topRes.data.topItems || []);
            setStatusDist(distRes.data.statusDistribution || []);

            if (sumRes.data.scope) {
                setScope(sumRes.data.scope);
            }
        } catch (err) {
            console.error('Analytics fetch error', err);
        } finally {
            setIsLoading(false);
        }
    }, [scope, allFilterMode, selectedMonth, startDate, endDate]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount);
    };

    const getScopeBadge = () => {
        if (scope === 'daily') {
            return {
                text: 'Paketiniz: yalnız bugün',
                desc: 'Temel analiz: bugünün verileri saatlik olarak gösterilmektedir.',
                color: 'bg-amber-500/10 text-amber-700 border-amber-300'
            };
        }
        if (scope === 'last_30_days') {
            return {
                text: 'Paketiniz: son 30 gün',
                desc: 'Genişletilmiş analiz: son 30 günün trendleri incelenmektedir.',
                color: 'bg-blue-500/10 text-blue-700 border-blue-300'
            };
        }
        return {
            text: 'Paketiniz: tüm kayıtlar',
            desc: 'Tam kapsamlı profesyonel analiz: geçmişe dönük tüm aylar ve aralıklar.',
            color: 'bg-emerald-500/10 text-emerald-700 border-emerald-300'
        };
    };

    const badge = getScopeBadge();
    const maxRevenue = Math.max(...dailyTrend.map(t => t.revenue), 10);

    return (
        <div className="space-y-6">
            {/* Header & Scope Tag */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl font-bold tracking-tight text-gray-900">İşletme Analitiği</h1>
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${badge.color}`}>
                            <Sparkles size={13} />
                            {badge.text}
                        </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{badge.desc}</p>
                </div>

                <button
                    onClick={() => fetchAnalytics()}
                    disabled={isLoading}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
                >
                    <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
                    <span>Yenile</span>
                </button>
            </div>

            {/* Filter Controls (Clamped strictly by scope) */}
            {scope !== 'daily' && (
                <div className="p-4 bg-white rounded-2xl border border-gray-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="text-xs font-semibold text-gray-700">Filtre ve Zaman Penceresi:</div>

                    {scope === 'last_30_days' && (
                        <div className="flex items-center gap-2 text-xs">
                            <span className="text-gray-500">Tarih Aralığı:</span>
                            <input
                                type="date"
                                value={startDate}
                                min={thirtyDaysAgo.toISOString().slice(0, 10)}
                                max={today.toISOString().slice(0, 10)}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="px-2.5 py-1.5 rounded-xl border border-gray-300 text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                            />
                            <span className="text-gray-400">-</span>
                            <input
                                type="date"
                                value={endDate}
                                max={today.toISOString().slice(0, 10)}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="px-2.5 py-1.5 rounded-xl border border-gray-300 text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                            />
                        </div>
                    )}

                    {scope === 'all' && (
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="inline-flex rounded-xl bg-gray-100 p-1 border border-gray-200 text-xs font-semibold">
                                <button
                                    onClick={() => setAllFilterMode('month')}
                                    className={`px-3 py-1.5 rounded-lg transition ${
                                        allFilterMode === 'month'
                                            ? 'bg-white text-gray-900 shadow-sm'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    Ay Seç
                                </button>
                                <button
                                    onClick={() => setAllFilterMode('range')}
                                    className={`px-3 py-1.5 rounded-lg transition ${
                                        allFilterMode === 'range'
                                            ? 'bg-white text-gray-900 shadow-sm'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    Tarih Aralığı
                                </button>
                            </div>

                            {allFilterMode === 'month' ? (
                                <input
                                    type="month"
                                    value={selectedMonth}
                                    onChange={(e) => setSelectedMonth(e.target.value)}
                                    className="px-3 py-1.5 rounded-xl border border-gray-300 text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                                />
                            ) : (
                                <div className="flex items-center gap-2 text-xs">
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="px-2.5 py-1.5 rounded-xl border border-gray-300 text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                                    />
                                    <span className="text-gray-400">-</span>
                                    <input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className="px-2.5 py-1.5 rounded-xl border border-gray-300 text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Top Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                    <CardBody className="p-5 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-gray-500">Toplam Sipariş</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{summary?.totalOrders || 0}</p>
                            <p className="text-[11px] text-gray-400 mt-1">İptaller dahil</p>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                            <ClipboardList size={20} />
                        </div>
                    </CardBody>
                </Card>

                <Card>
                    <CardBody className="p-5 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-gray-500">İşletme Cirosu</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">
                                {formatCurrency(summary?.totalRevenue || 0)}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-1">Sipariş geliri</p>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <DollarSign size={20} />
                        </div>
                    </CardBody>
                </Card>

                <Card>
                    <CardBody className="p-5 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-gray-500">Ortalama Sepet</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">
                                {formatCurrency(summary?.averageOrderValue || 0)}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-1">Sipariş başı tutar</p>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                            <TrendingUp size={20} />
                        </div>
                    </CardBody>
                </Card>

                <Card>
                    <CardBody className="p-5 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-gray-500">Aktif Masa</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{summary?.activeTables || 0}</p>
                            <p className="text-[11px] text-gray-400 mt-1">Açık oturumlar</p>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                            <Users size={20} />
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* CSS Bar Chart (Section 6.7: Grafik kütüphanesi yok; CSS çubuk) */}
            <Card>
                <CardHeader>
                    <h3 className="font-bold text-gray-900 text-sm">
                        {isHourly ? 'Bugünün Saatlik Satış Trendi (00–23)' : 'Satış ve Ciro Grafiği'}
                    </h3>
                    <p className="text-xs text-gray-500">
                        CSS çubuk grafiği: Çubuk yüksekliği ciroya göredir, üzerine gelerek detayları görebilirsiniz.
                    </p>
                </CardHeader>
                <CardBody>
                    {isLoading ? (
                        <div className="h-56 flex items-center justify-center">
                            <div className="w-7 h-7 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : dailyTrend.length === 0 ? (
                        <div className="h-56 flex items-center justify-center text-xs text-gray-400">
                            Bu dönemde sipariş verisi bulunamadı.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="flex items-end gap-1.5 sm:gap-2 h-56 border-b border-gray-200 pb-2 overflow-x-auto">
                                {dailyTrend.map((item, idx) => {
                                    const pct = Math.max(Math.round((item.revenue / maxRevenue) * 100), item.revenue > 0 ? 8 : 2);
                                    return (
                                        <div
                                            key={idx}
                                            className="flex-1 min-w-[22px] max-w-[48px] flex flex-col items-center gap-1.5 h-full justify-end group relative"
                                        >
                                            <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition pointer-events-none bg-gray-900 text-white px-2.5 py-1 rounded-lg text-[10px] whitespace-nowrap z-20 shadow-lg">
                                                <div className="font-bold">{item.label}</div>
                                                <div>Ciro: {formatCurrency(item.revenue)}</div>
                                                <div>Sipariş: {item.orders} adet</div>
                                            </div>

                                            <div
                                                style={{ height: `${pct}%` }}
                                                className={`w-full rounded-t-sm transition-all group-hover:brightness-95 ${
                                                    item.revenue > 0
                                                        ? 'bg-gradient-to-t from-orange-600 to-orange-400'
                                                        : 'bg-gray-100'
                                                }`}
                                            />
                                            <span className="text-[10px] text-gray-500 truncate w-full text-center">
                                                {item.label}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
                                <span>0 TL</span>
                                <span>Maksimum: {formatCurrency(maxRevenue)}</span>
                            </div>
                        </div>
                    )}
                </CardBody>
            </Card>

            {/* Bottom Section: Gün Gün Tablo (for Pro / all), Top Items & Status Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* En Çok Satan 10 Ürün */}
                <Card>
                    <CardHeader>
                        <h3 className="font-bold text-gray-900 text-sm">En Çok Satan 10 Ürün</h3>
                        <p className="text-xs text-gray-500">Seçili penceredeki en popüler lezzetler</p>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-gray-700">
                                <thead className="bg-gray-50 uppercase text-[10px] tracking-wider text-gray-400 border-b">
                                    <tr>
                                        <th className="py-2.5 px-3">Sıra</th>
                                        <th className="py-2.5 px-3">Ürün</th>
                                        <th className="py-2.5 px-3">Adet</th>
                                        <th className="py-2.5 px-3 text-right">Toplam Tutar</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {topItems.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="py-8 text-center text-gray-400">
                                                Kayıt bulunamadı.
                                            </td>
                                        </tr>
                                    ) : (
                                        topItems.map((item) => (
                                            <tr key={item.rank} className="hover:bg-gray-50/80">
                                                <td className="py-2.5 px-3 font-bold text-gray-400">#{item.rank}</td>
                                                <td className="py-2.5 px-3 font-semibold text-gray-900">{item.name}</td>
                                                <td className="py-2.5 px-3 font-medium text-orange-600">{item.totalQuantity} adet</td>
                                                <td className="py-2.5 px-3 text-right font-bold text-gray-900">
                                                    {formatCurrency(item.totalRevenue)}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardBody>
                </Card>

                {/* Sipariş Durum Dağılımı */}
                <Card>
                    <CardHeader>
                        <h3 className="font-bold text-gray-900 text-sm">Sipariş Durum Dağılımı</h3>
                        <p className="text-xs text-gray-500">Oluşturulan siparişlerin sonuçlanma oranları</p>
                    </CardHeader>
                    <CardBody>
                        {statusDist.length === 0 ? (
                            <div className="py-12 text-center text-xs text-gray-400">Durum verisi yok.</div>
                        ) : (
                            <div className="space-y-4">
                                {statusDist.map((st) => {
                                    const total = summary?.totalOrders || 1;
                                    const pct = Math.round((st.count / total) * 100);
                                    return (
                                        <div key={st.status}>
                                            <div className="flex justify-between text-xs mb-1">
                                                <span className="font-semibold text-gray-700">{st.label}</span>
                                                <span className="text-gray-500 font-bold">{st.count} sipariş (%{pct})</span>
                                            </div>
                                            <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all"
                                                    style={{ width: `${pct}%`, backgroundColor: st.color }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </CardBody>
                </Card>
            </div>

            {/* Gün Gün Tablo (Section 6.7: Scope 'all' olunca altta aynı aralığın gün gün tablosu) */}
            {scope === 'all' && (
                <Card>
                    <CardHeader>
                        <h3 className="font-bold text-gray-900 text-sm">Gün Gün Detay Tablosu</h3>
                        <p className="text-xs text-gray-500">Seçilen dönemin günlük sipariş ve ciro dağılımı</p>
                    </CardHeader>
                    <CardBody>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-gray-700">
                                <thead className="bg-gray-50 uppercase text-[10px] tracking-wider text-gray-400 border-b">
                                    <tr>
                                        <th className="py-2.5 px-4">Tarih</th>
                                        <th className="py-2.5 px-4">Sipariş Sayısı</th>
                                        <th className="py-2.5 px-4 text-right">Toplam Ciro</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {dailyTrend.map((d, i) => (
                                        <tr key={i} className="hover:bg-gray-50">
                                            <td className="py-2.5 px-4 font-semibold text-gray-900">{d.label}</td>
                                            <td className="py-2.5 px-4 font-medium">{d.orders} sipariş</td>
                                            <td className="py-2.5 px-4 text-right font-bold text-gray-900">
                                                {formatCurrency(d.revenue)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardBody>
                </Card>
            )}
        </div>
    );
}
