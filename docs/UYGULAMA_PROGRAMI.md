# QResto Uygulama Programı

Bu belge, başka bir yapay zekanın kodu değiştirmeden önce okuyup sırayla uygulayacağı tek kaynaktır. Yeni özellik uydurma. Burada yazılmayan ekranı, tabloyu veya endpoint’i ekleme. Mevcut çalışan akışı silip baştan yazma; belirtilen dosyaları genişlet.

Ürün çok kiracılıdır. Birden fazla işletme aynı siteyi kullanır. Her işletmenin menüsü, masası, siparişi, oturumu ve personeli yalnızca o işletmeye aittir. Platform operatörü tüm işletmeleri görür. Müşteri hesap açmaz; masadaki QR ile o işletmenin menüsüne girer.

Stack sabittir: Next.js App Router + TypeScript + Tailwind + Zustand (frontend), Express + Prisma + PostgreSQL + Redis + Socket.io (backend). Yeni framework ekleme.

---

## 1. Dört yüzey

| Yüzey | Kim girer | URL | Amaç |
|---|---|---|---|
| Pazar sitesi | İşletme adayı | `/` | Ürünü anlatır, fiyatı gösterir, kayıt ve girişe götürür |
| İşletme paneli | Restoran sahibi ve personel | `/admin/*` | Tek işletmenin günlük işi |
| Platform paneli | QResto operatörü | `/platform/*` | Yönetici paneli: bize ödenen ücret, işletme istatistiği, harita, ayarlar |
| Müşteri sitesi | Masadaki müşteri | `/menu/[qrCode]` | Menü, sepet, sipariş, takip |

Müşteri `/admin` veya `/platform` göremez. İşletme personeli başka işletmenin verisini göremez. Platform token’ı işletme API’lerine işletme kimliği gibi kullanılamaz.

---

## 2. Mevcut durum — yeniden yazma

Aşağıdakiler duruyor. Dokunma, sadece bölüm 4’teki hataları kapat ve bölüm 5–8’i bunların üstüne ekle.

Backend mount’lar `backend/src/index.js` içindedir:

- `POST /api/v1/auth/register|login|refresh-token|logout|forgot-password|reset-password`
- `GET|PUT|PATCH /api/v1/restaurant/profile|location|settings|stats`
- CRUD `/api/v1/categories`, `/api/v1/menu-items`, `/api/v1/tables`
- `GET|PATCH /api/v1/orders` (iptal zaten `PATCH /:id/cancel`)
- `POST|GET|PATCH|DELETE /api/v1/sessions`
- Public: `/api/v1/public/menu/:tableQR`, `POST /orders`, `GET /orders/:orderNumber`
- `/api/v1/treats`, `/api/v1/analytics`
- Socket.io `io.use` JWT veya session token ister; `join_restaurant` yalnızca kendi `restaurantId` odasına izin verir

Frontend işletme sayfaları:

- `/admin/login`, `/admin/register`, `/admin/forgot-password`, `/admin/reset-password`
- Korumalı: `dashboard`, `menu`, `tables`, `orders`, `kitchen`, `treats`, `analytics`, `settings`
- Kabuk: `frontend/src/components/admin/AdminLayout.tsx` + `AuthGuard.tsx`
- Kimlik: `frontend/src/stores/authStore.ts` — şu an restoran satırının kendisi kullanıcıdır (`email` + `passwordHash` `Restaurant` modelindedir)

Müşteri: `frontend/src/app/menu/[qrCode]/page.tsx` ve `components/menu/*`, sepet `cartStore.ts`, takip `app/order/[orderNumber]/page.tsx`.

Pazar: `frontend/src/app/page.tsx` (landing), `/demo`.

Şema: `backend/prisma/schema.prisma`. Kiracı anahtarı her iş tablosunda `restaurantId`’dir. `Treat` istisnadır; restoran, masa üzerinden dolaylıdır. Bunu bölüm 4’te düzelt.

`Ölçekleme.md` içindeki şu maddeler kodda kapanmıştır, tekrar yapma: public debug route’ları yok, Socket auth var, `calculateDistance` `backend/src/utils/geo.js` içinde, sipariş iptali PATCH, sipariş numarası Redis `INCR` (`backend/src/utils/orderNumber.js`), `Session.extensionCount` var, accuracy tavanı 100 m.

---

## 3. Kiracı kuralları

Her işletme API handler’ı `req.restaurantId` kullanır. Bu değer yalnızca `backend/src/middleware/authenticate.js` içinden gelir. Body, query veya path’teki `restaurantId`’ye güvenme.

Zorunlu kontroller:

1. Okuma ve yazma `where: { id, restaurantId: req.restaurantId }`. `findUnique({ where: { id } })` sonra “sahibi mi” bakmak yasak; önce sahip filtresi, yoksa 404.
2. Menü kalemi, kategori, masa ve oturum aynı `restaurantId`’ye ait değilse sipariş ve ikram oluşturma 400.
3. Socket odası adı `restaurant_${restaurantId}`. Müşteri soketi yalnızca kendi oturumunun restoranına katılır. Personel soketi yalnızca JWT’deki restorana katılır.
4. Public menü ve sipariş, QR veya `sessionToken` ile restoranı çözer. İstemci `restaurantId` gönderemez.
5. Platform endpoint’leri ayrı middleware kullanır (`authenticatePlatform`). İşletme JWT’si platform route’una 403 verir.
6. `Restaurant.isActive === false` veya `subscriptionExpiresAt` geçmişse: işletme paneli 403 “hesap askıda”, public sipariş 403 “bu restoran hizmet vermiyor”, mevcut açık siparişler mutfakta tamamlanabilir (yeni sipariş alınmaz).
7. Liste cevaplarında başka işletmenin adı, e-postası, cirosu veya siparişi bulunmaz. Platform listesi hariç.

