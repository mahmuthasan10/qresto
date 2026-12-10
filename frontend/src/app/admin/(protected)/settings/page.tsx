'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/stores/authStore';
import { Button, Input, Card, CardBody, CardHeader, Textarea } from '@/components/ui';
import {
    Building,
    MapPin,
    Clock,
    Shield,
    Save,
    Eye,
    EyeOff,
    Palette,
    Users,
    Plus,
    X,
    UserCheck,
    UserX,
    CreditCard,
    AlertCircle,
    CheckCircle2
} from 'lucide-react';
import ImageUpload from '@/components/ImageUpload';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/handleApiError';
import toast from 'react-hot-toast';

type SettingsTab = 'general' | 'location' | 'session' | 'theme' | 'staff' | 'subscription' | 'security';

interface AdminSubPackage {
    id: number;
    name: string;
    monthlyPrice: number;
    yearlyPrice: number;
    maxTables: number;
    maxMenuItems: number;
    maxStaff: number;
    analyticsScope: string;
}

interface AdminSubItem {
    id: number;
    amount: number;
    billingCycle: 'monthly' | 'yearly';
    status: string;
    createdAt: string;
    package?: {
        id: number;
        name: string;
        maxTables?: number;
        maxMenuItems?: number;
        maxStaff?: number;
    };
}

interface GeneralFormData {
    name: string;
    phone: string;
    address: string;
}

interface LocationFormData {
    latitude: number;
    longitude: number;
    locationRadius: number;
}

interface SessionFormData {
    sessionTimeout: number;
}

interface ThemeFormData {
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
}

interface PasswordFormData {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

interface TimeSlot {
    open: string;
    close: string;
}

type OpeningHoursState = Record<string, TimeSlot[]>;

interface StaffMember {
    id: number;
    name: string;
    email: string;
    role: 'manager' | 'waiter' | 'kitchen';
    isActive: boolean;
    createdAt: string;
}

const DAYS: Array<{ key: string; label: string }> = [
    { key: 'mon', label: 'Pazartesi' },
    { key: 'tue', label: 'Salı' },
    { key: 'wed', label: 'Çarşamba' },
    { key: 'thu', label: 'Perşembe' },
    { key: 'fri', label: 'Cuma' },
    { key: 'sat', label: 'Cumartesi' },
    { key: 'sun', label: 'Pazar' },
];

const DEFAULT_OPENING_HOURS: OpeningHoursState = {
    mon: [{ open: '09:00', close: '23:00' }],
    tue: [{ open: '09:00', close: '23:00' }],
    wed: [{ open: '09:00', close: '23:00' }],
    thu: [{ open: '09:00', close: '23:00' }],
    fri: [{ open: '09:00', close: '23:00' }],
    sat: [{ open: '09:00', close: '23:00' }],
    sun: [{ open: '09:00', close: '23:00' }],
};

export default function SettingsPage() {
    const searchParams = useSearchParams();
    const { restaurant, updateRestaurant, role = 'owner' } = useAuthStore();

    const initialTab = useMemo<SettingsTab>(() => {
        const tab = searchParams.get('tab');
        if (tab && ['general', 'location', 'session', 'theme', 'staff', 'subscription', 'security'].includes(tab)) {
            return tab as SettingsTab;
        }
        return 'general';
    }, [searchParams]);

    const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
    const [isLoading, setIsLoading] = useState(false);
    const [showPasswords, setShowPasswords] = useState({
        current: false,
        new: false,
        confirm: false,
    });

    // Form states
    const [generalForm, setGeneralForm] = useState<GeneralFormData>({
        name: '',
        phone: '',
        address: '',
    });

    const [openingHours, setOpeningHours] = useState<OpeningHoursState>(DEFAULT_OPENING_HOURS);

    const [locationForm, setLocationForm] = useState<LocationFormData>({
        latitude: 0,
        longitude: 0,
        locationRadius: 50,
    });

    const [sessionForm, setSessionForm] = useState<SessionFormData>({
        sessionTimeout: 30,
    });

    // Section 6.9 Theme colors
    const [themeForm, setThemeForm] = useState<ThemeFormData>({
        primaryColor: '#f97316',
        secondaryColor: '#1f2937',
        accentColor: '#ef4444',
    });

    const [passwordForm, setPasswordForm] = useState<PasswordFormData>({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });

    // Staff section state
    const [staffList, setStaffList] = useState<StaffMember[]>([]);
    const [staffLoading, setStaffLoading] = useState(false);
    const [isAddStaffModalOpen, setIsAddStaffModalOpen] = useState(false);
    const [staffFormData, setStaffFormData] = useState({
        name: '',
        email: '',
        password: '',
        role: 'waiter' as 'manager' | 'waiter' | 'kitchen',
    });
    const [savingStaff, setSavingStaff] = useState(false);

    // Subscription section state
    const [subPackages, setSubPackages] = useState<AdminSubPackage[]>([]);
    const [subData, setSubData] = useState<{ current: AdminSubItem | null; history: AdminSubItem[] }>({ current: null, history: [] });
    const [subPackageId, setSubPackageId] = useState<number | null>(null);
    const [subBillingCycle, setSubBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
    const [subReceiptUrl, setSubReceiptUrl] = useState<string>('');
    const [submittingReceipt, setSubmittingReceipt] = useState(false);

    const fetchSubscriptionData = useCallback(async () => {
        try {
            const [pricingRes, subRes] = await Promise.all([
                api.get('/public/pricing'),
                api.get('/restaurant/subscription')
            ]);
            setSubPackages(pricingRes.data.packages || []);
            setSubData(subRes.data || { current: null, history: [] });
            if (pricingRes.data.packages?.length > 0 && !subPackageId) {
                setSubPackageId(pricingRes.data.packages[0].id);
            }
        } catch (err) {
            console.error('Fetch subscription data failed', err);
        }
    }, [subPackageId]);

    useEffect(() => {
        if (activeTab === 'subscription' && role === 'owner') {
            fetchSubscriptionData();
        }
    }, [activeTab, role, fetchSubscriptionData]);

    const handleSubmitSubscription = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!subPackageId) {
            toast.error('Lütfen bir paket seçin');
            return;
        }
        if (!subReceiptUrl) {
            toast.error('Lütfen ödeme dekont görselini yükleyin');
            return;
        }

        setSubmittingReceipt(true);
        try {
            await api.post('/restaurant/subscription', {
                packageId: subPackageId,
                billingCycle: subBillingCycle,
                receiptUrl: subReceiptUrl
            });
            toast.success('Dekont başarıyla yüklendi, operatör onayına gönderildi');
            setSubReceiptUrl('');
            fetchSubscriptionData();
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Dekont yüklenemedi'));
        } finally {
            setSubmittingReceipt(false);
        }
    };

