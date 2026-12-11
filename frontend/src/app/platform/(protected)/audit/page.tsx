'use client';

import { useEffect, useState, useCallback } from 'react';
import { platformApi } from '@/stores/platformAuthStore';
import { Calendar, Search, RefreshCw } from 'lucide-react';

interface AuditLogItem {
    id: number;
    actorType: string;
    actorId: number;
    restaurantId: number | null;
    action: string;
    metadata: Record<string, unknown> | null;
    createdAt: string;
    restaurant?: {
        name: string;
        slug: string;
    };
}

export default function PlatformAuditPage() {
    const [logs, setLogs] = useState<AuditLogItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [restaurantId, setRestaurantId] = useState('');
    const [totalCount, setTotalCount] = useState(0);

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await platformApi.get('/audit', {
                params: {
                    restaurantId: restaurantId || undefined,
                    limit: 200
                }
            });
            setLogs(res.data.logs);
            setTotalCount(res.data.total);
        } catch (err) {
            console.error('Audit logs fetch failed', err);
        } finally {
            setLoading(false);
        }
    }, [restaurantId]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleFilter = (e: React.FormEvent) => {
        e.preventDefault();
        fetchLogs();
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-white">Denetim İzi (Audit Logs)</h1>
                    <p className="text-slate-400 text-sm mt-1">
                        Sistemde gerçekleştirilen kritik işlemler (Toplam {totalCount || logs.length} kayıt)
                    </p>
                </div>
                <button
                    onClick={fetchLogs}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition"
                >
                    <RefreshCw size={14} />
                    Yenile
                </button>
            </div>

            {/* Filter */}
            <form onSubmit={handleFilter} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm flex items-center gap-3 max-w-md">
                <Search className="text-slate-500" size={18} />
                <input
                    type="number"
                    value={restaurantId}
                    onChange={(e) => setRestaurantId(e.target.value)}
                    placeholder="İşletme ID ile filtrele (opsiyonel)..."
                    className="w-full bg-transparent text-white placeholder-slate-500 text-sm focus:outline-none"
                />
                {restaurantId && (
                    <button
                        type="button"
                        onClick={() => { setRestaurantId(''); }}
                        className="text-xs text-slate-400 hover:text-white"
                    >
                        Temizle
                    </button>
                )}
            </form>

            {/* Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-950/50 text-slate-400 text-xs font-semibold uppercase tracking-wider border-b border-slate-800">
                            <tr>
                                <th className="px-6 py-3.5">Zaman</th>
                                <th className="px-6 py-3.5">İşlem (Action)</th>
                                <th className="px-6 py-3.5">Aktör</th>
                                <th className="px-6 py-3.5">İşletme</th>
                                <th className="px-6 py-3.5">Detay / Meta</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                                        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                                        Yükleniyor...
                                    </td>
                                </tr>
                            ) : logs.length > 0 ? (
                                logs.map((log) => (
                                    <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                                        <td className="px-6 py-4 text-xs text-slate-400 whitespace-nowrap">
                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={13} />
                                                <span>{new Date(log.createdAt).toLocaleString('tr-TR')}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-800 text-indigo-300 border border-slate-700">
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-xs text-slate-300">
                                            <span className="font-semibold capitalize text-slate-200">{log.actorType}</span>
                                            <span className="text-slate-500 ml-1">#{log.actorId}</span>
                                        </td>
                                        <td className="px-6 py-4 text-sm">
                                            {log.restaurant ? (
                                                <div>
                                                    <span className="font-medium text-white block">{log.restaurant.name}</span>
                                                    <span className="text-xs text-slate-500 font-mono">#{log.restaurantId}</span>
                                                </div>
                                            ) : log.restaurantId ? (
                                                <span className="text-xs text-slate-400">#{log.restaurantId}</span>
                                            ) : (
                                                <span className="text-slate-600">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-xs font-mono text-slate-400 max-w-xs truncate">
                                            {log.metadata ? JSON.stringify(log.metadata) : '—'}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                                        Denetim kaydı bulunamadı
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