Plan limitleri paket satırından okunur (`backend/src/services/planLimits.js`, `assertWithinPlan(restaurant, resource)`). Sabit `trial` / `starter` / `pro` tablosu yok. Limit aşımında 402 ve `{ error, code: "PLAN_LIMIT", resource, limit }`.

Kayıtlı işletmenin aktif aboneliği yoksa en düşük `sortOrder` aktif paketin limitleri geçerli olur ve `createdAt + 14 gün` dolunca hesap aboneliksiz sayılır (kural 6). Mevcut `subscriptionPlan` değeri `basic`, `starter` veya `trial` ise Basic pakete, `pro` ise Pro pakete bağlanır. `subscriptionExpiresAt` null ise 14 gün yaz.

---

## 4. Önce kapatılacak hatalar

Sıra bozulmaz. Özellik eklemeden bu liste biter.

### 4.1 Production’da konumsuz oturum açılıyor

`backend/src/controllers/session.controller.js` `start`: enlem/boylam yoksa ve `NODE_ENV !== 'development'` ise oturum oluşturma. 400 dön: `{ error: "Konum gerekli" }`. Development’ta konum atlanabilir.

Aynı kural `backend/src/controllers/public.controller.js` `createOrder`: production’da `latitude` ve `longitude` yoksa veya menzil dışındaysa 403. Development’ta konum kontrolünü atla.

`verifyLocationDistance` çağrısını değiştirme. Accuracy tavanı 100 m kalsın.

### 4.2 İkram başka işletmeye ait masayı güncelleyebiliyor

`treat.controller.js` `updateStatus`: treat’i çekerken `fromTable.restaurantId === req.restaurantId` değilse 404. `getAllTreats` zaten restoran filtresi kullanıyorsa koru; kullanmıyorsa `fromTable: { restaurantId: req.restaurantId }` ekle.

`getActiveTables`: `req.query.restaurantId` kabul etme. Oturum token’ından restoranı çöz (`sessionToken` query). Token yoksa veya oturum başka restorana aitse 403.

### 4.3 Treat tablosunda restaurantId yok

`Treat` modeline `restaurantId Int` ekle, `Restaurant` ilişkisi, `onDelete: Cascade`, index `[restaurantId, status, createdAt]`. Mevcut satırlar için migration SQL: `fromTable.restaurantId` kopyala. Yeni kayıtlarda gönderen masanın restoranını yaz. Gönderen ve alan masa farklı restorandaysa 400.

### 4.4 Sipariş numarası Redis düşünce çakışıyor

`backend/src/utils/orderNumber.js` fallback’inde `count + 1` kalsın ama oluşturma tarafı unique ihlalinde (Prisma `P2002`) en fazla 3 kez yeniden denesin. Sayaç üretimi ve insert aynı fonksiyonun sorumluluğunda kalsın; controller’da ikinci bir sayaç yazma.

### 4.5 Bildirim zili sahte

`AdminLayout.tsx` satır 158–162: her zaman yanan kırmızı nokta kaldır. Bölüm 6.8 bitene kadar zil butonunu render etme.

### 4.6 Kayıt şifresi

`frontend/src/app/admin/register/page.tsx` ve backend register Joi/şeması: şifre en az 8 karakter, bir harf ve bir rakam. Hata metni Türkçe.

### 4.7 İkram siparişi mutfağa düşmezse

Onay akışı `treat.controller.js` içinde `new_order` emit ediyor. Mutfak sayfası bu eventi dinlemiyorsa dinlesin (`frontend/src/stores/kitchenStore.ts` veya `app/admin/(protected)/kitchen/page.tsx` — hangisi sipariş listesini tutuyorsa). İkram siparişi `customerNotes` “İKRAM” ile başlıyorsa kartta “İkram” rozeti göster. Ayrı sipariş tipi icat etme.

Bu yedi madde dışında “temizlik” refactor’u yapma.

---

## 5. Veri modeli ekleri

`schema.prisma` içine ekle. `Restaurant.email` ve `Restaurant.passwordHash` kolonlarını silme. İlk sürümde sahip girişi bu kolonlarla çalışmaya devam eder. Personel tablosu ikinci giriş yoludur.

```prisma
model PlatformAdmin {
  id           Int      @id @default(autoincrement())
  email        String   @unique @db.VarChar(255)
  passwordHash String   @map("password_hash") @db.VarChar(255)
  name         String   @db.VarChar(100)
  createdAt    DateTime @default(now()) @map("created_at")
  @@map("platform_admins")
}

model Staff {
  id           Int      @id @default(autoincrement())
  restaurantId Int      @map("restaurant_id")
  name         String   @db.VarChar(100)
  email        String   @db.VarChar(255)
  passwordHash String   @map("password_hash") @db.VarChar(255)
  role         String   @db.VarChar(20) // owner | manager | waiter | kitchen
  isActive     Boolean  @default(true) @map("is_active")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")
  restaurant   Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  @@unique([restaurantId, email])
  @@index([email])
  @@map("staff")
}

model AuditLog {
  id           Int      @id @default(autoincrement())
  actorType    String   @map("actor_type") @db.VarChar(20) // platform | staff | restaurant
  actorId      Int      @map("actor_id")
  restaurantId Int?     @map("restaurant_id")
  action       String   @db.VarChar(80)
  metadata     Json?
  createdAt    DateTime @default(now()) @map("created_at")
  @@index([restaurantId, createdAt])
  @@map("audit_logs")
}
```

`Restaurant` ilişkisine `staff Staff[]` ekle.

JWT payload:

- İşletme sahibi (eski login): `{ type: "restaurant", restaurantId, role: "owner" }`
- Personel: `{ type: "staff", restaurantId, staffId, role }`
- Platform: `{ type: "platform", platformAdminId }` — `restaurantId` yok

`authenticate.js`: `type === "platform"` ise 401. `type === "staff"` ise personel `isActive` ve restoran `isActive` kontrolü. `req.role` set et.