    useEffect(() => {
        if (restaurant) {
            setGeneralForm({
                name: restaurant.name || '',
                phone: restaurant.phone || '',
                address: restaurant.address || '',
            });
            if (restaurant.openingHours && typeof restaurant.openingHours === 'object') {
                setOpeningHours(restaurant.openingHours as OpeningHoursState);
            }
            setLocationForm({
                latitude: restaurant.latitude || 0,
                longitude: restaurant.longitude || 0,
                locationRadius: restaurant.locationRadius || 50,
            });
            setSessionForm({
                sessionTimeout: restaurant.sessionTimeout || 30,
            });
            if (restaurant.themeSettings) {
                setThemeForm({
                    primaryColor: restaurant.themeSettings.primaryColor || '#f97316',
                    secondaryColor: restaurant.themeSettings.secondaryColor || '#1f2937',
                    accentColor: restaurant.themeSettings.accentColor || '#ef4444',
                });
            }
        }
    }, [restaurant]);

    const fetchStaff = useCallback(async () => {
        setStaffLoading(true);
        try {
            const res = await api.get('/staff');
            setStaffList(res.data.staff || []);
        } catch (err) {
            console.error('Fetch staff failed', err);
        } finally {
            setStaffLoading(false);
        }
    }, []);

    useEffect(() => {
        if (activeTab === 'staff' && role === 'owner') {
            fetchStaff();
        }
    }, [activeTab, role, fetchStaff]);

    const tabs = [
        { id: 'general', label: 'Genel', icon: Building },
        { id: 'location', label: 'Konum', icon: MapPin },
        { id: 'session', label: 'Oturum', icon: Clock },
        { id: 'theme', label: 'Görünüm', icon: Palette },
        { id: 'staff', label: 'Personel', icon: Users },
        { id: 'subscription', label: 'Abonelik', icon: CreditCard },
        { id: 'security', label: 'Güvenlik', icon: Shield },
    ];

