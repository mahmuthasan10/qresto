'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/authStore';
import api from '@/lib/api';
import { getApiErrorMessage } from '@/lib/handleApiError';
import { QRCodeCanvas } from 'qrcode.react';
import toast from 'react-hot-toast';

export default function OnboardingPage() {
    const router = useRouter();
    const { role } = useAuthStore();
    const [step, setStep] = useState(1);

    // Step 1: Category + Item
    const [categoryName, setCategoryName] = useState('Sıcak İçecekler');
    const [itemName, setItemName] = useState('Türk Kahvesi');
    const [itemPrice, setItemPrice] = useState(60);
    const [itemDesc, setItemDesc] = useState('Geleneksel közde Türk kahvesi');
    const [step1Saving, setStep1Saving] = useState(false);

    // Step 2: Table
    const [tableNumber, setTableNumber] = useState(1);
    const [tableCapacity, setTableCapacity] = useState(4);
    const [createdTable, setCreatedTable] = useState<{ id: number; tableNumber: number; qrCode: string } | null>(null);
    const [step2Saving, setStep2Saving] = useState(false);

    // Step 3: Location
    const [latitude, setLatitude] = useState<number | null>(null);
    const [longitude, setLongitude] = useState<number | null>(null);
    const [locationRadius, setLocationRadius] = useState<number>(50);
    const [gettingLocation, setGettingLocation] = useState(false);
    const [step3Saving, setStep3Saving] = useState(false);

    // Step 4: Complete
    const qrCanvasRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // Fetch existing restaurant profile to prefill location if available
        api.get('/restaurant/profile')
            .then((res) => {
                const r = res.data.restaurant;
                if (r.latitude && r.longitude) {
                    setLatitude(r.latitude);
                    setLongitude(r.longitude);
                }
                if (r.locationRadius) {
                    setLocationRadius(r.locationRadius);
                }
            })
            .catch(() => {});
    }, []);

    const dismissAndGoDashboard = () => {
        localStorage.setItem('onboarding-dismissed', 'true');
        router.push('/admin/dashboard');
    };

    // Step 1 Handler
    const handleStep1Submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!categoryName.trim() || !itemName.trim() || itemPrice <= 0) {
            toast.error('Lütfen kategori, ürün adı ve geçerli bir fiyat girin');
            return;
        }

        try {
            setStep1Saving(true);
            // 1. Create Category
            const catRes = await api.post('/categories', {
                name: categoryName.trim(),
            });
            const catId = catRes.data.category.id;

            // 2. Create MenuItem
            await api.post('/menu-items', {
                categoryId: catId,
                name: itemName.trim(),
                price: parseFloat(itemPrice.toString()),
                description: itemDesc.trim() || undefined,
            });

            toast.success('Kategori ve ilk ürününüz oluşturuldu!');
            setStep(2);
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Menü öğesi kaydedilemedi'));
        } finally {
            setStep1Saving(false);
        }
    };

    // Step 2 Handler
    const handleStep2Submit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setStep2Saving(true);
            const res = await api.post('/tables', {
                tableNumber: parseInt(tableNumber.toString()),
                capacity: parseInt(tableCapacity.toString()),
            });
            const table = res.data.table;
            setCreatedTable(table);
            toast.success('Masanız oluşturuldu!');
            setStep(3);
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Masa oluşturulamadı'));
        } finally {
            setStep2Saving(false);
        }
    };

    // Step 3 Location Handler
    const handleGetLocation = () => {
        if (!navigator.geolocation) {
            toast.error('Tarayıcınız konum özelliğini desteklemiyor');
            return;
        }
        setGettingLocation(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setLatitude(parseFloat(pos.coords.latitude.toFixed(6)));
                setLongitude(parseFloat(pos.coords.longitude.toFixed(6)));
                setGettingLocation(false);
                toast.success('Konumunuz başarıyla alındı!');
            },
            (err) => {
                setGettingLocation(false);
                toast.error('Konum alınamadı: ' + err.message);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleStep3Submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!latitude || !longitude) {
            toast.error('Lütfen "Konumumu Al" butonuna basarak konumunuzu belirleyin');
            return;
        }

        try {
            setStep3Saving(true);
            await api.patch('/restaurant/location', {
                latitude,
                longitude,
                locationRadius,
            });
            toast.success('Konum ayarlarınız kaydedildi!');
            setStep(4);
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, 'Konum kaydedilemedi'));
        } finally {
            setStep3Saving(false);
        }
    };

    const downloadQrPng = () => {
        if (!qrCanvasRef.current) return;
        const canvas = qrCanvasRef.current.querySelector('canvas');
        if (!canvas) return;

        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `masa-${createdTable?.tableNumber || 1}-qr.png`;
        link.click();
        toast.success('QR kod indirildi!');
    };

    if (role !== 'owner') {
        return (
            <div className="p-8 text-center text-gray-500">
                Kurulum sihirbazı yalnızca işletme sahibi içindir.
            </div>
        );
    }

    const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const menuUrl = createdTable ? `${appOrigin}/menu/${createdTable.qrCode}` : `${appOrigin}/menu/demo`;

    return (
        <div className="max-w-3xl mx-auto py-8 px-4 space-y-6">
            {/* Header with Skip Button */}
            <div className="flex items-center justify-between border-b pb-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Hoş Geldiniz! Hızlı Kurulum Sihirbazı</h1>
                    <p className="text-sm text-gray-500">
                        QResto ile restoranınızı dijitalleştirmek için 4 adımı tamamlayın.
                    </p>
                </div>
                <button
                    onClick={dismissAndGoDashboard}
                    className="text-sm text-gray-500 hover:text-orange-600 font-medium px-3 py-1.5 rounded-lg border border-gray-200 hover:border-orange-300 transition"
                >
                    Panele Git →
                </button>
            </div>

            {/* Stepper Progress */}
            <div className="grid grid-cols-4 gap-2 text-center text-xs font-medium">
                <div className={`p-2 rounded-lg border ${step === 1 ? 'border-orange-500 bg-orange-50 text-orange-700' : step > 1 ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-200 text-gray-400'}`}>
                    1. Menü & Ürün
                </div>
                <div className={`p-2 rounded-lg border ${step === 2 ? 'border-orange-500 bg-orange-50 text-orange-700' : step > 2 ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-200 text-gray-400'}`}>
                    2. Masa & QR
                </div>
                <div className={`p-2 rounded-lg border ${step === 3 ? 'border-orange-500 bg-orange-50 text-orange-700' : step > 3 ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-200 text-gray-400'}`}>
                    3. Konum & Mesafe
                </div>
                <div className={`p-2 rounded-lg border ${step === 4 ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-400'}`}>
                    4. Tamamlandı
                </div>
            </div>

            {/* Step 1: Category + Item */}
            {step === 1 && (
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-5">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Adım 1: İlk Kategori ve Ürününüzü Ekleyin</h2>
                        <p className="text-sm text-gray-500">
                            Müşterilerinizin menünüzde göreceği ilk kategoriyi ve bir ürünü belirleyin.
                        </p>
                    </div>

                    <form onSubmit={handleStep1Submit} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Kategori Adı
                            </label>
                            <input
                                type="text"
                                required
                                value={categoryName}
                                onChange={(e) => setCategoryName(e.target.value)}
                                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none text-sm"
                                placeholder="Örn: Sıcak İçecekler, Ana Yemekler..."
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Ürün Adı
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={itemName}
                                    onChange={(e) => setItemName(e.target.value)}
                                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none text-sm"
                                    placeholder="Örn: Türk Kahvesi"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Fiyat (TL)
                                </label>
                                <input
                                    type="number"
                                    step="0.5"
                                    min="1"
                                    required
                                    value={itemPrice}
                                    onChange={(e) => setItemPrice(parseFloat(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none text-sm"
                                    placeholder="60"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Ürün Açıklaması (Opsiyonel)
                            </label>
                            <input
                                type="text"
                                value={itemDesc}
                                onChange={(e) => setItemDesc(e.target.value)}
                                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none text-sm"
                                placeholder="Geleneksel lezzet..."
                            />
                        </div>

                        <div className="pt-4 flex justify-end">
                            <button
                                type="submit"
                                disabled={step1Saving}
                                className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-50"
                            >
                                {step1Saving ? 'Kaydediliyor...' : 'Devam Et →'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Step 2: Table */}
            {step === 2 && (
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-5">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Adım 2: İlk Masanızı Oluşturun</h2>
                        <p className="text-sm text-gray-500">
                            Masaya özel benzersiz bir QR kod üretilecek ve müşterileriniz bu kodu okutarak sipariş verecektir.
                        </p>
                    </div>

                    <form onSubmit={handleStep2Submit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Masa Numarası
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    value={tableNumber}
                                    onChange={(e) => setTableNumber(parseInt(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Kişi Kapasitesi
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    required
                                    value={tableCapacity}
                                    onChange={(e) => setTableCapacity(parseInt(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none text-sm"
                                />
                            </div>
                        </div>

                        <div className="pt-4 flex justify-between items-center">
                            <button
                                type="button"
                                onClick={() => setStep(1)}
                                className="text-sm text-gray-500 hover:text-gray-700"
                            >
                                ← Geri
                            </button>
                            <button
                                type="submit"
                                disabled={step2Saving}
                                className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-50"
                            >
                                {step2Saving ? 'Oluşturuluyor...' : 'Masa Oluştur & Devam Et →'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Step 3: Location */}
            {step === 3 && (
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-5">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900">Adım 3: İşletme Konumu ve Güvenlik Yarıçapı</h2>
                        <p className="text-sm text-gray-500">
                            Müşterilerin restoranda olduğunu doğrulamak için konum belirleyin. Restoran dışından gelen siparişler engellenir.
                        </p>
                    </div>

                    <form onSubmit={handleStep3Submit} className="space-y-4">
                        <div className="p-4 bg-orange-50/60 rounded-xl border border-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <p className="text-sm font-medium text-gray-800">
                                    {latitude && longitude
                                        ? `Konum: ${latitude}, ${longitude}`
                                        : 'Henüz konum alınmadı'}
                                </p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Restoranınızda iken &quot;Konumumu Al&quot; butonuna basınız.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleGetLocation}
                                disabled={gettingLocation}
                                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium rounded-lg whitespace-nowrap transition disabled:opacity-50"
                            >
                                {gettingLocation ? 'Alınıyor...' : '📍 Konumumu Al'}
                            </button>
                        </div>

                        <div>
                            <div className="flex items-center justify-between text-sm font-medium text-gray-700 mb-1">
                                <label>İzin Verilen Sipariş Yarıçapı: <span className="text-orange-600 font-bold">{locationRadius} metre</span></label>
                                <span className="text-xs text-gray-400">30 - 200 m</span>
                            </div>
                            <input
                                type="range"
                                min={30}
                                max={200}
                                step={5}
                                value={locationRadius}
                                onChange={(e) => setLocationRadius(parseInt(e.target.value))}
                                className="w-full accent-orange-600 cursor-pointer"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                                Müşterinin bu mesafe içerisinde olması gerekir. Varsayılan 50 metredir.
                            </p>
                        </div>

                        <div className="pt-4 flex justify-between items-center">
                            <button
                                type="button"
                                onClick={() => setStep(2)}
                                className="text-sm text-gray-500 hover:text-gray-700"
                            >
                                ← Geri
                            </button>
                            <button
                                type="submit"
                                disabled={step3Saving || !latitude || !longitude}
                                className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-50"
                            >
                                {step3Saving ? 'Kaydediliyor...' : 'Kaydet ve Tamamla →'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Step 4: Finished */}
            {step === 4 && (
                <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100 text-center space-y-6">
                    <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-3xl mx-auto">
                        ✓
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-gray-900">Tebrikler! Kurulum Tamamlandı 🎉</h2>
                        <p className="text-sm text-gray-500 mt-1">
                            Restoranınız ilk menü öğesi, masası ve konum doğrulamasıyla sipariş almaya hazır!
                        </p>
                    </div>

                    {/* QR Preview Card */}
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 max-w-sm mx-auto flex flex-col items-center gap-3">
                        <div ref={qrCanvasRef} className="bg-white p-3 rounded-lg shadow-sm">
                            <QRCodeCanvas
                                value={menuUrl}
                                size={180}
                                level="H"
                            />
                        </div>
                        <div className="text-center">
                            <p className="text-sm font-bold text-gray-800">
                                Masa {createdTable?.tableNumber || 1} QR Kodu
                            </p>
                            <p className="text-xs text-gray-500 break-all mt-0.5">
                                {menuUrl}
                            </p>
                        </div>
                        <button
                            onClick={downloadQrPng}
                            className="px-4 py-1.5 bg-gray-900 hover:bg-black text-white text-xs font-medium rounded-lg transition"
                        >
                            ⬇ Masa QR&apos;ını İndir (PNG)
                        </button>
                    </div>

                    <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
                        <a
                            href={menuUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full sm:w-auto px-6 py-2.5 border border-gray-300 hover:border-gray-400 text-gray-700 text-sm font-medium rounded-lg transition text-center"
                        >
                            📱 Menüyü Önizle
                        </a>
                        <button
                            onClick={dismissAndGoDashboard}
                            className="w-full sm:w-auto px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-lg shadow-md transition"
                        >
                            🚀 Yönetim Paneline Git
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
