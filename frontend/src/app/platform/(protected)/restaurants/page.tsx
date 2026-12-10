'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { platformApi } from '@/stores/platformAuthStore';
import { Search, ChevronLeft, ChevronRight, Store } from 'lucide-react';

interface RestaurantListItem {
    id: number;
    name: string;
    slug: string;
    email: string;
    phone?: string;
    address?: string;
    subscriptionPlan: string;
    subscriptionExpiresAt: string | null;
    isActive: boolean;
    createdAt: string;
    lastFeeAmount: number | null;
}

export default function PlatformRestaurantsPage() {
    const [restaurants, setRestaurants] = useState<RestaurantListItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState('');
    const [plan, setPlan] = useState('');
    const [status, setStatus] = useState(''); // active, suspended, expired
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalCount, setTotalCount] = useState(0);

    const fetchRestaurants = useCallback(async () => {
        setLoading(true);
        try {
            const res = await platformApi.get('/restaurants', {
                params: {
                    q: q || undefined,
                    plan: plan || undefined,
                    status: status || undefined,
                    page,
                    limit: 20
                }
            });
            setRestaurants(res.data.restaurants);
            setTotalPages(res.data.totalPages);
            setTotalCount(res.data.total);
        } catch (err) {
            console.error('Fetch restaurants failed', err);
        } finally {
            setLoading(false);
        }
    }, [q, plan, status, page]);

    useEffect(() => {
        fetchRestaurants();
    }, [fetchRestaurants]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
        fetchRestaurants();
    };

    const formatCurrency = (amt: number | null) => {
        if (amt === null || amt === undefined) return '—';
        return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amt);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-white">Kayıtlı İşletmeler</h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Platformdaki tüm restoranların listesi, abonelik planları ve durumları ({totalCount} işletme).
                    </p>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2 relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Restoran adı veya e-posta ile ara..."
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                    </div>

                    <div>
                        <select
                            value={plan}
                            onChange={(e) => { setPlan(e.target.value); setPage(1); }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                        >
                            <option value="">Tüm Planlar</option>
                            <option value="trial">Deneme (Trial)</option>
                            <option value="starter">Başlangıç (Starter)</option>
                            <option value="pro">Pro</option>
                        </select>
                    </div>

                    <div>
                        <select
                            value={status}
                            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                        >
                            <option value="">Tüm Durumlar</option>
                            <option value="active">Aktif</option>
                            <option value="suspended">Askıda / Pasif</option>
                            <option value="expired">Süresi Dolmuş</option>
                        </select>
                    </div>
                </form>
            </div>

            {/* Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-300">
                        <thead className="bg-slate-950/60 text-xs font-semibold text-slate-400 border-b border-slate-800 uppercase tracking-wider">
                            <tr>
                                <th className="px-6 py-4">İşletme Adı</th>
                                <th className="px-6 py-4">Şehir / Adres</th>
                                <th className="px-6 py-4">Plan</th>
                                <th className="px-6 py-4">Abonelik Bitişi</th>
                                <th className="px-6 py-4">Son Tahsilat</th>
                                <th className="px-6 py-4">Durum</th>
                                <th className="px-6 py-4 text-right">İşlem</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80">
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                                        <div className="inline-block w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                                    </td>
                                </tr>
                            ) : restaurants.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                                        Kriterlere uygun işletme bulunamadı.
                                    </td>
                                </tr>
                            ) : (
                                restaurants.map((r) => {
                                    const isExpired = r.subscriptionExpiresAt && new Date(r.subscriptionExpiresAt) < new Date();
                                    return (
                                        <tr key={r.id} className="hover:bg-slate-800/40 transition">
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs">
                                                        {r.name.slice(0, 2).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <p className="font-semibold text-white">{r.name}</p>
                                                        <p className="text-xs text-slate-500">{r.email}</p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 text-xs text-slate-400 max-w-[180px] truncate">
                                                {r.address || '—'}
                                            </td>

                                            <td className="px-6 py-4">
                                                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${
                                                    r.subscriptionPlan === 'pro'
                                                        ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                                        : r.subscriptionPlan === 'starter'
                                                        ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                                        : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                                }`}>
                                                    {r.subscriptionPlan}
                                                </span>
                                            </td>

                                            <td className="px-6 py-4 text-xs">
                                                {r.subscriptionExpiresAt ? (
                                                    <span className={isExpired ? 'text-red-400 font-medium' : 'text-slate-300'}>
                                                        {new Date(r.subscriptionExpiresAt).toLocaleDateString('tr-TR')}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-500">Limitsiz</span>
                                                )}
                                            </td>

                                            <td className="px-6 py-4 text-xs font-semibold text-emerald-400">
                                                {formatCurrency(r.lastFeeAmount)}
                                            </td>

                                            <td className="px-6 py-4">
                                                <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                                    !r.isActive
                                                        ? 'text-red-400'
                                                        : isExpired
                                                        ? 'text-amber-400'
                                                        : 'text-emerald-400'
                                                }`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${
                                                        !r.isActive ? 'bg-red-400' : isExpired ? 'bg-amber-400' : 'bg-emerald-400'
                                                    }`} />
                                                    {!r.isActive ? 'Askıda' : isExpired ? 'Süresi Doldu' : 'Aktif'}
                                                </span>
                                            </td>

                                            <td className="px-6 py-4 text-right">
                                                <Link
                                                    href={`/platform/restaurants/${r.id}`}
                                                    className="inline-flex items-center px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg text-xs font-medium border border-indigo-500/30 transition"
                                                >
                                                    İncele →
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="px-6 py-4 bg-slate-950/40 border-t border-slate-800 flex items-center justify-between">
                        <span className="text-xs text-slate-500">
                            Toplam {totalCount} işletme · Sayfa {page} / {totalPages}
                        </span>
                        <div className="flex gap-2">
                            <button
                                disabled={page <= 1}
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs disabled:opacity-40 transition"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <button
                                disabled={page >= totalPages}
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs disabled:opacity-40 transition"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
