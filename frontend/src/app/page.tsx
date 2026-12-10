'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { publicApi } from '@/lib/api';
import {
    QrCode,
    Utensils,
    BarChart3,
    Clock,
    MapPin,
    Smartphone,
    ChefHat,
    ChevronDown,
    Mail,
    Phone,
    Menu as MenuIcon,
    X,
    Check
} from 'lucide-react';

interface PublicPackage {
    name: string;
    monthlyPrice: number;
    yearlyPrice: number;
    maxTables: number;
    maxMenuItems: number;
    maxStaff: number;
    analyticsScope: 'daily' | 'last_30_days' | 'all';
}

const DEFAULT_PACKAGES: PublicPackage[] = [
    { name: 'Basic', monthlyPrice: 299.99, yearlyPrice: 2699.99, maxTables: 5, maxMenuItems: 30, maxStaff: 2, analyticsScope: 'daily' },
    { name: 'Medium', monthlyPrice: 499.99, yearlyPrice: 4499.99, maxTables: 15, maxMenuItems: 80, maxStaff: 5, analyticsScope: 'last_30_days' },
    { name: 'Pro', monthlyPrice: 699.99, yearlyPrice: 5999.99, maxTables: 60, maxMenuItems: 400, maxStaff: 25, analyticsScope: 'all' },
];

