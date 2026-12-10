'use client';

import { useState, useEffect, useCallback } from 'react';
import { platformApi } from '@/stores/platformAuthStore';
import {
    Plus,
    Eye,
    Pencil,
    Trash2,
    Check,
    X,
    ExternalLink,
    CheckCircle2,
    Users,
    Layers,
    ShieldAlert,
    Ban
} from 'lucide-react';

interface SubscriberRestaurant {
    id: number;
    name: string;
    email: string;
    subscriptionExpiresAt?: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
    if (err && typeof err === 'object' && 'response' in err) {
        const response = (err as { response?: { data?: { error?: string } } }).response;
        if (response?.data?.error) return response.data.error;
    }
    if (err instanceof Error) return err.message;
    return fallback;
}

interface SubscriptionPackage {
    id: number;
    name: string;
    slug: string;
    monthlyPrice: number;
    yearlyPrice: number;
    maxTables: number;
    maxMenuItems: number;
    maxStaff: number;
    analyticsScope: 'daily' | 'last_30_days' | 'all';
    sortOrder: number;
    isActive: boolean;
    activeSubscribersCount: number;
}

interface SubscriptionRecord {
    id: number;
    restaurant: {
        id: number;
        name: string;
        email: string;
        phone?: string;
    };
    package: {
        id: number;
        name: string;
        slug: string;
    };
    billingCycle: 'monthly' | 'yearly';
    status: 'pending' | 'active' | 'passive';
    amount: number;
    receiptUrl?: string;
    periodStart?: string;
    periodEnd?: string;
    reviewedAt?: string;
    rejectReason?: string;
    createdAt: string;
}