Rol kapısı `requireRole(...roles)` middleware. Sahip her işletme route’una girer.

| Route grubu | owner | manager | waiter | kitchen |
|---|---|---|---|---|
| Ayarlar, personel, plan | evet | hayır | hayır | hayır |
| Menü, masa, analitik | evet | evet | hayır | hayır |
| Sipariş durum, ikram onay | evet | evet | evet | evet |
| Mutfak ekranı | evet | evet | hayır | evet |

Garson sipariş durumunu değiştirebilir; menü fiyatını değiştiremez.

Migration sonrası seed yok. Platform admin’i elle oluştur: `node backend/create_platform_admin.js` (yeni script, e-posta ve şifre argv). Script’i repoya koy, şifreyi repoya yazma.

---

## 6. İşletme paneli

Görünüm mevcut kabukta kalır: koyu sidebar (`gray-900`), aktif öğe `orange-500`, içerik `bg-gray-100`, üst bar beyaz. Yeni sayfalar `frontend/src/app/admin/(protected)/` altında, `AdminLayout` menüsüne eklenir.

Menü sırası: Özet, Menü, Masalar, Siparişler, Mutfak, İkramlar, Analitik, Ayarlar. Personel ayrı menü değildir; sahip ayarlar içindeki Personel sekmesindedir. `/admin/staff` açılırsa `/admin/settings?tab=staff` adresine yönlenir. Mutfak rolü yalnızca Mutfak ve Siparişler görür. Garson Siparişler ve İkramlar görür. Yönetici Ayarlar hariç hepsini görür. Sahip hepsini görür. Gizlenen route’a URL ile girilirse `AuthGuard` içinde rol kontrolü 403 sayfası basar (`/admin/forbidden`), API’ye istek atma.

### 6.1 Özet `/admin/dashboard`

Mevcut dört kart kalsın: bugünkü sipariş, bugünkü ciro (TRY, `tr-TR`), aktif masa, ortalama sepet. Altında bugünün açık siparişleri (pending, confirmed, preparing, ready). Satır: sipariş no, masa, durum rozeti, tutar, saat, ilk iki ürün adı. Satıra tıklayınca `/admin/orders?id=` açılır.

Canlı: soket `new_order` listeye başa ekler ve kartları artırır; `order_status_updated` terminal durumda satırı listeden çıkarır. Bağlantı kopuksa 20 saniyede bir `GET /orders/active` ve `GET /restaurant/stats`.

Boş durum: “Bugün henüz sipariş yok” ve Masalar sayfasına link.

Üstte ince şerit, yalnız sahip görür: plan adı, bitiş tarihi, masa kullanımı `3/15`. Trial’da 3 günden az kaldıysa turuncu uyarı.

### 6.2 Menü `/admin/menu`

Mevcut kategori ve ürün CRUD kalsın. Ekle:

- Kategori sırası sürükle-bırak yoksa yukarı/aşağı buton; `PATCH /categories/reorder` zaten var.
- Ürün satırında stok anahtarı `PATCH /menu-items/:id/toggle-availability`.
- Öne çıkan anahtarı `toggle-featured`.
- Fiyat zorunlu, 0’dan büyük, en fazla 2 ondalık. Para birimi sabit TRY; alan ekleme.
- Görsel Cloudinary; mevcut `ImageUpload` kullan.
- Plan limiti aşıldığında oluşturma butonu disabled ve 402 mesajı toast.

Silinen ürünün geçmiş sipariş satırı durur (`OrderItem.menuItemId` SetNull). Silmeden önce onay: “Geçmiş siparişlerde ürün adı kalır.”

### 6.3 Masalar `/admin/tables`

Mevcut CRUD ve QR yenileme kalsın. Ekle:

- “QR indir” tek masa: PNG, içerik `{NEXT_PUBLIC_APP_URL}/menu/{qrCode}`.
- “Tüm QR’ları indir”: aynı restoranın aktif masaları, zip. Üretim istemcide `qrcode` paketi ile; yoksa ekle. Sunucuda QR üretme.
- Masa pasifse public menü 403 (backend zaten `table.isActive` bakıyor; UI’da pasif rozeti göster).
- Kapasite opsiyonel pozitif tam sayı.

### 6.4 Siparişler `/admin/orders`

Filtre: durum, masa no, bugün / 7 gün / 30 gün. Sayfalama 20. Varsayılan sıralama `createdAt desc`.

Detay çekmece: kalemler, not, ödeme yöntemi (`cash` | `card_at_table`), zaman çizgisi (oluştu, onay, hazırlanıyor, hazır, tamam, iptal).

Durum geçişleri yalnızca ileri:

`pending → confirmed → preparing → ready → completed`

`pending|confirmed|preparing → cancelled` neden zorunlu (en az 3 karakter). `completed` ve `cancelled` değişmez. Geri alma yok.

İptal `PATCH /orders/:id/cancel` `{ cancellationReason }`. Diğer geçişler `PATCH /orders/:id/status` `{ status }`. Backend geçersiz geçişi 409 yapar. Frontend’de geçersiz butonu gösterme.

### 6.5 Mutfak `/admin/kitchen`

Üç kolon: Yeni (`pending`), Hazırlanıyor (`confirmed`+`preparing`), Hazır (`ready`). Kart: masa, sipariş no, kalemler, not, bekleyen dakika. İkram rozeti bölüm 4.7.

Butonlar: Yeni → “Kabul” (`confirmed`), Hazırlanıyor → “Hazır” (`ready`), Hazır → “Teslim” (`completed`). İptal bu ekranda yok.

Yeni siparişte kısa bip. `AudioContext` yalnızca kullanıcı “Sesi aç” dedikten sonra. iOS kısıtı yüzünden sayfa açılışında ses çalma.

Tam ekran: sidebar gizli, yalnızca bu sayfa. Çıkış linki durur.

### 6.6 İkramlar `/admin/treats`