export default function HomePage() {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [packages, setPackages] = useState<PublicPackage[]>(DEFAULT_PACKAGES);
    const [pricing, setPricing] = useState({
        trialDays: 14,
        supportEmail: 'destek@qresto.app',
        supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || null,
    });

    useEffect(() => {
        publicApi.get('/public/pricing')
            .then((res) => {
                if (res.data) {
                    if (res.data.packages && res.data.packages.length > 0) {
                        setPackages(res.data.packages);
                    }
                    setPricing({
                        trialDays: 14,
                        supportEmail: res.data.supportEmail || 'destek@qresto.app',
                        supportPhone: res.data.supportPhone || process.env.NEXT_PUBLIC_SUPPORT_PHONE || null,
                    });
                }
            })
            .catch(() => {
                // Fallback to DEFAULT_PACKAGES
            });
    }, []);

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-gray-100 overflow-x-hidden">
            {/* 1. Üst Bar */}
            <header className="fixed top-0 w-full z-50 bg-gray-900/90 backdrop-blur-md border-b border-gray-800">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-16">
                        {/* Logo */}
                        <Link href="/" className="flex items-center gap-2">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
                                <QrCode className="w-6 h-6 text-white" />
                            </div>
                            <span className="text-2xl font-bold text-white tracking-tight">QResto</span>
                        </Link>

                        {/* Desktop Nav */}
                        <nav className="hidden lg:flex items-center gap-8 text-sm font-medium">
                            <a href="#features" className="text-gray-300 hover:text-orange-400 transition-colors">Özellikler</a>
                            <a href="#how-it-works" className="text-gray-300 hover:text-orange-400 transition-colors">Nasıl Çalışır</a>
                            <a href="#pricing" className="text-gray-300 hover:text-orange-400 transition-colors">Fiyat</a>
                            <a href="#faq" className="text-gray-300 hover:text-orange-400 transition-colors">SSS</a>
                            <a href="#contact" className="text-gray-300 hover:text-orange-400 transition-colors">İletişim</a>
                        </nav>

                        {/* Desktop Auth Buttons */}
                        <div className="hidden sm:flex items-center gap-4">
                            <Link
                                href="/admin/login"
                                className="text-sm font-medium text-gray-300 hover:text-white transition-colors"
                            >
                                Giriş Yap
                            </Link>
                            <Link
                                href="/admin/register"
                                className="px-4 py-2 rounded-lg bg-gradient-to-r from-orange-500 to-red-500 text-white text-sm font-semibold hover:from-orange-600 hover:to-red-600 transition shadow-md hover:shadow-orange-500/25"
                            >
                                Ücretsiz Başla
                            </Link>
                        </div>

                        {/* Mobile Hamburger Button */}
                        <div className="flex lg:hidden items-center gap-3">
                            <Link
                                href="/admin/login"
                                className="text-xs font-medium text-gray-300 hover:text-white px-2 py-1"
                            >
                                Giriş
                            </Link>
                            <button
                                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                                className="p-2 text-gray-400 hover:text-white"
                                aria-label="Menüyü Aç"
                            >
                                {mobileMenuOpen ? <X size={24} /> : <MenuIcon size={24} />}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Mobile Menu Dropdown */}
                {mobileMenuOpen && (
                    <div className="lg:hidden bg-gray-900 border-b border-gray-800 px-4 pt-3 pb-6 space-y-3">
                        <a
                            href="#features"
                            onClick={() => setMobileMenuOpen(false)}
                            className="block text-gray-300 hover:text-orange-400 py-1"
                        >
                            Özellikler
                        </a>
                        <a
                            href="#how-it-works"
                            onClick={() => setMobileMenuOpen(false)}
                            className="block text-gray-300 hover:text-orange-400 py-1"
                        >
                            Nasıl Çalışır
                        </a>
                        <a
                            href="#pricing"
                            onClick={() => setMobileMenuOpen(false)}
                            className="block text-gray-300 hover:text-orange-400 py-1"
                        >
                            Fiyat
                        </a>
                        <a
                            href="#faq"
                            onClick={() => setMobileMenuOpen(false)}
                            className="block text-gray-300 hover:text-orange-400 py-1"
                        >
                            SSS
                        </a>
                        <a
                            href="#contact"
                            onClick={() => setMobileMenuOpen(false)}
                            className="block text-gray-300 hover:text-orange-400 py-1"
                        >
                            İletişim
                        </a>
                        <div className="pt-3 border-t border-gray-800">
                            <Link
                                href="/admin/register"
                                onClick={() => setMobileMenuOpen(false)}
                                className="block w-full text-center px-4 py-2.5 rounded-lg bg-gradient-to-r from-orange-500 to-red-500 text-white font-semibold text-sm shadow-md"
                            >
                                Ücretsiz Başla
                            </Link>
                        </div>
                    </div>
                )}
            </header>

            {/* 2. Kahraman (Hero) */}
            <section className="pt-32 pb-20 px-4 sm:px-6 lg:px-8">
                <div className="max-w-4xl mx-auto text-center space-y-6">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-semibold">
                        <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                        Modern Restoran Yönetim Çözümü
                    </div>

                    <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-tight">
                        Restoranınızı{' '}
                        <span className="bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
                            Dijitalleştirin
                        </span>
                    </h1>

                    <p className="text-lg sm:text-xl text-gray-300 max-w-2xl mx-auto">
                        Masa QR sipariş sistemi, lokasyon bazlı güvenlik ve anlık mutfak ekranı ile sipariş süreçlerinizi hızlandırın, maliyetlerinizi düşürün.
                    </p>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                        <Link
                            href="/admin/register"
                            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 text-white font-semibold text-base hover:from-orange-600 hover:to-red-600 transition shadow-xl hover:shadow-orange-500/30"
                        >
                            {pricing.trialDays} Gün Ücretsiz Başla
                        </Link>
                        <Link
                            href="/demo"
                            className="w-full sm:w-auto px-8 py-3.5 rounded-xl border border-gray-600 text-gray-200 font-semibold text-base hover:bg-gray-800 transition"
                        >
                            Demoyu İncele
                        </Link>
                    </div>
                </div>
            </section>

            {/* 3. Özellikler (Features) */}
            <section id="features" className="py-20 px-4 sm:px-6 lg:px-8 border-t border-gray-800/60">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-16 space-y-3">
                        <h2 className="text-3xl sm:text-4xl font-bold text-white">Neden QResto?</h2>
                        <p className="text-gray-400 text-base max-w-2xl mx-auto">
                            İşletmenizin hızını artıran, müşteri memnuniyetini yükselten özellikler
                        </p>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {/* 1 */}
                        <div className="p-6 rounded-2xl bg-gray-800/40 border border-gray-700/60 hover:border-orange-500/40 transition">
                            <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-4">
                                <MapPin size={24} />
                            </div>
                            <h3 className="text-lg font-semibold text-white mb-2">İşletmenin Belirlediği Mesafe</h3>
                            <p className="text-sm text-gray-400">
                                Sahte siparişleri önleyin. Yalnızca restoranınızın belirlediği yarıçap içinde bulunan gerçek müşteriler sipariş verebilir.
                            </p>
                        </div>

                        {/* 2 */}
                        <div className="p-6 rounded-2xl bg-gray-800/40 border border-gray-700/60 hover:border-orange-500/40 transition">
                            <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-4">
                                <ChefHat size={24} />
                            </div>
                            <h3 className="text-lg font-semibold text-white mb-2">Canlı Mutfak Ekranı</h3>
                            <p className="text-sm text-gray-400">
                                Yeni, hazırlanıyor ve hazır kolonlarıyla mutfak ekibiniz siparişleri tek dokunuşla yönetsin, sesli bildirimleri kaçırmasın.
                            </p>
                        </div>

                        {/* 3 */}
                        <div className="p-6 rounded-2xl bg-gray-800/40 border border-gray-700/60 hover:border-orange-500/40 transition">
                            <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-4">
                                <Smartphone size={24} />
                            </div>
                            <h3 className="text-lg font-semibold text-white mb-2">Uygulamasız Kolay Erişim</h3>
                            <p className="text-sm text-gray-400">
                                Müşteriniz herhangi bir uygulama indirmeden yalnızca kamerasıyla QR kodu okutarak menüye anında ulaşır.
                            </p>
                        </div>

                        {/* 4 */}
                        <div className="p-6 rounded-2xl bg-gray-800/40 border border-gray-700/60 hover:border-orange-500/40 transition">
                            <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-4">
                                <Utensils size={24} />
                            </div>
                            <h3 className="text-lg font-semibold text-white mb-2">Görsel Dijital Menü</h3>
                            <p className="text-sm text-gray-400">
                                Canlı ürün fotoğrafları, ürün açıklamaları, tükenen ürünleri gizleme ve İngilizce dil seçeneğiyle zengin menü deneyimi.
                            </p>
                        </div>

                        {/* 5 */}
                        <div className="p-6 rounded-2xl bg-gray-800/40 border border-gray-700/60 hover:border-orange-500/40 transition">
                            <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-4">
                                <BarChart3 size={24} />
                            </div>
                            <h3 className="text-lg font-semibold text-white mb-2">İşletme Analitiği</h3>
                            <p className="text-sm text-gray-400">
                                Günlük ciro, sipariş adetleri ve en çok satan ürünlerinizi takip ederek veriye dayalı kararlar alın.
                            </p>
                        </div>

                        {/* 6 */}
                        <div className="p-6 rounded-2xl bg-gray-800/40 border border-gray-700/60 hover:border-orange-500/40 transition">
                            <div className="w-12 h-12 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center mb-4">
                                <Clock size={24} />
                            </div>
                            <h3 className="text-lg font-semibold text-white mb-2">Akıllı Oturum Yönetimi</h3>
                            <p className="text-sm text-gray-400">
                                Belirlediğiniz süre sonunda masayı otomatik olarak yeni müşterilere hazır hale getirin, masa devir hızınızı artırın.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4. Nasıl Çalışır (How It Works) */}
            <section id="how-it-works" className="py-20 px-4 sm:px-6 lg:px-8 bg-gray-800/25 border-t border-gray-800/60">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-16 space-y-3">
                        <h2 className="text-3xl sm:text-4xl font-bold text-white">Nasıl Çalışır?</h2>
                        <p className="text-gray-400 text-base max-w-2xl mx-auto">
                            3 kolay adımda restoranınız dijital sipariş almaya başlasın
                        </p>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8">
                        <div className="text-center p-6 bg-gray-800/30 rounded-2xl border border-gray-700/40 space-y-4">
                            <div className="w-14 h-14 rounded-2xl bg-orange-500/20 text-orange-400 font-bold text-xl flex items-center justify-center mx-auto">
                                1
                            </div>
                            <h3 className="text-lg font-bold text-white">Kayıt Olun</h3>
                            <p className="text-sm text-gray-400">
                                14 gün ücretsiz deneme hesabınızı oluşturun, işletme bilgilerinizi belirleyin.
                            </p>
                        </div>

                        <div className="text-center p-6 bg-gray-800/30 rounded-2xl border border-gray-700/40 space-y-4">
                            <div className="w-14 h-14 rounded-2xl bg-orange-500/20 text-orange-400 font-bold text-xl flex items-center justify-center mx-auto">
                                2
                            </div>
                            <h3 className="text-lg font-bold text-white">Menü ve Masa QR</h3>
                            <p className="text-sm text-gray-400">
                                Menü ürünlerinizi ekleyin, masalarınıza özel oluşturulan QR kodları tek tıkla indirip masalarınıza yerleştirin.
                            </p>
                        </div>

                        <div className="text-center p-6 bg-gray-800/30 rounded-2xl border border-gray-700/40 space-y-4">
                            <div className="w-14 h-14 rounded-2xl bg-orange-500/20 text-orange-400 font-bold text-xl flex items-center justify-center mx-auto">
                                3
                            </div>
                            <h3 className="text-lg font-bold text-white">Müşteri Okutur, Mutfak Görür</h3>
                            <p className="text-sm text-gray-400">
                                Müşteri telefonundan QR kodu okutup siparişini versin, sipariş anında canlı mutfak ekranınıza düşsün.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* 5. Fiyat Tablosu (Pricing) */}
            <section id="pricing" className="py-20 px-4 sm:px-6 lg:px-8 border-t border-gray-800/60">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-16 space-y-3">
                        <h2 className="text-3xl sm:text-4xl font-bold text-white">Şeffaf Fiyatlandırma</h2>
                        <p className="text-gray-400 text-base max-w-2xl mx-auto">
                            İşletmenizin büyüklüğüne göre en uygun planı seçin
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
                        {packages.map((pkg, idx) => {
                            const isFeatured = idx === 1 || pkg.name.toLowerCase() === 'medium';
                            const scopeText = pkg.analyticsScope === 'daily'
                                ? 'Bugün'
                                : pkg.analyticsScope === 'last_30_days'
                                ? 'Son 30 gün'
                                : 'Tüm kayıtlar';

                            return (
                                <div
                                    key={pkg.name}
                                    className={`p-8 rounded-2xl flex flex-col justify-between space-y-6 ${
                                        isFeatured
                                            ? 'bg-gradient-to-b from-gray-800 to-gray-850 border-2 border-orange-500 relative shadow-2xl shadow-orange-500/10'
                                            : 'bg-gray-800/40 border border-gray-700/60'
                                    }`}
                                >
                                    {isFeatured && (
                                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-orange-500 text-white text-[11px] font-bold uppercase tracking-wider py-1 px-3 rounded-full">
                                            En Popüler
                                        </div>
                                    )}

                                    <div>
                                        <h3 className="text-xl font-bold text-white">{pkg.name}</h3>
                                        <div className="mt-4 mb-6">
                                            <div className="flex items-baseline gap-1">
                                                <span className="text-3xl font-extrabold text-white">
                                                    ₺{Number(pkg.monthlyPrice).toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                                                </span>
                                                <span className="text-xs text-gray-400">/ ay</span>
                                            </div>
                                            <span className="text-xs text-orange-400 block mt-1">
                                                Yıllık ₺{Number(pkg.yearlyPrice).toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>

                                        <ul className="space-y-3 text-sm text-gray-300">
                                            <li className="flex items-center gap-2.5">
                                                <Check className="w-4 h-4 text-orange-400 shrink-0" />
                                                <span><strong>{pkg.maxTables}</strong> Masa Limiti</span>
                                            </li>
                                            <li className="flex items-center gap-2.5">
                                                <Check className="w-4 h-4 text-orange-400 shrink-0" />
                                                <span><strong>{pkg.maxMenuItems}</strong> Ürün Limiti</span>
                                            </li>
                                            <li className="flex items-center gap-2.5">
                                                <Check className="w-4 h-4 text-orange-400 shrink-0" />
                                                <span><strong>{pkg.maxStaff}</strong> Personel Hesabı</span>
                                            </li>
                                            <li className="flex items-center gap-2.5">
                                                <Check className="w-4 h-4 text-orange-400 shrink-0" />
                                                <span>{scopeText} Analitik</span>
                                            </li>
                                        </ul>
                                    </div>

                                    <Link
                                        href="/admin/register"
                                        className={`w-full text-center py-3 rounded-xl font-semibold text-sm transition shadow-lg ${
                                            isFeatured
                                                ? 'bg-orange-600 hover:bg-orange-500 text-white shadow-orange-600/30'
                                                : 'border border-orange-500/50 text-orange-400 hover:bg-orange-500/10'
                                        }`}
                                    >
                                        Hemen Başla
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* 6. SSS (FAQ - Exact 5 Questions from Section 8) */}
            <section id="faq" className="py-20 px-4 sm:px-6 lg:px-8 bg-gray-800/25 border-t border-gray-800/60">
                <div className="max-w-3xl mx-auto">
                    <div className="text-center mb-16 space-y-3">
                        <h2 className="text-3xl sm:text-4xl font-bold text-white">Sıkça Sorulan Sorular</h2>
                        <p className="text-gray-400 text-base">QResto hakkında merak edilenler</p>
                    </div>

                    <div className="space-y-4">
                        {[
                            {
                                q: 'Birden fazla şube açabilir miyim?',
                                a: 'Her şube ayrı bir işletme hesabı olarak açılır ve yönetilir. Şubelerin menüleri, masaları ve personelleri birbirinden bağımsızdır.',
                            },
                            {
                                q: 'Müşterilerimin uygulama indirmesi gerekir mi?',
                                a: 'Hayır, müşterileriniz için herhangi bir uygulama indirme zorunluluğu yoktur. Menü masadaki QR kod okutulduğunda doğrudan mobil tarayıcıda açılır.',
                            },
                            {
                                q: 'Garson ve mutfak personeli için ayrı hesap tanımlanabilir mi?',
                                a: 'Evet. İşletme sahibi, yönetim panelindeki Personel bölümünden yönetici, garson ve mutfak personelleri için ayrı giriş hesapları tanımlayabilir.',
                            },
                            {
                                q: 'Konum izni vermeyen müşteri sipariş verebilir mi?',
                                a: 'Sipariş güvenliği ve sahte siparişleri engellemek için müşteri konumu doğrulanır. Restoran sınırları dışında olan veya konum izni vermeyen müşteriler sipariş oluşturamaz.',
                            },
                            {
                                q: 'Hesabımı ve verilerimi nasıl silebilirim?',
                                a: 'İşletme ayarları bölümünden hesap kapatma ve veri silme talebi oluşturabilirsiniz. Talebiniz incelenerek yasal süreler doğrultusunda işlem yapılır.',
                            },
                        ].map((item, i) => (
                            <details
                                key={i}
                                className="group rounded-2xl bg-gray-800/40 border border-gray-700/50 overflow-hidden"
                            >
                                <summary className="flex items-center justify-between p-5 cursor-pointer list-none text-white font-medium text-base">
                                    <span>{item.q}</span>
                                    <ChevronDown className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform shrink-0 ml-2" />
                                </summary>
                                <div className="px-5 pb-5 text-sm text-gray-400 leading-relaxed border-t border-gray-750 pt-3">
                                    {item.a}
                                </div>
                            </details>
                        ))}
                    </div>
                </div>
            </section>

            {/* 7. İletişim (Contact) */}
            <section id="contact" className="py-20 px-4 sm:px-6 lg:px-8 border-t border-gray-800/60">
                <div className="max-w-3xl mx-auto text-center space-y-6">
                    <h2 className="text-3xl sm:text-4xl font-bold text-white">İletişim</h2>
                    <p className="text-gray-400 text-base">
                        Sorularınız ve destek talepleriniz için bize her zaman ulaşabilirsiniz.
                    </p>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6 pt-4">
                        <a
                            href={`mailto:${pricing.supportEmail}`}
                            className="inline-flex items-center gap-3 px-6 py-3.5 rounded-xl bg-gray-800/60 border border-gray-700/60 text-white hover:border-orange-500/50 transition"
                        >
                            <Mail className="w-5 h-5 text-orange-400" />
                            <span className="font-medium text-sm">{pricing.supportEmail}</span>
                        </a>

                        {pricing.supportPhone && (
                            <a
                                href={`tel:${pricing.supportPhone}`}
                                className="inline-flex items-center gap-3 px-6 py-3.5 rounded-xl bg-gray-800/60 border border-gray-700/60 text-white hover:border-orange-500/50 transition"
                            >
                                <Phone className="w-5 h-5 text-orange-400" />
                                <span className="font-medium text-sm">{pricing.supportPhone}</span>
                            </a>
                        )}
                    </div>
                </div>
            </section>

            {/* 8. Alt Bilgi (Footer) */}
            <footer className="border-t border-gray-800 py-12 px-4 sm:px-6 lg:px-8 text-sm text-gray-400">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
                            <QrCode className="w-5 h-5 text-white" />
                        </div>
                        <span className="font-bold text-white text-base">QResto</span>
                        <span className="text-xs text-gray-500 ml-2">© 2026 QResto</span>
                    </div>

                    <div className="flex items-center gap-6 text-xs sm:text-sm">
                        <Link href="/legal/privacy" className="hover:text-orange-400 transition-colors">
                            Gizlilik Politikası
                        </Link>
                        <Link href="/legal/terms" className="hover:text-orange-400 transition-colors">
                            Kullanım Koşulları
                        </Link>
                        <Link href="/legal/kvkk" className="hover:text-orange-400 transition-colors">
                            KVKK Aydınlatma Metni
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
