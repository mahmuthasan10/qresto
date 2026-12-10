'use client';

import { useEffect, useState } from 'react';
import { platformApi, usePlatformAuthStore } from '@/stores/platformAuthStore';
import { Shield, KeyRound, Sliders, Mail, Phone, CreditCard, Save } from 'lucide-react';
import toast from 'react-hot-toast';

interface PlatformSettingsData {
    trialDays: number;
    starterPrice: number;
    proPrice: number;
    supportEmail: string;
    supportPhone: string | null;
    posCommissionRate: number | null;
}

export default function PlatformSettingsPage() {
    const { admin } = usePlatformAuthStore();

    // Password Form
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [changingPassword, setChangingPassword] = useState(false);

    // Platform Settings Form
    const [settings, setSettings] = useState<PlatformSettingsData | null>(null);
    const [trialDays, setTrialDays] = useState(14);
    const [starterPrice, setStarterPrice] = useState('349');
    const [proPrice, setProPrice] = useState('699');
    const [supportEmail, setSupportEmail] = useState('destek@qresto.app');
    const [supportPhone, setSupportPhone] = useState('');
    const [savingSettings, setSavingSettings] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await platformApi.get('/settings');
                const s = res.data.settings;
                setSettings(s);
                setTrialDays(s.trialDays);
                setStarterPrice(s.starterPrice.toString());
                setProPrice(s.proPrice.toString());
                setSupportEmail(s.supportEmail || 'destek@qresto.app');
                setSupportPhone(s.supportPhone || '');
            } catch (err) {
                console.error('Fetch settings failed', err);
            }
        };
        fetchSettings();
    }, []);

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            toast.error('Yeni şifreler eşleşmiyor');
            return;
        }

        // Section 4.6 password rules
        if (newPassword.length < 8 || !/^(?=.*[a-zA-Z])(?=.*\d)/.test(newPassword)) {
            toast.error('Yeni şifre en az 8 karakter, bir harf ve bir rakam içermelidir');
            return;
        }

        setChangingPassword(true);
        try {
            await platformApi.patch('/me/password', {
                currentPassword,
                newPassword
            });
            toast.success('Şifreniz başarıyla değiştirildi');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { error?: string } } };
            toast.error(axiosErr.response?.data?.error || 'Şifre değiştirilemedi');
        } finally {
            setChangingPassword(false);
        }
    };

    const handleSaveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        const tDays = parseInt(trialDays.toString());
        const sPrice = parseFloat(starterPrice);
        const pPrice = parseFloat(proPrice);

        if (isNaN(tDays) || tDays < 7 || tDays > 30) {
            toast.error('Deneme süresi 7 ile 30 gün arasında olmalıdır');
            return;
        }
        if (isNaN(sPrice) || sPrice <= 0 || isNaN(pPrice) || pPrice <= 0) {
            toast.error('Plan fiyatları 0\'dan büyük olmalıdır');
            return;
        }

        setSavingSettings(true);
        try {
            await platformApi.patch('/settings', {
                trialDays: tDays,
                starterPrice: sPrice,
                proPrice: pPrice,
                supportEmail,
                supportPhone: supportPhone.trim() || null
            });
            toast.success('Platform ayarları güncellendi');
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { error?: string } } };
            toast.error(axiosErr.response?.data?.error || 'Ayarlar kaydedilemedi');
        } finally {
            setSavingSettings(false);
        }
    };

    return (
        <div className="max-w-4xl space-y-8">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">Platform Ayarları</h1>
                <p className="text-sm text-slate-400 mt-1">
                    Operatör profili, varsayılan plan fiyatlandırması ve destek iletişim bilgileri.
                </p>
            </div>

            {/* 1. Operatör Bilgileri (Salt Okunur) */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-1">
                    <Shield className="text-indigo-400" size={18} />
                    <h2 className="text-base font-semibold text-white">Operatör Profili</h2>
                </div>
                <p className="text-xs text-slate-400 mb-4">Giriş yapmış süper yönetici kimliği.</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
                        <span className="text-xs text-slate-500">Operatör Adı</span>
                        <p className="text-sm font-semibold text-white mt-0.5">{admin?.name || 'Süper Yönetici'}</p>
                    </div>

                    <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
                        <span className="text-xs text-slate-500">E-Posta</span>
                        <p className="text-sm font-semibold text-white mt-0.5">{admin?.email}</p>
                    </div>
                </div>
            </div>

            {/* 2. Şifre Değiştir */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-1">
                    <KeyRound className="text-indigo-400" size={18} />
                    <h2 className="text-base font-semibold text-white">Yönetici Şifresini Değiştir</h2>
                </div>
                <p className="text-xs text-slate-400 mb-6">
                    Yeni şifreniz en az 8 karakter olmalı, en az bir harf ve bir rakam içermelidir.
                </p>

                <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Mevcut Şifre</label>
                            <input
                                type="password"
                                required
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Yeni Şifre</label>
                            <input
                                type="password"
                                required
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Yeni Şifre Tekrar</label>
                            <input
                                type="password"
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={changingPassword}
                            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50 transition"
                        >
                            {changingPassword ? 'Değiştiriliyor...' : 'Şifreyi Güncelle'}
                        </button>
                    </div>
                </form>
            </div>

            {/* 3. Plan Fiyatları & Genel Ayarlar */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-1">
                    <Sliders className="text-indigo-400" size={18} />
                    <h2 className="text-base font-semibold text-white">Plan Fiyatları ve İletişim Ayarları</h2>
                </div>
                <p className="text-xs text-slate-400 mb-6">
                    Pazar sitesindeki fiyat tablosu ve yeni restoran kayıtlarının deneme süresi doğrudan bu değerlerden beslenir.
                </p>

                <form onSubmit={handleSaveSettings} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Deneme Süresi (Gün)</label>
                            <input
                                type="number"
                                min={7}
                                max={30}
                                required
                                value={trialDays}
                                onChange={(e) => setTrialDays(parseInt(e.target.value))}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                            <p className="text-[11px] text-slate-500 mt-1">7 - 30 gün arası</p>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Başlangıç Planı (TL / Ay)</label>
                            <input
                                type="number"
                                step="0.01"
                                min={1}
                                required
                                value={starterPrice}
                                onChange={(e) => setStarterPrice(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Pro Planı (TL / Ay)</label>
                            <input
                                type="number"
                                step="0.01"
                                min={1}
                                required
                                value={proPrice}
                                onChange={(e) => setProPrice(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Destek E-Postası</label>
                            <input
                                type="email"
                                required
                                value={supportEmail}
                                onChange={(e) => setSupportEmail(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                            <p className="text-[11px] text-slate-500 mt-1">Pazar sitesinde gösterilen destek e-postası</p>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Destek Telefonu (Opsiyonel)</label>
                            <input
                                type="text"
                                placeholder="+90 850 000 00 00"
                                value={supportPhone}
                                onChange={(e) => setSupportPhone(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                            />
                            <p className="text-[11px] text-slate-500 mt-1">Boş bırakılırsa pazar sitesinde telefon satırı gizlenir</p>
                        </div>
                    </div>

                    {/* Sanal POS Oranı (Disabled) */}
                    <div className="pt-2 border-t border-slate-800">
                        <label className="block text-xs font-medium text-slate-500 mb-1">Sanal POS Komisyon Oranı (%)</label>
                        <input
                            type="text"
                            disabled
                            value="%"
                            className="w-full sm:w-1/3 bg-slate-950/40 border border-slate-800/60 rounded-xl px-3 py-2 text-sm text-slate-600 cursor-not-allowed"
                        />
                        <p className="text-[11px] text-indigo-400/80 mt-1 flex items-center gap-1">
                            <CreditCard size={12} />
                            Sanal POS bağlanınca komisyon buradan açılır.
                        </p>
                    </div>

                    <div className="flex justify-end pt-3">
                        <button
                            type="submit"
                            disabled={savingSettings}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50 transition"
                        >
                            <Save size={16} />
                            {savingSettings ? 'Kaydediliyor...' : 'Platform Ayarlarını Kaydet'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
