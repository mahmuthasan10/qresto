'use client';

import { useEffect, useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { platformApi } from '@/stores/platformAuthStore';
import { Search, MapPin, ArrowUpRight } from 'lucide-react';
import type { MapRestaurant } from '@/components/platform/PlatformMapView';

// Dynamic import with SSR false for Leaflet
const PlatformMapView = dynamic(
    () => import('@/components/platform/PlatformMapView'),
    {
        ssr: false,
        loading: () => (
            <div className="w-full h-[520px] rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                <div className="flex flex-col items-center gap-2 text-slate-500">
                    <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs">Harita yükleniyor...</span>
                </div>
            </div>
        )
    }
);

export default function PlatformMapPage() {
    const [restaurants, setRestaurants] = useState<MapRestaurant[]>([]);
    const [loading, setLoading] = useState(true);

    // Filters
    const [q, setQ] = useState('');
    const [plan, setPlan] = useState('');
    const [status, setStatus] = useState('');

    const [packages, setPackages] = useState<Array<{ id: number; name: string; slug: string }>>([]);

    useEffect(() => {
        const fetchMapData = async () => {
            try {
                const [mapRes, pkgRes] = await Promise.all([
                    platformApi.get('/map'),
                    platformApi.get('/packages')
                ]);
                setRestaurants(mapRes.data.restaurants || []);
                setPackages(pkgRes.data.packages || []);
            } catch (err) {
                console.error('Fetch map data failed', err);
            } finally {
                setLoading(false);
            }
        };
        fetchMapData();
    }, []);

    // Filtered restaurants
    const filteredRestaurants = useMemo(() => {
        return restaurants.filter((r) => {
            if (q) {
                const query = q.toLowerCase();
                const matchName = r.name?.toLowerCase().includes(query);
                const matchAddr = r.address?.toLowerCase().includes(query);
                if (!matchName && !matchAddr) return false;
            }
            if (plan) {
                const rPlan = (r.subscriptionPlan || '').toLowerCase();
                const targetPlan = plan.toLowerCase();
                if (!rPlan.includes(targetPlan) && targetPlan !== rPlan) return false;
            }
            if (status === 'active' && !r.isActive) return false;
            if (status === 'suspended' && r.isActive) return false;
            return true;
        });
    }, [restaurants, q, plan, status]);

    // Split with coords and without coords
    const mapped = useMemo(() => {
        return filteredRestaurants.filter(
            r => r.latitude !== null && r.longitude !== null && (r.latitude !== 0 || r.longitude !== 0)
        );
    }, [filteredRestaurants]);

    const unmapped = useMemo(() => {
        return filteredRestaurants.filter(
            r => r.latitude === null || r.longitude === null || (r.latitude === 0 && r.longitude === 0)
        );
    }, [filteredRestaurants]);

    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">İşletmeler Haritası</h1>
                <p className="text-sm text-slate-400 mt-1">
                    Konumu kayıtlı işletmelerin coğrafi dağılımı ({mapped.length} haritada, {unmapped.length} konumu eksik).
                </p>
            </div>

            {/* Filters */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2 relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="İşletme adı veya adres ile filtrele..."
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                    </div>

                    <div>
                        <select
                            value={plan}
                            onChange={(e) => setPlan(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                        >
                            <option value="">Tüm Planlar</option>
                            {packages.map(p => (
                                <option key={p.id} value={p.name}>{p.name}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                        >
                            <option value="">Tüm Durumlar</option>
                            <option value="active">Aktif</option>
                            <option value="suspended">Askıda / Pasif</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Map Component */}
            {loading ? (
                <div className="w-full h-[520px] rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                    <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                </div>
            ) : (
                <PlatformMapView restaurants={mapped} />
            )}

            {/* Unmapped Restaurants Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-2">
                    <MapPin className="text-amber-400" size={18} />
                    <h2 className="text-base font-semibold text-white">
                        Konumu Olmayan İşletmeler ({unmapped.length})
                    </h2>
                </div>
                <p className="text-xs text-slate-400 mb-4">
                    Bu işletmeler kayıt sırasında veya sonrasında henüz enlem/boylam belirlemedikleri için haritada görüntülenemez.
                </p>

                {unmapped.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">Tüm filtrelenmiş işletmelerin konumu mevcut.</p>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {unmapped.map((r) => (
                            <Link
                                key={r.id}
                                href={`/platform/restaurants/${r.id}`}
                                className="p-3.5 bg-slate-950/60 border border-slate-800 hover:border-indigo-500/50 rounded-xl flex items-center justify-between group transition"
                            >
                                <div className="overflow-hidden">
                                    <p className="text-sm font-semibold text-white group-hover:text-indigo-300 transition truncate">
                                        {r.name}
                                    </p>
                                    <p className="text-xs text-slate-500 truncate mt-0.5">
                                        Plan: {r.subscriptionPlan.toUpperCase()} · {r.isActive ? 'Aktif' : 'Askıda'}
                                    </p>
                                </div>
                                <ArrowUpRight size={16} className="text-slate-500 group-hover:text-white transition shrink-0 ml-2" />
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