export default function PlatformSubscriptionsPage() {
    const [packages, setPackages] = useState<SubscriptionPackage[]>([]);
    const [loadingPackages, setLoadingPackages] = useState(true);

    const [activeTab, setActiveTab] = useState<'pending' | 'active' | 'passive'>('pending');
    const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
    const [subCounts, setSubCounts] = useState({ pending: 0, active: 0, passive: 0 });
    const [loadingSubs, setLoadingSubs] = useState(true);

    // Package filter for bottom list
    const [selectedPackageId, setSelectedPackageId] = useState<number | null>(null);

    // Modal state for Package Add/Edit
    const [packageModalOpen, setPackageModalOpen] = useState(false);
    const [editingPackage, setEditingPackage] = useState<SubscriptionPackage | null>(null);
    const [packageForm, setPackageForm] = useState({
        name: '',
        monthlyPrice: '',
        yearlyPrice: '',
        maxTables: '10',
        maxMenuItems: '50',
        maxStaff: '3',
        analyticsScope: 'daily' as 'daily' | 'last_30_days' | 'all',
        sortOrder: '1',
        isActive: true
    });
    const [formSaving, setFormSaving] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Drawer state for Package View
    const [drawerPackage, setDrawerPackage] = useState<SubscriptionPackage | null>(null);
    const [drawerSubscribers, setDrawerSubscribers] = useState<SubscriberRestaurant[]>([]);
    const [loadingDrawer, setLoadingDrawer] = useState(false);

    // Change Plan modal state
    const [changePlanModalOpen, setChangePlanModalOpen] = useState(false);
    const [allRestaurants, setAllRestaurants] = useState<Array<{ id: number; name: string; email: string; packageId: number | null }>>([]);
    const [selectedRestaurantId, setSelectedRestaurantId] = useState<number | string>('');
    const [targetPackageId, setTargetPackageId] = useState<number | string>('');
    const [savingPlan, setSavingPlan] = useState(false);

    // Reject Modal state
    const [rejectingSubId, setRejectingSubId] = useState<number | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectLoading, setRejectLoading] = useState(false);

    const showToast = (msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3500);
    };

    const fetchPackages = useCallback(async () => {
        try {
            setLoadingPackages(true);
            const res = await platformApi.get('/packages');
            setPackages(res.data.packages || []);
        } catch (err: unknown) {
            console.error('Packages fetch error', err);
        } finally {
            setLoadingPackages(false);
        }
    }, []);

    const fetchSubscriptions = useCallback(async () => {
        try {
            setLoadingSubs(true);
            const params = new URLSearchParams({ status: activeTab });
            if (selectedPackageId !== null) params.set('packageId', String(selectedPackageId));
            const res = await platformApi.get(`/subscriptions?${params.toString()}`);
            setSubscriptions(res.data.subscriptions || []);
            if (res.data.counts) {
                setSubCounts(res.data.counts);
            }
        } catch (err: unknown) {
            console.error('Subscriptions fetch error', err);
        } finally {
            setLoadingSubs(false);
        }
    }, [activeTab, selectedPackageId]);

    useEffect(() => { fetchPackages(); }, [fetchPackages]);
    useEffect(() => { fetchSubscriptions(); }, [fetchSubscriptions]);

    const handleOpenAdd = () => {
        setEditingPackage(null);
        setPackageForm({
            name: '', monthlyPrice: '', yearlyPrice: '',
            maxTables: '10', maxMenuItems: '50', maxStaff: '3',
            analyticsScope: 'daily', sortOrder: String(packages.length + 1), isActive: true
        });
        setPackageModalOpen(true);
    };

    const handleOpenEdit = (pkg: SubscriptionPackage) => {
        setEditingPackage(pkg);
        setPackageForm({
            name: pkg.name,
            monthlyPrice: String(pkg.monthlyPrice),
            yearlyPrice: String(pkg.yearlyPrice),
            maxTables: String(pkg.maxTables),
            maxMenuItems: String(pkg.maxMenuItems),
            maxStaff: String(pkg.maxStaff),
            analyticsScope: pkg.analyticsScope,
            sortOrder: String(pkg.sortOrder),
            isActive: pkg.isActive
        });
        setPackageModalOpen(true);
    };

    const handleDeletePackage = async (pkg: SubscriptionPackage) => {
        if (pkg.activeSubscribersCount > 0) { showToast('Bu pakette abone var.'); return; }
        if (!confirm(`"${pkg.name}" paketini silmek istediğinize emin misiniz?`)) return;
        try {
            await platformApi.delete(`/packages/${pkg.id}`);
            showToast('Paket başarıyla silindi');
            fetchPackages();
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'Silme işlemi başarısız'));
        }
    };

    const handleSavePackage = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormSaving(true);
        try {
            const payload = {
                name: packageForm.name,
                monthlyPrice: parseFloat(packageForm.monthlyPrice),
                yearlyPrice: parseFloat(packageForm.yearlyPrice),
                maxTables: parseInt(packageForm.maxTables),
                maxMenuItems: parseInt(packageForm.maxMenuItems),
                maxStaff: parseInt(packageForm.maxStaff),
                analyticsScope: packageForm.analyticsScope,
                sortOrder: parseInt(packageForm.sortOrder),
                isActive: packageForm.isActive
            };
            if (editingPackage) {
                await platformApi.patch(`/packages/${editingPackage.id}`, payload);
                showToast('Paket güncellendi');
            } else {
                await platformApi.post('/packages', payload);
                showToast('Yeni paket oluşturuldu');
            }
            setPackageModalOpen(false);
            fetchPackages();
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'Kayıt sırasında hata oluştu'));
        } finally {
            setFormSaving(false);
        }
    };

    const handleOpenDrawer = async (pkg: SubscriptionPackage) => {
        setDrawerPackage(pkg);
        setDrawerSubscribers([]);
        setLoadingDrawer(true);
        try {
            const res = await platformApi.get(`/restaurants?packageId=${pkg.id}&limit=50`);
            setDrawerSubscribers(res.data.restaurants || []);
        } catch (err) {
            console.error('Drawer fetch error', err);
        } finally {
            setLoadingDrawer(false);
        }
    };

    const handleApproveSub = async (sub: SubscriptionRecord) => {
        if (!confirm(`${sub.restaurant.name} işletmesinin ${sub.package.name} aboneliğini onaylıyor musunuz?`)) return;
        try {
            await platformApi.patch(`/subscriptions/${sub.id}`, { status: 'active' });
            showToast('Abonelik onaylandı ve aktif edildi');
            fetchSubscriptions();
            fetchPackages();
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'Onaylama başarısız'));
        }
    };

    const handleRejectSub = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!rejectingSubId) return;
        if (!rejectReason.trim()) { showToast('Reddetme nedeni zorunludur'); return; }
        setRejectLoading(true);
        try {
            await platformApi.patch(`/subscriptions/${rejectingSubId}`, { status: 'passive', rejectReason: rejectReason.trim() });
            showToast('Abonelik reddedildi');
            setRejectingSubId(null);
            setRejectReason('');
            fetchSubscriptions();
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'Reddetme başarısız'));
        } finally {
            setRejectLoading(false);
        }
    };

    const handleDeactivateSub = async (sub: SubscriptionRecord) => {
        if (!confirm(`${sub.restaurant.name} işletmesinin aktif aboneliğini pasifleştirmek istediğinize emin misiniz?`)) return;
        try {
            await platformApi.patch(`/subscriptions/${sub.id}`, { status: 'passive', rejectReason: 'Operatör tarafından pasifleştirildi' });
            showToast('Abonelik pasife alındı');
            fetchSubscriptions();
            fetchPackages();
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'İşlem başarısız'));
        }
    };

    const handleOpenChangePlan = async (preselectRestId?: number, preselectPkgId?: number) => {
        try {
            const res = await platformApi.get('/restaurants?limit=100');
            const list = res.data.restaurants || [];
            setAllRestaurants(list);
            if (preselectRestId) {
                setSelectedRestaurantId(preselectRestId);
            } else if (list.length > 0) {
                setSelectedRestaurantId(list[0].id);
            }
            if (preselectPkgId) {
                setTargetPackageId(preselectPkgId);
            } else if (packages.length > 0) {
                setTargetPackageId(packages[0].id);
            }
            setChangePlanModalOpen(true);
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'İşletmeler yüklenemedi'));
        }
    };

    const handleSaveChangePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRestaurantId || !targetPackageId) {
            showToast('Lütfen işletme ve yeni paket seçin');
            return;
        }
        setSavingPlan(true);
        try {
            await platformApi.patch(`/restaurants/${selectedRestaurantId}`, { packageId: Number(targetPackageId) });
            showToast('Abonelik planı başarıyla değiştirildi! (Bugünden itibaren 30 gün geçerlidir)');
            setChangePlanModalOpen(false);
            fetchPackages();
            fetchSubscriptions();
        } catch (err: unknown) {
            showToast(getErrorMessage(err, 'Plan değiştirme başarısız'));
        } finally {
            setSavingPlan(false);
        }
    };

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount);

    const getScopeLabel = (scope: string) => {
        if (scope === 'daily') return 'Yalnız bugün';
        if (scope === 'last_30_days') return 'Son 30 gün';
        return 'Tüm kayıtlar';
    };

    return (
        <div className="space-y-6">
            {/* Toast */}
            {toastMessage && (
                <div className="fixed top-6 right-6 z-50 bg-slate-800 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 border border-slate-700">
                    <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
                    <span className="text-sm font-medium">{toastMessage}</span>
                </div>
            )}

            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-white">Abonelikler</h1>
                    <p className="text-sm text-slate-400 mt-1">İşletmelere sunulacak abonelik paketlerini ve işletme planlarını yönetin.</p>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => handleOpenChangePlan()}
                        className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-4 py-2.5 rounded-xl font-medium text-sm transition"
                    >
                        <Pencil size={16} />
                        <span>Plan Değiştir (30 Gün)</span>
                    </button>
                    <button
                        onClick={handleOpenAdd}
                        className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl font-medium text-sm transition"
                    >
                        <Plus size={18} />
                        <span>Paket Ekle</span>
                    </button>
                </div>
            </div>

            {/* Package Cards */}
            <div>
                <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                    <Layers size={16} className="text-indigo-400" />
                    Paket Kartları ({packages.length})
                    <span className="text-xs text-slate-500 font-normal ml-1">— filtrelemek için bir karta tıklayın</span>
                </h2>
                {loadingPackages ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-44 bg-slate-900 rounded-2xl border border-slate-800 animate-pulse" />
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {packages.map((pkg) => (
                            <div
                                key={pkg.id}
                                onClick={() => {
                                    setSelectedPackageId(prev => prev === pkg.id ? null : pkg.id);
                                    setActiveTab('active');
                                }}
                                className={`rounded-2xl border cursor-pointer transition flex flex-col justify-between p-5 ${
                                    selectedPackageId === pkg.id
                                        ? 'bg-indigo-600/10 border-indigo-500 ring-1 ring-indigo-500/50'
                                        : pkg.isActive
                                            ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                                            : 'bg-slate-900 border-slate-800 opacity-60 hover:border-slate-600'
                                }`}
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-lg text-white">{pkg.name}</h3>
                                            {!pkg.isActive && (
                                                <span className="text-[10px] font-semibold bg-slate-800 text-slate-400 px-2 py-0.5 rounded">Pasif</span>
                                            )}
                                        </div>
                                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                            {pkg.activeSubscribersCount} abone
                                        </span>
                                    </div>
                                    <div className="mb-4">
                                        <span className="text-xl font-extrabold text-white">{formatCurrency(pkg.monthlyPrice)}</span>
                                        <span className="text-xs text-slate-400"> / ay</span>
                                        <span className="text-slate-700 mx-2">·</span>
                                        <span className="text-sm font-semibold text-slate-300">{formatCurrency(pkg.yearlyPrice)}</span>
                                        <span className="text-xs text-slate-400"> / yıl</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-400 bg-slate-800/60 p-3 rounded-xl border border-slate-700/50 mb-4">
                                        <div>Masa: <strong className="text-slate-200">{pkg.maxTables}</strong></div>
                                        <div>Ürün: <strong className="text-slate-200">{pkg.maxMenuItems}</strong></div>
                                        <div>Personel: <strong className="text-slate-200">{pkg.maxStaff}</strong></div>
                                        <div>Analitik: <strong className="text-slate-200">{getScopeLabel(pkg.analyticsScope)}</strong></div>
                                    </div>
                                </div>
                                <div className="flex items-center justify-end gap-1 pt-3 border-t border-slate-800">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleOpenDrawer(pkg); }}
                                        title="Görüntüle"
                                        className="p-2 text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 rounded-lg transition"
                                    >
                                        <Eye size={17} />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleOpenEdit(pkg); }}
                                        title="Düzenle"
                                        className="p-2 text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 rounded-lg transition"
                                    >
                                        <Pencil size={17} />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleDeletePackage(pkg); }}
                                        title={pkg.activeSubscribersCount > 0 ? 'Bu pakette abone var' : 'Sil'}
                                        disabled={pkg.activeSubscribersCount > 0}
                                        className={`p-2 rounded-lg transition ${
                                            pkg.activeSubscribersCount > 0
                                                ? 'text-slate-700 cursor-not-allowed'
                                                : 'text-slate-400 hover:text-red-400 hover:bg-red-500/10'
                                        }`}
                                    >
                                        <Trash2 size={17} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Subscriptions Table Block */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3">
                        <h2 className="text-base font-bold text-white">
                            {selectedPackageId
                                ? `${packages.find(p => p.id === selectedPackageId)?.name ?? ''} Abonelikleri`
                                : 'Tüm Abonelikler'}
                        </h2>
                        {selectedPackageId && (
                            <button
                                onClick={() => setSelectedPackageId(null)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 px-3 py-1.5 rounded-lg transition"
                            >
                                <Users size={12} />
                                Tümünü Gör
                            </button>
                        )}
                    </div>
                    <div className="inline-flex rounded-xl bg-slate-800 p-1 border border-slate-700">
                        {(['pending', 'active', 'passive'] as const).map((tab) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${
                                    activeTab === tab ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                {tab === 'pending' && `Bekleyen (${subCounts.pending})`}
                                {tab === 'active' && `Aktif (${subCounts.active})`}
                                {tab === 'passive' && `Pasif (${subCounts.passive})`}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-800/60 text-slate-400 uppercase text-[11px] tracking-wider border-b border-slate-700">
                            <tr>
                                <th className="py-3 px-4 font-semibold">İşletme</th>
                                <th className="py-3 px-4 font-semibold">Paket</th>
                                <th className="py-3 px-4 font-semibold">Dönem</th>
                                <th className="py-3 px-4 font-semibold">Tutar</th>
                                <th className="py-3 px-4 font-semibold">Dekont</th>
                                <th className="py-3 px-4 font-semibold">Tarih</th>
                                <th className="py-3 px-4 font-semibold text-right">İşlem</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                            {loadingSubs ? (
                                <tr><td colSpan={7} className="py-12 text-center text-slate-500">Yükleniyor...</td></tr>
                            ) : subscriptions.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-12 text-center text-slate-500">
                                        {activeTab === 'pending' && 'Bekleyen dekont yok.'}
                                        {activeTab === 'active' && 'Aktif abonelik bulunamadı.'}
                                        {activeTab === 'passive' && 'Pasif abonelik yok.'}
                                    </td>
                                </tr>
                            ) : (
                                subscriptions.map((sub) => (
                                    <tr key={sub.id} className="hover:bg-slate-800/40 transition">
                                        <td className="py-3 px-4 font-semibold text-white">
                                            <div>{sub.restaurant.name}</div>
                                            <div className="text-xs text-slate-500 font-normal">{sub.restaurant.email}</div>
                                        </td>
                                        <td className="py-3 px-4">
                                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                                {sub.package.name}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-slate-400">
                                            {sub.billingCycle === 'yearly' ? 'Yıllık' : 'Aylık'}
                                        </td>
                                        <td className="py-3 px-4 font-bold text-white">{formatCurrency(sub.amount)}</td>
                                        <td className="py-3 px-4">
                                            {sub.receiptUrl ? (
                                                <a href={sub.receiptUrl} target="_blank" rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium underline"
                                                >
                                                    Dekontu Gör <ExternalLink size={11} />
                                                </a>
                                            ) : (
                                                <span className="text-xs text-slate-600">Yok</span>
                                            )}
                                        </td>
                                        <td className="py-3 px-4 text-xs text-slate-500">
                                            {new Date(sub.createdAt).toLocaleDateString('tr-TR')}
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            {sub.status === 'pending' && (
                                                <div className="flex items-center justify-end gap-2">
                                                    <button onClick={() => handleApproveSub(sub)}
                                                        className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition"
                                                    >
                                                        <Check size={13} /> Onayla
                                                    </button>
                                                    <button onClick={() => { setRejectingSubId(sub.id); setRejectReason(''); }}
                                                        className="inline-flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition"
                                                    >
                                                        <X size={13} /> Reddet
                                                    </button>
                                                </div>
                                            )}
                                            {sub.status === 'active' && (
                                                <div className="flex items-center justify-end gap-2">
                                                    <button onClick={() => handleOpenChangePlan(sub.restaurant.id, sub.package.id)}
                                                        className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-indigo-500/20 transition"
                                                    >
                                                        <Pencil size={12} /> Plan Değiştir
                                                    </button>
                                                    <button onClick={() => handleDeactivateSub(sub)}
                                                        className="inline-flex items-center gap-1 text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-red-500/20 transition"
                                                    >
                                                        <Ban size={12} /> Pasifleştir
                                                    </button>
                                                </div>
                                            )}
                                            {sub.status === 'passive' && (
                                                <span className="text-xs text-slate-600">{sub.rejectReason || 'Pasif'}</span>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Package Form Modal */}
            {packageModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
                        <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-800">
                            <h3 className="font-bold text-lg text-white">
                                {editingPackage ? `Paketi Düzenle: ${editingPackage.name}` : 'Yeni Paket Ekle'}
                            </h3>
                            <button onClick={() => setPackageModalOpen(false)} className="text-slate-400 hover:text-white p-1">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleSavePackage} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-1">Paket Adı</label>
                                <input type="text" required value={packageForm.name}
                                    onChange={(e) => setPackageForm({ ...packageForm, name: e.target.value })}
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    placeholder="Örn: Pro Plus"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1">Aylık Fiyat (₺)</label>
                                    <input type="number" step="0.01" required min="0" value={packageForm.monthlyPrice}
                                        onChange={(e) => setPackageForm({ ...packageForm, monthlyPrice: e.target.value })}
                                        className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="499.99"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1">Yıllık Fiyat (₺)</label>
                                    <input type="number" step="0.01" required min="0" value={packageForm.yearlyPrice}
                                        onChange={(e) => setPackageForm({ ...packageForm, yearlyPrice: e.target.value })}
                                        className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="4499.99"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1">Masa Limiti</label>
                                    <input type="number" required min="1" value={packageForm.maxTables}
                                        onChange={(e) => setPackageForm({ ...packageForm, maxTables: e.target.value })}
                                        className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1">Ürün Limiti</label>
                                    <input type="number" required min="1" value={packageForm.maxMenuItems}
                                        onChange={(e) => setPackageForm({ ...packageForm, maxMenuItems: e.target.value })}
                                        className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1">Personel Limiti</label>
                                    <input type="number" required min="1" value={packageForm.maxStaff}
                                        onChange={(e) => setPackageForm({ ...packageForm, maxStaff: e.target.value })}
                                        className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-1">İstatistik Kapsamı</label>
                                <select value={packageForm.analyticsScope}
                                    onChange={(e) => setPackageForm({ ...packageForm, analyticsScope: e.target.value as 'daily' | 'last_30_days' | 'all' })}
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="daily">Yalnız bugün (daily)</option>
                                    <option value="last_30_days">Son 30 gün (last_30_days)</option>
                                    <option value="all">Tüm kayıtlar (all)</option>
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-2">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 mb-1">Sıralama</label>
                                    <input type="number" required value={packageForm.sortOrder}
                                        onChange={(e) => setPackageForm({ ...packageForm, sortOrder: e.target.value })}
                                        className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div className="flex items-center gap-2 pt-6">
                                    <input type="checkbox" id="pkgActive" checked={packageForm.isActive}
                                        onChange={(e) => setPackageForm({ ...packageForm, isActive: e.target.checked })}
                                        className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 bg-slate-800 border-slate-600"
                                    />
                                    <label htmlFor="pkgActive" className="text-sm font-medium text-slate-300">Aktif Paket</label>
                                </div>
                            </div>
                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                                <button type="button" onClick={() => setPackageModalOpen(false)}
                                    className="px-4 py-2 text-sm font-medium text-slate-400 hover:bg-slate-800 rounded-xl transition"
                                >
                                    Vazgeç
                                </button>
                                <button type="submit" disabled={formSaving}
                                    className="px-5 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition disabled:opacity-50"
                                >
                                    {formSaving ? 'Kaydediliyor...' : 'Kaydet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Reject Modal */}
            {rejectingSubId && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-base text-white flex items-center gap-2">
                                <ShieldAlert size={18} className="text-red-400" />
                                Dekontu Reddet
                            </h3>
                            <button onClick={() => setRejectingSubId(null)} className="text-slate-400 hover:text-white">
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleRejectSub} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-1">Reddetme Nedeni (Zorunlu)</label>
                                <textarea required rows={3} value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    placeholder="Örn: Dekont üzerindeki tutar veya hesap bilgisi uyuşmuyor."
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-red-500"
                                />
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-2">
                                <button type="button" onClick={() => setRejectingSubId(null)}
                                    className="px-3 py-1.5 text-xs font-medium text-slate-400 hover:bg-slate-800 rounded-lg"
                                >
                                    Vazgeç
                                </button>
                                <button type="submit" disabled={rejectLoading}
                                    className="px-4 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50"
                                >
                                    {rejectLoading ? 'İşleniyor...' : 'Reddi Onayla'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* View Drawer */}
            {drawerPackage && (
                <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end">
                    <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 shadow-2xl h-full p-6 overflow-y-auto flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6">
                                <div>
                                    <h3 className="text-lg font-bold text-white">{drawerPackage.name} Detayı</h3>
                                    <p className="text-xs text-slate-400">Paket özellikleri ve kayıtlı aboneler</p>
                                </div>
                                <button onClick={() => setDrawerPackage(null)}
                                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                            <div className="space-y-2 mb-6 bg-slate-800/60 p-4 rounded-xl border border-slate-700 text-xs">
                                {[
                                    ['Aylık Fiyat', formatCurrency(drawerPackage.monthlyPrice)],
                                    ['Yıllık Fiyat', formatCurrency(drawerPackage.yearlyPrice)],
                                    ['Masa Limiti', String(drawerPackage.maxTables)],
                                    ['Ürün Limiti', String(drawerPackage.maxMenuItems)],
                                    ['Personel Limiti', String(drawerPackage.maxStaff)],
                                    ['İstatistik Kapsamı', getScopeLabel(drawerPackage.analyticsScope)],
                                ].map(([label, value]) => (
                                    <div key={label} className="flex justify-between">
                                        <span className="text-slate-400">{label}:</span>
                                        <span className="font-bold text-white">{value}</span>
                                    </div>
                                ))}
                            </div>
                            <h4 className="text-sm font-semibold text-white mb-3 flex items-center gap-1.5">
                                <Users size={15} className="text-indigo-400" />
                                Aktif Aboneler ({drawerSubscribers.length})
                            </h4>
                            {loadingDrawer ? (
                                <div className="py-8 text-center text-xs text-slate-500">Yükleniyor...</div>
                            ) : drawerSubscribers.length === 0 ? (
                                <div className="py-8 text-center text-xs text-slate-500 bg-slate-800/40 rounded-xl border border-slate-700">
                                    Bu pakette kayıtlı işletme yok.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-800 border border-slate-700 rounded-xl overflow-hidden">
                                    {drawerSubscribers.map((r: SubscriberRestaurant) => (
                                        <div key={r.id} className="p-3 text-xs flex justify-between items-center hover:bg-slate-800/50">
                                            <div>
                                                <p className="font-semibold text-white">{r.name}</p>
                                                <p className="text-slate-500">{r.email}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[10px] text-slate-500">Bitiş:</p>
                                                <p className="font-medium text-slate-300">
                                                    {r.subscriptionExpiresAt ? new Date(r.subscriptionExpiresAt).toLocaleDateString('tr-TR') : '14 Gün Deneme'}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="pt-4 border-t border-slate-800">
                            <button onClick={() => setDrawerPackage(null)}
                                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium rounded-xl transition"
                            >
                                Kapat
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Change Plan Modal */}
            {changePlanModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
                        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                            <h3 className="font-bold text-base text-white flex items-center gap-2">
                                <Pencil size={18} className="text-indigo-400" />
                                İşletme Abonelik Planını Değiştir
                            </h3>
                            <button onClick={() => setChangePlanModalOpen(false)} className="text-slate-400 hover:text-white p-1">
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleSaveChangePlan} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-1">İşletme Seçin</label>
                                <select
                                    required
                                    value={selectedRestaurantId}
                                    onChange={(e) => setSelectedRestaurantId(e.target.value)}
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    {allRestaurants.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.name} ({r.email})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-1">Yeni Abonelik Paketi</label>
                                <select
                                    required
                                    value={targetPackageId}
                                    onChange={(e) => setTargetPackageId(e.target.value)}
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    {packages.map((pkg) => (
                                        <option key={pkg.id} value={pkg.id}>
                                            {pkg.name} — {formatCurrency(pkg.monthlyPrice)} / ay ({pkg.maxTables} Masa, {pkg.maxMenuItems} Ürün)
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-3 text-xs text-indigo-300">
                                💡 Seçilen paket bugünden itibaren <strong>30 gün boyunca geçerli</strong> olacak ve işletmenin paket limitleri hemen güncellenecektir.
                            </div>
                            <div className="flex items-center justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setChangePlanModalOpen(false)}
                                    className="px-4 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 rounded-xl transition"
                                >
                                    Vazgeç
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingPlan}
                                    className="px-5 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition disabled:opacity-50"
                                >
                                    {savingPlan ? 'Kaydediliyor...' : 'Planı Güncelle (30 Gün)'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