Liste: gönderen masa, alan masa, ürün, not, durum (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`). Onay ve red yalnız `PENDING`. Onay bölüm 4.3 ve 4.7 kurallarına uyar; tutar 0 sipariş mutfağa düşer.

### 6.7 Analitik `/admin/analytics`

İşletme cirosu ve sipariş adedi. “Bize ödenen” burada yok. Grafik kütüphanesi yok; CSS çubuk.

Pencere paketin `analyticsScope` değeridir. API aralığı buna keser, 402 dönmez, yanıtta `clamped: true` ve `scope` vardır.

| Kapsam | Ekranda |
|---|---|
| `daily` | Yalnız bugün. Ay seçici ve tarih aralığı yok. Saatlik çubuk (00–23) ve bugünün kartları: sipariş, ciro, ortalama sepet. |
| `last_30_days` | Son 30 günün günlük çubuğu. Tarih aralığı seçilebilir; başlangıç bugünden 30 günden eski olamaz. Ay seçici yok. |
| `all` | Ay seçici (yıl + ay) veya özel tarih aralığı. Ay seçilince o ayın günleri, aralık birden fazla ayı kapsayınca aylık çubuk. Altta aynı aralığın gün gün tablosu. |

Üstte kapsam etiketi: “Paketiniz: yalnız bugün” / “Paketiniz: son 30 gün” / “Paketiniz: tüm kayıtlar”. En çok satan 10 ürün tablo, aynı pencereye kesilir. Mevcut endpoint’lere `from` ve `to` query ekle: `/analytics/summary`, `/daily`, `/top-items`, `/status-distribution`.

### 6.8 Personel — ayarlar sekmesi

Ayrı sayfa yok. Yalnız sahip, Ayarlar → Personel. Liste, ekle, pasifleştir. Rol select: yönetici, garson, mutfak. İkinci sahip oluşturulamaz. E-posta o restoran içinde tekil. Başka restoranda aynı e-posta serbest (kiracılar ayrı).

API:

- `GET /api/v1/staff`
- `POST /api/v1/staff` `{ name, email, password, role }`
- `PATCH /api/v1/staff/:id` `{ name, role, isActive }`
- `DELETE` yok. Pasifleştir.

Şifre yanıtta dönmez. Oluşturma audit: `staff.created`.

Giriş aynı `POST /api/v1/auth/login`. Önce `Restaurant.email`, yoksa `Staff.email`. Personel e-postasını global tekil yap: `Staff.email @unique`. Restoran e-postası ile çakışırsa 409.

### 6.9 Ayarlar `/admin/settings`

Sekmeler: Genel, Konum, Oturum, Görünüm, Personel, Abonelik, Güvenlik. Sahip dışı 403. Personel bölüm 6.8. Abonelik sekmesi paket seçer, aylık veya yıllık dönem seçer, dekont yükler (bölüm 7.5).

Genel sekmesine çalışma saatleri ekle. `themeSettings` içine gömme. `Restaurant` üzerine `openingHours Json?` ekle. Şekil: `{ "mon": [{"open":"09:00","close":"23:00"}], ... , "sun": [] }`. Boş gün kapalı. Doğrulama: `HH:mm`, open < close, günde en fazla 2 aralık. Public menü kapalı saatte siparişi reddetmez. Saat bilgisi menü başlığında “Şu an kapalı” rozeti içindir. Sipariş engeli yalnız `isActive` ve abonelik.

Görünüm sekmesi: sahip üç rengi kendisi seçer. Hazır palet listesi yok. Alanlar `themeSettings` içinde:

- `primaryColor` — ana renk (buton, fiyat, seçili kategori)
- `secondaryColor` — ikinci renk (başlık şeridi, kart kenarı)
- `accentColor` — vurgu (rozet, indirim, ikram)

Her alan `<input type="color">` artı `#RRGGBB` metin kutusu. Geçersiz hex kaydedilmez. Varsayılanlar boşsa müşteri sitesi `#f97316`, `#1f2937`, `#ef4444` kullanır. Kayıt `PUT /api/v1/restaurant/profile` içindeki mevcut `themeSettings` ile gider; yeni endpoint açma. Sekmede üç renkli mini önizleme çubuğu göster: buton, şerit, rozet.

Güvenlik sekmesi mevcut şifre değiştirme kalsın. Sahip şifresi `Restaurant.passwordHash` günceller.

### 6.10 Üst bar

Restoran adı. Rol etiketi (Sahip, Yönetici, Garson, Mutfak). Çıkış. Zil yok (bölüm 4.5).

---

## 7. Platform paneli — yönetici paneli

Bu panel işletme paneli değildir. QResto operatörü buradan işletmeleri, bize ödenen parayı ve işletme istatistiklerini izler. Müşteri siparişini buradan onaylamaz, mutfak ekranı yoktur.

Yeni kabuk `frontend/src/app/platform/(protected)/layout.tsx`. Sidebar metni “QResto Yönetim”. Zemin `slate-950`, kart `slate-900`, vurgu indigo. İşletme paneli ile bileşen paylaşma: kopyalama kabul, ortak store yok.

Menü: Özet, İşletmeler, Abonelikler, Harita, Kayıtlar, Ayarlar.

Giriş: `/platform/login`. `POST /api/v1/platform/login` `{ email, password }` → `{ accessToken, admin: { id, email, name } }`. Refresh yok; süre 8 saat. Ayrı Zustand `usePlatformAuthStore`, persist key `platform-auth`. İşletme token’ı ile karışmasın: header yine `Authorization: Bearer`, backend `type` ile ayırır.

Para ikiye ayrılır. Karıştırma:

- **Bize ödenen:** abonelik bedeli. İleride sanal POS komisyonu aynı kasaya eklenir. Platform özetindeki tutar budur.
- **İşletme cirosu:** o restoranın kendi sipariş toplamı. Yalnız işletme detayında görünür. Platform özetine yazılmaz.

Sanal POS bu turda bağlanmaz. `PlatformFee.source` alanı `subscription` ve `pos_commission` değerlerini kabul eder. `pos_commission` satırı oluşturan kod yazma. Arayüzde komisyon kartı “Yakında” rozetiyle 0 TL durur.

### 7.0 Ücret kaydı

```prisma
model SubscriptionPackage {
  id             Int      @id @default(autoincrement())
  name           String   @db.VarChar(80)
  slug           String   @unique @db.VarChar(80)
  monthlyPrice   Decimal  @map("monthly_price") @db.Decimal(10, 2)
  yearlyPrice    Decimal  @map("yearly_price") @db.Decimal(10, 2)
  maxTables      Int      @map("max_tables")
  maxMenuItems   Int      @map("max_menu_items")
  maxStaff       Int      @map("max_staff")
  analyticsScope String   @default("daily") @map("analytics_scope") @db.VarChar(20) // daily | last_30_days | all
  sortOrder      Int      @default(0) @map("sort_order")
  isActive       Boolean  @default(true) @map("is_active")
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")
  restaurants    Restaurant[]
  subscriptions  RestaurantSubscription[]
  @@map("subscription_packages")
}

model RestaurantSubscription {
  id           Int       @id @default(autoincrement())
  restaurantId Int       @map("restaurant_id")
  packageId    Int       @map("package_id")
  billingCycle String    @map("billing_cycle") @db.VarChar(10) // monthly | yearly
  status       String    @default("pending") @db.VarChar(20) // pending | active | passive
  amount       Decimal   @db.Decimal(10, 2)
  receiptUrl   String?   @map("receipt_url") @db.VarChar(500)
  periodStart  DateTime? @map("period_start")
  periodEnd    DateTime? @map("period_end")
  reviewedAt   DateTime? @map("reviewed_at")
  rejectReason String?   @map("reject_reason") @db.VarChar(255)
  createdAt    DateTime  @default(now()) @map("created_at")
  restaurant   Restaurant          @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  package      SubscriptionPackage @relation(fields: [packageId], references: [id])
  @@index([status, createdAt])
  @@index([restaurantId, status])
  @@map("restaurant_subscriptions")
}

model PlatformFee {
  id            Int       @id @default(autoincrement())
  restaurantId  Int       @map("restaurant_id")
  amount        Decimal   @db.Decimal(10, 2)
  source        String    @db.VarChar(30) // subscription | pos_commission
  periodStart   DateTime  @map("period_start")
  periodEnd     DateTime  @map("period_end")
  paidAt        DateTime  @map("paid_at")
  note          String?   @db.VarChar(255)
  createdAt     DateTime  @default(now()) @map("created_at")
  restaurant    Restaurant @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  @@index([paidAt])
  @@index([restaurantId, paidAt])
  @@map("platform_fees")
}

model PlatformSetting {
  id                Int      @id @default(1)
  supportEmail      String   @default("destek@qresto.app") @map("support_email") @db.VarChar(255)
  supportPhone      String?  @map("support_phone") @db.VarChar(30)
  posCommissionRate Decimal? @map("pos_commission_rate") @db.Decimal(5, 2)
  updatedAt         DateTime @updatedAt @map("updated_at")
  @@map("platform_settings")
}
```

`Restaurant` üzerine `packageId Int?` ekle. Eski `subscriptionPlan` kolonu durur, limit okumaz. `posCommissionRate` null kalır.

Migration seed, üç paket, `isActive: true`:

| Ad | Aylık | Yıllık | Masa | Ürün | Personel | İstatistik | Sıra |
|---|---|---|---|---|---|---|---|
| Basic | 299.99 | 2699.99 | 5 | 30 | 2 | `daily` | 1 |
| Medium | 499.99 | 4499.99 | 15 | 80 | 5 | `last_30_days` | 2 |
| Pro | 699.99 | 5999.99 | 60 | 400 | 25 | `all` | 3 |

Fiyat ve limitler seed’den sonra Abonelikler ekranından değişir. Koda gömme.

### 7.1 `/platform` özet

Bugünkü tüm siparişler kartı yok. Tüm işletmelerin sipariş listesi yok. Canlı sipariş akışı yok.

“Bu ay” ve “Geçen ay” yazısı yok. Üstte üç kart: Toplam bize ödenen, Aktif işletme / toplam işletme, 7 gün içinde süresi dolacak işletme. Sanal POS komisyonu kartı 0 TL, rozet “Yakında”.

İstatistik bloğu “Aylık tahsilat” başlığıyla durur. Kontrol iki moddadır, aynı anda biri açıktır:

- Ay: yıl ve ay seçici. Grafik o ayın günleridir.
- Aralık: başlangıç ve bitiş tarihi. Aralık tek aydaysa grafik günlük, birden fazla aydaysa grafik aylıktır.

Grafik CSS çubuk, değer bize ödenen abonelik tutarıdır. Alt tablo aynı penceredeki tahsilat satırlarıdır: işletme, paket, tutar, dönem, ödeme tarihi. Boş tablo: “Bu aralıkta tahsilat yok.”

Plan dağılımı çubuğu paket adına göredir. Son 8 kayıt: ad, paket, tarih, detay linki.

### 7.2 `/platform/restaurants`

Arama ad veya e-posta. Filtre: durum (aktif, askıda, süresi dolmuş), plan. Satır: ad, şehir veya adresin ilk satırı, plan, abonelik bitişi, son tahsilat tutarı, aktif mi. Satırda sipariş adedi yok.

Detay `/platform/restaurants/[id]` iki sekme: İstatistik, Ayarlar.

**İstatistik.** Operatör paketin kapsamına takılmaz; tüm geçmiş seçilebilir. Kontrol özet ile aynıdır: ay veya tarih aralığı. “Bu ay / geçen ay” yazılmaz. Kartlar: sipariş adedi, işletme cirosu, ortalama sepet, iptal oranı. İşletme cirosu, bize ödenen ile aynı satırda durmaz. Grafik sipariş adedi ve ciro için iki CSS çubuk. En çok satan 5 ürün. Durum dağılımı. Altta son 20 sipariş: numara, masa, durum, tutar, tarih. Sipariş durumu buradan değiştirilemez.

**Ayarlar.** Üç blok:

1. Abonelik: aktif paket seçici (paket listesinden), bitiş tarihi, işletme aktif/pasif. Pasifleştirme nedeni zorunlu. Audit `restaurant.suspended` / `restaurant.activated`. Paket değişince menü silinmez. Limit üstündeyse mevcut kayıt durur; yeni masa, ürün, personel 402.
2. Tahsilat: tutar, dönem başı, dönem sonu, ödeme tarihi, not. `POST /api/v1/platform/restaurants/:id/fees` kaynak her zaman `subscription`. Kayıt audit `fee.recorded`. Listede bu işletmenin son tahsilatları.
3. Personel: salt okunur ad, e-posta, rol, aktif mi. Platform personel eklemez ve şifre görmez. Satırda “Pasifleştir” vardır; audit `staff.deactivated_by_platform`. Çalışma saatleri ve üç tema rengi aynı sekmede salt okunur.

### 7.3 `/platform/map`

Kayıtlı restoranlar haritada. Kütüphane `leaflet` ve `react-leaflet`, karo OpenStreetMap `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`. Google haritası ve Mapbox token’ı yok. Bu paket çifti bu programdaki tek ek frontend bağımlılığıdır.

İşaret: `latitude` ve `longitude` dolu her restoran. Tıklanınca ad, plan, aktiflik, “İşletmeye git”. Filtre özetle aynı: arama, plan, durum. Filtre değişince işaretler ve alttaki liste birlikte güncellenir. Koordinatı olmayanlar haritada yok; haritanın altında “Konumu olmayan işletmeler” listesi, satır işletme detayına gider. Türkiye dışına taşan tek nokta varsa harita tüm işaretlere sığar; hepsi Türkiye’deyse sınır kabaca 36–42 enlem, 26–45 boylam.

### 7.4 `/platform/audit`

Son 200 `AuditLog`. Filtre `restaurantId` opsiyonel. Başlık menüde “Kayıtlar”.

### 7.5 `/platform/subscriptions`

Sayfa başlığı “Abonelikler”, alt başlık “İşletmelere sunulacak abonelik paketlerini yönetin.” Sağ üst mavi buton “+ Paket Ekle”. Zemin açık gri, kartlar beyaz, bu sayfa slate kabuğun içinde açık tema kullanır.

Üst sıra paket kartları, `sortOrder` artan. Kart: paket adı, yeşil rozet “N abone” (status `active` sayısı), `₺aylık · ₺yıllık`, üç ikon: görüntüle, düzenle, sil. Silme, abone sayısı 0 değilse kapalıdır; toast “Bu pakette abone var.” Abone 0 ise paket silinir.

Paket formu (ekle ve düzenle aynı alanlar):

- Ad
- Aylık fiyat, yıllık fiyat (0’dan büyük, 2 ondalık)
- Masa limiti, menü ürün limiti, personel limiti (pozitif tam sayı)
- İstatistik kapsamı, üç seçenek: Yalnız bugün (`daily`), Son 30 gün (`last_30_days`), Tüm kayıtlar (`all`)
- Sıra, aktif anahtarı

Görüntüle çekmecesi: bu alanlar salt okunur ve aktif abone listesi (işletme adı, dönem, bitiş).

Alt blok başlığı “Tüm Abonelikler”. Segment: Bekleyen (n), Aktif (n), Pasif (n). Satır: işletme, paket, aylık veya yıllık, tutar, dekont linki, tarih.

- Bekleyen boşsa: “Bekleyen dekont yok.”
- Bekleyen satırda Onayla ve Reddet. Onay, aboneliği `active` yapar, `Restaurant.packageId` ve `subscriptionExpiresAt` yazar, `PlatformFee` ekler, audit `subscription.approved`. Red, `passive` yapar, neden zorunlu, audit `subscription.rejected`.
- Aktif satırda Pasifleştir. Pasif boşsa “Pasif abonelik yok.”

İşletme bu dekontu Ayarlar → Abonelik’ten yükler: paket, aylık veya yıllık, dekont görseli (Cloudinary). Kayıt `pending` olur. İkinci bekleyen kayıt varken yenisi 409.

### 7.6 `/platform/settings`

- Operatör adı ve e-posta salt okunur.
- Şifre değiştir: mevcut şifre, yeni şifre (bölüm 4.6 kuralı). `PATCH /api/v1/platform/me/password`.
- Destek e-postası ve telefon. Pazar sitesi telefonu env yerine bu kayıttan okur. Telefon boşsa pazar sayfasında satır gizlenir.
- Paket fiyatı bu sayfada yok. Fiyat Abonelikler’dedir.
- Sanal POS oranı alanı görünür, disabled, alt metin “Sanal POS bağlanınca komisyon buradan açılır.” Kayıt göndermez.

Platform menü, sipariş durumu veya müşteri konumu düzenlemez. “İşletme adına gir” yok.

API öneki `/api/v1/platform`, login hariç `authenticatePlatform`:

- `POST /login`
- `GET /stats?month=YYYY-MM` veya `GET /stats?from=&to=` — toplam bize ödenen, işletme sayıları, paket dağılımı, seçili pencerenin çubuk serisi ve tahsilat satırları. `month` ile `from` birlikte gelirse 400. Sipariş adedi döndürme. “Bu ay / geçen ay” alanı yok.
- `GET /restaurants?q=&packageId=&status=&page=`
- `GET /restaurants/:id`
- `GET /restaurants/:id/stats?month=` veya `?from=&to=` — işletme cirosu, kapsam kesmesi yok
- `PATCH /restaurants/:id` `{ isActive, packageId, subscriptionExpiresAt, suspendReason }`
- `GET /restaurants/:id/fees`
- `POST /restaurants/:id/fees` `{ amount, periodStart, periodEnd, paidAt, note }`
- `GET /restaurants/:id/staff`
- `PATCH /restaurants/:id/staff/:staffId` `{ isActive: false }`
- `GET /packages`
- `POST /packages`
- `PATCH /packages/:id`
- `DELETE /packages/:id`
- `GET /subscriptions?status=pending|active|passive&page=`
- `PATCH /subscriptions/:id` `{ status, rejectReason }`
- `GET /map`
- `GET /audit?restaurantId=&page=`
- `GET /settings`
- `PATCH /settings`
- `PATCH /me/password`

İşletme, kendi dekontu için `POST /api/v1/restaurant/subscription` `{ packageId, billingCycle, receiptUrl }`. Sahip. `GET /api/v1/restaurant/subscription` son kaydı döner.

`GET /api/v1/public/pricing` kimliksiz: `{ packages: [{ name, monthlyPrice, yearlyPrice, maxTables, maxMenuItems, maxStaff, analyticsScope }], supportEmail, supportPhone }`. Yalnız `isActive` paketler, `sortOrder` artan.

---

## 8. Pazar sitesi — işletmenin girdiği yer

Dosya: `frontend/src/app/page.tsx`. Koyu zemin ve turuncu vurgu kalsın. Bölümler bu sırada:

1. Üst bar: Özellikler, Nasıl çalışır, Fiyat, SSS, İletişim, Giriş (`/admin/login`), Ücretsiz başla (`/admin/register`).
2. Kahraman: başlık “Restoranınızı dijitalleştirin”, alt metin QR sipariş + mutfak ekranı. Birincil buton kayıt, ikincil `/demo`.
3. Özellikler (mevcut altı kart). “50 m” ifadesini “İşletmenin belirlediği mesafe” yap. Sabit 50 m vaadi yanlış; yarıçap ayardan gelir.
4. Nasıl çalışır, üç adım: kayıt, menü ve masa QR, müşteri okutur mutfak görür.
5. Fiyat: `public/pricing` paketleri kadar kolon. Her kolonda ad, aylık fiyat, yıllık fiyat, masa, ürün, personel, istatistik kapsamı (Bugün / Son 30 gün / Tüm kayıtlar). İstek başarısızsa Basic, Medium ve Pro seed fiyatlarını göster. Ödeme alma. Butonlar `/admin/register` gider. Fatura ve sanal POS bu programda yok.

6. SSS, beş soru: birden fazla şube (her şube ayrı işletme hesabı), müşteri uygulaması (yok, tarayıcı), garson hesabı (personel), konum kapalı müşteri (sipariş veremez), veri silme (ayarlarda hesap kapatma talebi metni, otomatik silme yok).
7. İletişim: mailto `destek@qresto.app` ve telefon satırı env `NEXT_PUBLIC_SUPPORT_PHONE` boşsa gizle. Form backend’i yok; form koyma.
8. Alt bilgi: `/legal/privacy`, `/legal/terms`, `/legal/kvkk`.

Mobil: üst menü hamburger. 375 px genişlikte taşma yok.

Kayıt `/admin/register` mevcut formu korur. Başarıda `/admin/dashboard` yerine `/admin/onboarding`.

### 8.1 Kurulum sihirbazı `/admin/onboarding`

Yalnız sahip, dört adım, atlanabilir (sağ üst “Panele git”):

1. En az bir kategori + bir ürün. Mevcut menü API.
2. En az bir masa. QR önizleme.
3. Konum: “Konumumu al” mevcut register’daki geolocation. Yarıçap 30–200 m, varsayılan 50.
4. Bitti: panel linki, menü linki, masa QR indirme.

Adım durumu `localStorage` `onboarding-dismissed`. Sunucuya sihirbaz tablosu ekleme. Dashboard’da sihirbaz bitmemiş ve dismiss yoksa ince banner.

---

## 9. Müşteri sitesi

Hesap, e-posta ve şifre yok. Kimlik `sessionToken`, `localStorage` anahtarı `session:{qrCode}`.

Akış:

1. `/menu/[qrCode]` açılır.
2. Konum izni. Production’da red veya timeout: tam ekran “Sipariş için konum gerekli”, menü listesi yine görünsün, sepete ekle ve siparişi tamamla disabled. Development’ta konum olmadan oturum açılabilir (bölüm 4.1).
3. `POST /api/v1/sessions/start` `{ qrCode, latitude, longitude, accuracy, deviceInfo }`.
4. Menü `GET /api/v1/public/menu/:tableQR`. Kategoriler yatay, ürünler kart. Stokta olmayan görünür, “Tükendi”, sepete girmez.
5. Sepet bottom sheet (`components/menu/InlineCheckoutSheet.tsx` varsa onu kullan). Ayrı `/cart` sayfası deep link olarak kalsın; ana akış sheet.
6. Ödeme: `cash` veya `card_at_table`. Online ödeme yok.
7. `POST /api/v1/public/orders`. Başarıda sepet temizlenir, `/order/[orderNumber]?token=` yönlenir. Takip sorgusu `sessionToken` query ister. Token’sız `GET /orders/:orderNumber` başka masanın siparişini döndürmesin: yanıtta müşteri notu ve kalemler ancak token o siparişin oturumuna aitse gelsin; değilse 404. Bu kontrol `public.controller.js getOrderStatus` içine eklenir.
8. Takip sayfası durumları Türkçe: Alındı, Onaylandı, Hazırlanıyor, Hazır, Teslim edildi, İptal. Soket koparsa 15 saniyede bir aynı GET.
9. Oturum bitince sheet: “Süre doldu, QR’ı yeniden okutun.” Sepeti silme; yeni oturum aynı `qrCode` ise sepet kalsın (`cartStore.ensureTable`).

İkram: müşteri başka masaya ürün ikram eder. Hedef masalar `GET /api/v1/treats/active-tables?sessionToken=`. Bölüm 4.2’deki query kuralı. Kendi masası listede yok.

Tema: `themeSettings` içindeki üç renk müşteri sitesini boyar. `primaryColor` sepete ekle butonu, fiyat ve seçili kategori. `secondaryColor` üst şerit ve kart çerçevesi. `accentColor` stok, ikram ve durum rozeti. Üçü de dolu değilse `#f97316`, `#1f2937`, `#ef4444`. İşletme paneli bu renkleri kullanmaz; panel turuncu kabukta kalır.

Çalışma saati dışındaysa başlıkta “Şu an kapalı” (bölüm 6.9). Sipariş butonu açık kalır.

Dil: arayüz Türkçe. Üründe `nameEn` doluysa sağ üst “EN” ile İngilizce ad ve açıklama. İkinci dil dosyası ekleme.

PWA: mevcut `manifest.json` ve `public/sw.js` kalsın. Yeni offline sipariş kuyruğu yok. Çevrimdışıysa `/offline`.

---

## 10. API sözleşmesi özeti

Başarı gövdeleri mevcut şekli bozmaz. Yeni hatalar:

| HTTP | code | Ne zaman |
|---|---|---|
| 400 | — | Validasyon, konum eksik (prod oturum) |
| 401 | — | Token yok/geçersiz |
| 402 | PLAN_LIMIT | Limit |
| 403 | — | Rol, askı, menzil dışı, pasif masa |
| 404 | — | Başka kiracının kaydı dahil bulunamadı |
| 409 | — | Durum geçişi veya e-posta çakışması |

Tüm yeni JSON `{ error: string, code?: string }`.

Sipariş oluşturma gövdesi mevcut alanları korur: `sessionToken`, `items[{menuItemId, quantity, notes}]`, `paymentMethod`, `customerNotes`, `latitude`, `longitude`, `accuracy`.

---

## 11. Uygulama sırası

1. Bölüm 4 hataları. Her madde için mevcut Jest varsa ona ekle; yoksa `backend/tests/` altına tek dosya `tenant-guards.test.js`: konumsuz prod oturum 400, başka restoran treat 404, public sipariş status token’sız detay vermez.
2. Prisma migration: `Treat.restaurantId`, `openingHours`, `PlatformAdmin`, `Staff`, `AuditLog`, `SubscriptionPackage`, `RestaurantSubscription`, `Restaurant.packageId`, `PlatformFee`, `PlatformSetting` (tek satır, id 1, destek e-postası). Seed üç paket bölüm 7.0 tablosu. `npx prisma migrate dev --name tenant_staff_platform`.
3. `authenticate.js` payload tipleri, `requireRole`, `planLimits.js`, platform route dosyası `backend/src/routes/platform.routes.js`, staff route `backend/src/routes/staff.routes.js`. `index.js` mount.
4. Platform UI bölüm 7: aylık özet grafiği, abonelik paketleri, dekont listesi, işletme istatistiği, harita, ayarlar.
5. İşletme paneli bölüm 6 (ayarlar içinde personel, üç renk, rol menüsü, sipariş geçişleri, mutfak ikram rozeti, onboarding).
6. Pazar bölüm 8 metin ve fiyat.
7. Müşteri bölüm 9 konum kapalı hali ve sipariş takip token’ı.
8. `frontend` `npm run lint` ve `backend` mevcut Jest. Cypress varsa `admin.cy.ts` login’i kırma; yeni E2E yazma.

Dosya dışı markdown üretme. Bu belgeden başka plan dosyası açma.

---

## 12. Bitti sayılması

- İki test restoranı aynı anda menü ve sipariş tutar; A’nın token’ı ile B’nin masası 404.
- Platform pasifleştirince A public sipariş alamaz, B alır.
- Basic pakette 6. masa 402. Medium analitiğinde 31. gün gelmez. Pro analitiğinde ay ve tarih aralığı çalışır.
- Garson menü fiyatı değiştiremez (API 403 ve menü linki yok).
- Mutfak ikram onayından sonra ikram kartını görür.
- Production benzeri `NODE_ENV=production` ile konumsuz `sessions/start` 400.
- Kayıt → onboarding → en az bir ürün ve bir masa → panelde o masa QR’ı `{APP_URL}/menu/{qr}` açar.
- Pazar fiyat kolonları `public/pricing` paketleriyle aynı adı ve fiyatı gösterir.
- Platform özetinde “Bu ay”, “Geçen ay” ve “bugün tüm siparişler” yazısı yoktur. Tahsilat grafiği seçilen aya veya tarih aralığına göredir. Tutar bize ödenendir.
- Abonelikler sayfasında paket kartı, abone rozeti, aylık ve yıllık fiyat, ekle, düzenle, sil vardır. Altta Bekleyen, Aktif, Pasif sekmeleri vardır. Bekleyen boşsa “Bekleyen dekont yok.” yazar.
- Paket formunda personel limiti ve istatistik kapsamı (bugün / son 30 gün / tüm kayıtlar) seçilir. Kayıt, işletme analitiğini hemen keser.
- İşletme detayında 30 günlük işletme cirosu ile o işletmenin tahsilatı ayrı bloklardadır.
- Haritada konumlu restoranlar filtreyle azalır; konumsuzlar alttaki listededir.
- Sahip üç renk seçer; o restoranın menü sayfası bu üç rengi kullanır. Başka restoranın menüsü değişmez.
- Personel işletme panelinde yalnız Ayarlar sekmesindedir. Platform aynı personeli işletme ayarlarından görür ve pasifleştirebilir.
- Zil ikonu yok.
- Sanal POS tahsilatı, impersonation, şube hiyerarşisi, çoklu para birimi yok.