    const handleSaveGeneral = async () => {
        if (!generalForm.name.trim()) {
            toast.error('Restoran adı zorunludur');
            return;
        }

        // Validate opening hours
        for (const day of DAYS) {
            const slots = openingHours[day.key] || [];
            for (const slot of slots) {
                if (slot.open >= slot.close) {
                    toast.error(`${day.label} için açılış saati kapanış saatinden önce olmalıdır (${slot.open} - ${slot.close})`);
                    return;
                }
            }
        }

        setIsLoading(true);
        try {
            const response = await api.put('/restaurant/profile', {
                ...generalForm,
                openingHours,
            });
            updateRestaurant(response.data.restaurant);
            toast.success('Bilgiler ve çalışma saatleri güncellendi');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Güncelleme başarısız'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveLocation = async () => {
        if (!locationForm.latitude || !locationForm.longitude) {
            toast.error('Konum bilgileri zorunludur');
            return;
        }

        setIsLoading(true);
        try {
            const response = await api.patch('/restaurant/location', locationForm);
            updateRestaurant(response.data.restaurant);
            toast.success('Konum ayarları güncellendi');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Güncelleme başarısız'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveSession = async () => {
        if (sessionForm.sessionTimeout < 5 || sessionForm.sessionTimeout > 120) {
            toast.error('Oturum süresi 5-120 dakika arasında olmalıdır');
            return;
        }

        setIsLoading(true);
        try {
            const response = await api.patch('/restaurant/settings', {
                sessionTimeout: sessionForm.sessionTimeout,
            });
            updateRestaurant(response.data.restaurant);
            toast.success('Oturum ayarları güncellendi');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Güncelleme başarısız'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveTheme = async () => {
        const hexRegex = /^#([0-9A-Fa-f]{6})$/;
        if (!hexRegex.test(themeForm.primaryColor)) {
            toast.error('Ana renk geçerli bir hex formatında olmalıdır (#RRGGBB)');
            return;
        }
        if (!hexRegex.test(themeForm.secondaryColor)) {
            toast.error('İkinci renk geçerli bir hex formatında olmalıdır (#RRGGBB)');
            return;
        }
        if (!hexRegex.test(themeForm.accentColor)) {
            toast.error('Vurgu rengi geçerli bir hex formatında olmalıdır (#RRGGBB)');
            return;
        }

        setIsLoading(true);
        try {
            const response = await api.put('/restaurant/profile', {
                themeSettings: {
                    primaryColor: themeForm.primaryColor,
                    secondaryColor: themeForm.secondaryColor,
                    accentColor: themeForm.accentColor,
                }
            });
            updateRestaurant(response.data.restaurant);
            toast.success('Görünüm renkleri güncellendi');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Güncelleme başarısız'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleChangePassword = async () => {
        if (!passwordForm.currentPassword || !passwordForm.newPassword) {
            toast.error('Tüm alanları doldurunuz');
            return;
        }

        if (passwordForm.newPassword.length < 8 || !/^(?=.*[a-zA-Z])(?=.*\d)/.test(passwordForm.newPassword)) {
            toast.error('Yeni şifre en az 8 karakter, bir harf ve bir rakam içermelidir');
            return;
        }

        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            toast.error('Yeni şifreler eşleşmiyor');
            return;
        }

        setIsLoading(true);
        try {
            await api.post('/auth/change-password', {
                currentPassword: passwordForm.currentPassword,
                newPassword: passwordForm.newPassword,
            });
            setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            toast.success('Şifreniz başarıyla değiştirildi');
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Şifre değiştirilemedi'));
        } finally {
            setIsLoading(false);
        }
    };

    // Staff actions
    const handleAddStaff = async (e: React.FormEvent) => {
        e.preventDefault();
        if (staffFormData.password.length < 8 || !/^(?=.*[a-zA-Z])(?=.*\d)/.test(staffFormData.password)) {
            toast.error('Personel şifresi en az 8 karakter, bir harf ve bir rakam içermelidir');
            return;
        }

        setSavingStaff(true);
        try {
            await api.post('/staff', staffFormData);
            toast.success('Personel başarıyla eklendi');
            setIsAddStaffModalOpen(false);
            setStaffFormData({ name: '', email: '', password: '', role: 'waiter' });
            fetchStaff();
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Personel eklenemedi'));
        } finally {
            setSavingStaff(false);
        }
    };

    const handleToggleStaffStatus = async (staffId: number, currentStatus: boolean) => {
        try {
            await api.patch(`/staff/${staffId}`, { isActive: !currentStatus });
            toast.success(`Personel ${!currentStatus ? 'aktif edildi' : 'pasifleştirildi'}`);
            fetchStaff();
        } catch (error: unknown) {
            toast.error(getApiErrorMessage(error, 'Durum güncellenemedi'));
        }
    };

    const renderGeneral = () => (
        <Card>
            <CardHeader>
                <h3 className="font-medium text-gray-900">Restoran Bilgileri</h3>
                <p className="text-sm text-gray-500 mt-1">İşletmenizin temel iletişim bilgilerini güncelleyin.</p>
            </CardHeader>
            <CardBody className="space-y-4">
                <Input
                    label="Restoran Adı"
                    value={generalForm.name}
                    onChange={(e) => setGeneralForm({ ...generalForm, name: e.target.value })}
                />
                <Input
                    label="Telefon"
                    value={generalForm.phone}
                    onChange={(e) => setGeneralForm({ ...generalForm, phone: e.target.value })}
                />
                <Textarea
                    label="Adres"
                    value={generalForm.address}
                    onChange={(e) => setGeneralForm({ ...generalForm, address: e.target.value })}
                    rows={3}
                />

                {/* Opening Hours */}
                <div className="pt-4 border-t">
                    <h4 className="font-medium text-gray-900 mb-1 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-orange-600" />
                        Çalışma Saatleri
                    </h4>
                    <p className="text-xs text-gray-500 mb-4">
                        Haftalık açılış ve kapanış saatleri (günde en fazla 2 aralık). Boş bırakılan günler &quot;Kapalı&quot; sayılır.
                    </p>

                    <div className="space-y-3">
                        {DAYS.map((day) => {
                            const slots = openingHours[day.key] || [];
                            const isOpen = slots.length > 0;

                            return (
                                <div key={day.key} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 w-32">
                                        <input
                                            type="checkbox"
                                            checked={isOpen}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    setOpeningHours({
                                                        ...openingHours,
                                                        [day.key]: [{ open: '09:00', close: '23:00' }]
                                                    });
                                                } else {
                                                    setOpeningHours({
                                                        ...openingHours,
                                                        [day.key]: []
                                                    });
                                                }
                                            }}
                                            className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                                        />
                                        <span className="text-sm font-semibold text-gray-800">{day.label}</span>
                                    </div>

                                    {isOpen ? (
                                        <div className="flex-1 flex flex-wrap items-center gap-2">
                                            {slots.map((slot, idx) => (
                                                <div key={idx} className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-gray-200">
                                                    <input
                                                        type="time"
                                                        value={slot.open}
                                                        onChange={(e) => {
                                                            const newSlots = [...slots];
                                                            newSlots[idx] = { ...newSlots[idx], open: e.target.value };
                                                            setOpeningHours({ ...openingHours, [day.key]: newSlots });
                                                        }}
                                                        className="text-xs border-none p-0 focus:ring-0 text-gray-800 font-medium"
                                                    />
                                                    <span className="text-xs text-gray-400">-</span>
                                                    <input
                                                        type="time"
                                                        value={slot.close}
                                                        onChange={(e) => {
                                                            const newSlots = [...slots];
                                                            newSlots[idx] = { ...newSlots[idx], close: e.target.value };
                                                            setOpeningHours({ ...openingHours, [day.key]: newSlots });
                                                        }}
                                                        className="text-xs border-none p-0 focus:ring-0 text-gray-800 font-medium"
                                                    />
                                                    {slots.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const newSlots = slots.filter((_, i) => i !== idx);
                                                                setOpeningHours({ ...openingHours, [day.key]: newSlots });
                                                            }}
                                                            className="text-gray-400 hover:text-red-500 ml-1 text-xs"
                                                        >
                                                            ✕
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                            {slots.length < 2 && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setOpeningHours({
                                                            ...openingHours,
                                                            [day.key]: [...slots, { open: '18:00', close: '23:00' }]
                                                        });
                                                    }}
                                                    className="text-xs text-orange-600 hover:underline font-medium"
                                                >
                                                    + Aralık Ekle
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-gray-400 italic">Kapalı</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="pt-2">
                    <Button onClick={handleSaveGeneral} isLoading={isLoading}>
                        <Save className="w-4 h-4 mr-2" />
                        Kaydet
                    </Button>
                </div>
            </CardBody>
        </Card>
    );

    const renderLocation = () => (
        <Card>
            <CardHeader>
                <h3 className="font-medium text-gray-900">Konum ve Güvenlik Ayarları</h3>
                <p className="text-sm text-gray-500 mt-1">Sipariş verilebilecek coğrafi sınırları belirleyin.</p>
            </CardHeader>
            <CardBody className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <Input
                        label="Enlem (Latitude)"
                        type="number"
                        step="any"
                        value={locationForm.latitude}
                        onChange={(e) => setLocationForm({ ...locationForm, latitude: parseFloat(e.target.value) || 0 })}
                    />
                    <Input
                        label="Boylam (Longitude)"
                        type="number"
                        step="any"
                        value={locationForm.longitude}
                        onChange={(e) => setLocationForm({ ...locationForm, longitude: parseFloat(e.target.value) || 0 })}
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Sipariş Yarıçapı: {locationForm.locationRadius} metre
                    </label>
                    <input
                        type="range"
                        min="10"
                        max="500"
                        value={locationForm.locationRadius}
                        onChange={(e) => setLocationForm({ ...locationForm, locationRadius: parseInt(e.target.value) })}
                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-600"
                    />
                    <p className="text-xs text-gray-500 mt-1">Müşterilerin masadan sipariş verebilmesi için bu mesafe içinde olması gerekir.</p>
                </div>
                <div className="pt-2">
                    <Button onClick={handleSaveLocation} isLoading={isLoading}>
                        <Save className="w-4 h-4 mr-2" />
                        Konum Ayarlarını Kaydet
                    </Button>
                </div>
            </CardBody>
        </Card>
    );

    const renderSession = () => (
        <Card>
            <CardHeader>
                <h3 className="font-medium text-gray-900">Masa Oturumu Ayarları</h3>
                <p className="text-sm text-gray-500 mt-1">QR kod okutulduğunda başlatılan oturumun geçerlilik süresi.</p>
            </CardHeader>
            <CardBody className="space-y-4">
                <Input
                    label="Oturum Zaman Aşımı (dakika)"
                    type="number"
                    min="5"
                    max="120"
                    value={sessionForm.sessionTimeout}
                    onChange={(e) => setSessionForm({ ...sessionForm, sessionTimeout: parseInt(e.target.value) || 30 })}
                />
                <p className="text-xs text-gray-500">
                    Müşteri bu süre içinde işlem yapmazsa oturumu sonlanır ve QR kodu tekrar okutması gerekir.
                </p>
                <div className="pt-2">
                    <Button onClick={handleSaveSession} isLoading={isLoading}>
                        <Save className="w-4 h-4 mr-2" />
                        Oturum Ayarlarını Kaydet
                    </Button>
                </div>
            </CardBody>
        </Card>
    );

    // Section 6.9: Görünüm sekmesi (3 özel renk, hex kontrolü, mini önizleme)
    const renderTheme = () => (
        <Card>
            <CardHeader>
                <h3 className="font-medium text-gray-900">Müşteri Menü Renkleri</h3>
                <p className="text-sm text-gray-500 mt-1">
                    İşletmenizin menü sayfasında görünecek üç temel rengi belirleyin.
                </p>
            </CardHeader>
            <CardBody className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    {/* 1. Primary */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Ana Renk (Primary)
                        </label>
                        <p className="text-[11px] text-gray-500 mb-2">Butonlar, fiyatlar ve seçili kategori</p>
                        <div className="flex items-center gap-2">
                            <input
                                type="color"
                                value={themeForm.primaryColor}
                                onChange={(e) => setThemeForm({ ...themeForm, primaryColor: e.target.value })}
                                className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
                            />
                            <input
                                type="text"
                                maxLength={7}
                                value={themeForm.primaryColor}
                                onChange={(e) => setThemeForm({ ...themeForm, primaryColor: e.target.value })}
                                className="w-24 px-2 py-1.5 border border-gray-300 rounded-lg text-xs font-mono uppercase"
                            />
                        </div>
                    </div>

                    {/* 2. Secondary */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                            İkinci Renk (Secondary)
                        </label>
                        <p className="text-[11px] text-gray-500 mb-2">Başlık şeridi ve kart kenarı</p>
                        <div className="flex items-center gap-2">
                            <input
                                type="color"
                                value={themeForm.secondaryColor}
                                onChange={(e) => setThemeForm({ ...themeForm, secondaryColor: e.target.value })}
                                className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
                            />
                            <input
                                type="text"
                                maxLength={7}
                                value={themeForm.secondaryColor}
                                onChange={(e) => setThemeForm({ ...themeForm, secondaryColor: e.target.value })}
                                className="w-24 px-2 py-1.5 border border-gray-300 rounded-lg text-xs font-mono uppercase"
                            />
                        </div>
                    </div>

                    {/* 3. Accent */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Vurgu Rengi (Accent)
                        </label>
                        <p className="text-[11px] text-gray-500 mb-2">Rozetler, indirim ve ikram</p>
                        <div className="flex items-center gap-2">
                            <input
                                type="color"
                                value={themeForm.accentColor}
                                onChange={(e) => setThemeForm({ ...themeForm, accentColor: e.target.value })}
                                className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
                            />
                            <input
                                type="text"
                                maxLength={7}
                                value={themeForm.accentColor}
                                onChange={(e) => setThemeForm({ ...themeForm, accentColor: e.target.value })}
                                className="w-24 px-2 py-1.5 border border-gray-300 rounded-lg text-xs font-mono uppercase"
                            />
                        </div>
                    </div>
                </div>

                {/* Section 6.9: Mini Önizleme Çubuğu */}
                <div className="pt-4 border-t">
                    <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                        Mini Canlı Önizleme Çubuğu
                    </h4>
                    <div
                        className="p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 border"
                        style={{
                            borderColor: themeForm.secondaryColor,
                            backgroundColor: '#f8fafc'
                        }}
                    >
                        {/* Şerit */}
                        <div
                            className="px-4 py-2 rounded-lg text-white font-semibold text-xs shadow-sm"
                            style={{ backgroundColor: themeForm.secondaryColor }}
                        >
                            Menü Üst Şeridi
                        </div>

                        {/* Buton */}
                        <button
                            type="button"
                            className="px-5 py-2 rounded-lg text-white font-bold text-xs shadow-sm"
                            style={{ backgroundColor: themeForm.primaryColor }}
                        >
                            + Sepete Ekle / Sipariş Ver
                        </button>

                        {/* Rozet */}
                        <span
                            className="px-3 py-1 rounded-full text-white font-bold text-[10px] uppercase tracking-wider shadow-sm"
                            style={{ backgroundColor: themeForm.accentColor }}
                        >
                            ★ İkram / Özel
                        </span>
                    </div>
                </div>

                <div className="pt-2">
                    <Button onClick={handleSaveTheme} isLoading={isLoading}>
                        <Save className="w-4 h-4 mr-2" />
                        Görünüm Ayarlarını Kaydet
                    </Button>
                </div>
            </CardBody>
        </Card>
    );

    // Section 6.8: Personel Yönetimi Sekmesi (Owner only)
    const renderStaff = () => (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <h3 className="font-medium text-gray-900">Personel Yönetimi</h3>
                    <p className="text-sm text-gray-500 mt-1">
                        Garson, mutfak veya yönetici ekleyin. Personel kendi rolüne göre kısıtlı paneli kullanır.
                    </p>
                </div>
                <button
                    onClick={() => setIsAddStaffModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
                >
                    <Plus size={16} />
                    Yeni Personel
                </button>
            </CardHeader>
            <CardBody>
                {staffLoading ? (
                    <div className="py-8 text-center text-gray-400">
                        <div className="inline-block w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : staffList.length === 0 ? (
                    <div className="py-10 text-center text-gray-500 text-xs">
                        Henüz kayıtlı personel yok. Yukarıdaki butonla ilk personelinizi ekleyin.
                    </div>
                ) : (
                    <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl overflow-hidden">
                        {staffList.map((s) => (
                            <div key={s.id} className="p-4 flex items-center justify-between bg-white hover:bg-gray-50 transition">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <p className="font-semibold text-sm text-gray-900">{s.name}</p>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${
                                            s.role === 'manager'
                                                ? 'bg-purple-100 text-purple-700 border-purple-200'
                                                : s.role === 'kitchen'
                                                ? 'bg-amber-100 text-amber-700 border-amber-200'
                                                : 'bg-blue-100 text-blue-700 border-blue-200'
                                        }`}>
                                            {s.role === 'manager' ? 'Yönetici' : s.role === 'kitchen' ? 'Mutfak' : 'Garson'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-gray-500 mt-0.5">{s.email}</p>
                                </div>

                                <div className="flex items-center gap-3">
                                    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                        s.isActive ? 'text-emerald-600' : 'text-gray-400'
                                    }`}>
                                        {s.isActive ? <UserCheck size={14} /> : <UserX size={14} />}
                                        {s.isActive ? 'Aktif' : 'Pasif'}
                                    </span>

                                    <button
                                        onClick={() => handleToggleStaffStatus(s.id, s.isActive)}
                                        className={`px-3 py-1 rounded-lg text-xs font-medium border transition ${
                                            s.isActive
                                                ? 'border-gray-200 text-gray-600 hover:bg-gray-100'
                                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                        }`}
                                    >
                                        {s.isActive ? 'Pasife Al' : 'Aktif Et'}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardBody>
        </Card>
    );

    const renderSecurity = () => (
        <Card>
            <CardHeader>
                <h3 className="font-medium text-gray-900">Şifre Değiştir</h3>
                <p className="text-sm text-gray-500 mt-1">Hesap güvenliğiniz için şifrenizi düzenli olarak güncelleyin.</p>
            </CardHeader>
            <CardBody className="space-y-4">
                <div className="relative">
                    <Input
                        label="Mevcut Şifre"
                        type={showPasswords.current ? 'text' : 'password'}
                        value={passwordForm.currentPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                    />
                    <button
                        type="button"
                        onClick={() => setShowPasswords({ ...showPasswords, current: !showPasswords.current })}
                        className="absolute right-3 top-9 text-gray-400 hover:text-gray-600"
                    >
                        {showPasswords.current ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
                <div className="relative">
                    <Input
                        label="Yeni Şifre"
                        type={showPasswords.new ? 'text' : 'password'}
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    />
                    <button
                        type="button"
                        onClick={() => setShowPasswords({ ...showPasswords, new: !showPasswords.new })}
                        className="absolute right-3 top-9 text-gray-400 hover:text-gray-600"
                    >
                        {showPasswords.new ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
                <div className="relative">
                    <Input
                        label="Yeni Şifre (Tekrar)"
                        type={showPasswords.confirm ? 'text' : 'password'}
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    />
                    <button
                        type="button"
                        onClick={() => setShowPasswords({ ...showPasswords, confirm: !showPasswords.confirm })}
                        className="absolute right-3 top-9 text-gray-400 hover:text-gray-600"
                    >
                        {showPasswords.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
                <div className="pt-2">
                    <Button onClick={handleChangePassword} isLoading={isLoading}>
                        <Shield className="w-4 h-4 mr-2" />
                        Şifreyi Değiştir
                    </Button>
                </div>
            </CardBody>
        </Card>
    );

    const renderSubscription = () => {
        const currentSub = subData.current;
        const isPending = currentSub && currentSub.status === 'pending';
        const resPkg = (restaurant as unknown as { package?: AdminSubPackage })?.package;
        const resPkgId = (restaurant as unknown as { packageId?: number })?.packageId;
        const activePkg = currentSub?.package || resPkg || subPackages.find(p => p.id === resPkgId) || subPackages[0];

        return (
            <div className="space-y-6">
                {/* Active Plan Overview */}
                <Card>
                    <CardHeader>
                        <h3 className="font-bold text-gray-900 text-sm">Mevcut Abonelik Durumu</h3>
                    </CardHeader>
                    <CardBody>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-orange-50 border border-orange-200 rounded-xl">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-orange-600">
                                        Aktif Paket
                                    </span>
                                    <span className="font-bold text-gray-900 text-lg">
                                        {activePkg?.name || 'Basic'}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-600 mt-1">
                                    Masa: {activePkg?.maxTables || 5} · Menü Ürünü: {activePkg?.maxMenuItems || 30} · Personel: {activePkg?.maxStaff || 2}
                                </p>
                            </div>
                            <div className="text-right sm:text-right">
                                <span className="text-xs text-gray-500 block">Abonelik Bitiş</span>
                                <span className="text-sm font-semibold text-gray-900">
                                    {restaurant?.subscriptionExpiresAt
                                        ? new Date(restaurant.subscriptionExpiresAt).toLocaleDateString('tr-TR')
                                        : '14 Gün Deneme'}
                                </span>
                            </div>
                        </div>

                        {isPending && (
                            <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-800 text-xs">
                                <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <strong className="font-semibold block mb-0.5">İncelenen Dekontunuz Var</strong>
                                    {currentSub.package?.name} ({currentSub.billingCycle === 'yearly' ? 'Yıllık' : 'Aylık'}) için yüklediğiniz dekont onay beklemektedir. Operatör onayından sonra paketiniz aktif edilecektir.
                                </div>
                            </div>
                        )}
                    </CardBody>
                </Card>

                {/* Upload Receipt Form */}
                <Card>
                    <CardHeader>
                        <h3 className="font-bold text-gray-900 text-sm">Abonelik Yenile veya Yükselt</h3>
                        <p className="text-xs text-gray-500">Paketinizi seçin, havale/EFT dekontunuzu yükleyin.</p>
                    </CardHeader>
                    <CardBody>
                        {isPending ? (
                            <div className="p-4 bg-gray-50 rounded-xl text-center text-xs text-gray-500">
                                Şu anda bekleyen bir dekontunuz bulunmaktadır. Yeni bir dekont yüklemek için mevcut başvurunun sonuçlanmasını bekleyiniz.
                            </div>
                        ) : (
                            <form onSubmit={handleSubmitSubscription} className="space-y-5">
                                {/* Billing Cycle Toggle */}
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-2">Ödeme Dönemi</label>
                                    <div className="inline-flex p-1 bg-gray-100 rounded-xl border border-gray-200">
                                        <button
                                            type="button"
                                            onClick={() => setSubBillingCycle('monthly')}
                                            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                                                subBillingCycle === 'monthly'
                                                    ? 'bg-white text-gray-900 shadow-sm'
                                                    : 'text-gray-500 hover:text-gray-900'
                                            }`}
                                        >
                                            Aylık Ödeme
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSubBillingCycle('yearly')}
                                            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                                                subBillingCycle === 'yearly'
                                                    ? 'bg-white text-gray-900 shadow-sm'
                                                    : 'text-gray-500 hover:text-gray-900'
                                            }`}
                                        >
                                            Yıllık Ödeme (İndirimli)
                                        </button>
                                    </div>
                                </div>

                                {/* Package Selection */}
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-2">Paket Seçin</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {subPackages.map((pkg) => {
                                            const isSelected = subPackageId === pkg.id;
                                            const price = subBillingCycle === 'yearly' ? pkg.yearlyPrice : pkg.monthlyPrice;
                                            return (
                                                <div
                                                    key={pkg.id}
                                                    onClick={() => setSubPackageId(pkg.id)}
                                                    className={`cursor-pointer p-4 rounded-xl border transition ${
                                                        isSelected
                                                            ? 'border-orange-500 bg-orange-50/50 shadow-sm ring-1 ring-orange-500'
                                                            : 'border-gray-200 hover:border-gray-300 bg-white'
                                                    }`}
                                                >
                                                    <div className="flex justify-between items-center mb-1">
                                                        <span className="font-bold text-gray-900 text-sm">{pkg.name}</span>
                                                        {isSelected && <CheckCircle2 size={16} className="text-orange-600" />}
                                                    </div>
                                                    <div className="text-lg font-extrabold text-gray-900">
                                                        ₺{Number(price).toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                                                        <span className="text-[10px] text-gray-500 font-normal">
                                                            {subBillingCycle === 'yearly' ? ' / yıl' : ' / ay'}
                                                        </span>
                                                    </div>
                                                    <div className="mt-2 text-[11px] text-gray-500 space-y-0.5">
                                                        <div>{pkg.maxTables} Masa · {pkg.maxMenuItems} Ürün</div>
                                                        <div>{pkg.maxStaff} Personel</div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Receipt Upload */}
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                                        Ödeme Dekontu Görseli (Zorunlu)
                                    </label>
                                    <p className="text-xs text-gray-500 mb-2">
                                        Banka transferi veya EFT dekontunun fotoğrafını veya ekran görüntüsünü yükleyin.
                                    </p>
                                    <ImageUpload
                                        value={subReceiptUrl}
                                        onChange={(url) => setSubReceiptUrl(url || '')}
                                        placeholder="Dekont görseli yükle (PNG, JPG)"
                                    />
                                </div>

                                <div className="pt-2 flex justify-end">
                                    <Button
                                        type="submit"
                                        isLoading={submittingReceipt}
                                        disabled={!subReceiptUrl || !subPackageId}
                                    >
                                        <CreditCard className="w-4 h-4 mr-2" />
                                        Dekontu Gönder
                                    </Button>
                                </div>
                            </form>
                        )}
                    </CardBody>
                </Card>

                {/* Subscription History */}
                {subData.history && subData.history.length > 0 && (
                    <Card>
                        <CardHeader>
                            <h3 className="font-bold text-gray-900 text-sm">Abonelik Geçmişi</h3>
                        </CardHeader>
                        <CardBody>
                            <div className="overflow-x-auto rounded-xl border border-gray-100">
                                <table className="w-full text-left text-xs text-gray-600">
                                    <thead className="bg-gray-50 uppercase text-[10px] tracking-wider text-gray-400 border-b">
                                        <tr>
                                            <th className="py-2.5 px-3">Paket</th>
                                            <th className="py-2.5 px-3">Dönem</th>
                                            <th className="py-2.5 px-3">Tutar</th>
                                            <th className="py-2.5 px-3">Durum</th>
                                            <th className="py-2.5 px-3">Tarih</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {subData.history.map((h: AdminSubItem) => (
                                            <tr key={h.id} className="hover:bg-gray-50">
                                                <td className="py-2.5 px-3 font-semibold text-gray-900">{h.package?.name}</td>
                                                <td className="py-2.5 px-3 capitalize">{h.billingCycle === 'yearly' ? 'Yıllık' : 'Aylık'}</td>
                                                <td className="py-2.5 px-3 font-medium">₺{Number(h.amount).toFixed(2)}</td>
                                                <td className="py-2.5 px-3">
                                                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                                        h.status === 'active'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : h.status === 'pending'
                                                            ? 'bg-amber-100 text-amber-800'
                                                            : 'bg-red-100 text-red-800'
                                                    }`}>
                                                        {h.status === 'active' ? 'Aktif' : h.status === 'pending' ? 'Beklemede' : 'Reddedildi'}
                                                    </span>
                                                </td>
                                                <td className="py-2.5 px-3 text-gray-400">
                                                    {new Date(h.createdAt).toLocaleDateString('tr-TR')}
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
    };

    if (role !== 'owner') {
        return (
            <div className="p-8 text-center text-gray-500">
                Bu sayfayı görüntüleme yetkiniz yok. Sadece işletme sahibi ayarları değiştirebilir.
            </div>
        );
    }

    return (
        <div className="space-y-6 max-w-3xl">
            {/* Header */}
            <h2 className="text-xl font-semibold text-gray-900">Ayarlar</h2>

            {/* Tabs */}
            <div className="border-b">
                <nav className="flex gap-4 -mb-px overflow-x-auto">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as SettingsTab)}
                                className={`flex items-center gap-2 py-3 px-1 border-b-2 text-sm font-medium transition-colors ${
                                    isActive
                                        ? 'border-orange-500 text-orange-600'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                }`}
                            >
                                <Icon size={18} />
                                {tab.label}
                            </button>
                        );
                    })}
                </nav>
            </div>

            {/* Content */}
            {activeTab === 'general' && renderGeneral()}
            {activeTab === 'location' && renderLocation()}
            {activeTab === 'session' && renderSession()}
            {activeTab === 'theme' && renderTheme()}
            {activeTab === 'staff' && renderStaff()}
            {activeTab === 'subscription' && renderSubscription()}
            {activeTab === 'security' && renderSecurity()}

            {/* Modal: Yeni Personel Ekle */}
            {isAddStaffModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
                        <div className="flex items-center justify-between border-b pb-3">
                            <h3 className="font-bold text-gray-900 text-base">Yeni Personel Ekle</h3>
                            <button
                                onClick={() => setIsAddStaffModalOpen(false)}
                                className="text-gray-400 hover:text-gray-600"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleAddStaff} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Ad Soyad</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="Ahmet Yılmaz"
                                    value={staffFormData.name}
                                    onChange={(e) => setStaffFormData({ ...staffFormData, name: e.target.value })}
                                    className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">E-Posta</label>
                                <input
                                    type="email"
                                    required
                                    placeholder="personel@ornek.com"
                                    value={staffFormData.email}
                                    onChange={(e) => setStaffFormData({ ...staffFormData, email: e.target.value })}
                                    className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Şifre</label>
                                <input
                                    type="password"
                                    required
                                    placeholder="En az 8 karakter, 1 harf, 1 rakam"
                                    value={staffFormData.password}
                                    onChange={(e) => setStaffFormData({ ...staffFormData, password: e.target.value })}
                                    className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Rol</label>
                                <select
                                    value={staffFormData.role}
                                    onChange={(e) => setStaffFormData({ ...staffFormData, role: e.target.value as 'manager' | 'waiter' | 'kitchen' })}
                                    className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                                >
                                    <option value="waiter">Garson (Siparişler & İkramlar)</option>
                                    <option value="kitchen">Mutfak (Mutfak Ekranı & Siparişler)</option>
                                    <option value="manager">Yönetici (Ayarlar hariç tümü)</option>
                                </select>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <button
                                    type="button"
                                    onClick={() => setIsAddStaffModalOpen(false)}
                                    className="px-4 py-2 border rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-50"
                                >
                                    İptal
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingStaff}
                                    className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50"
                                >
                                    {savingStaff ? 'Ekleniyor...' : 'Personeli Kaydet'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
