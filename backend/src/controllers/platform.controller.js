const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Joi = require('joi');
const prisma = require('../config/database');

// POST /api/v1/platform/login
exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'E-posta ve şifre gereklidir' });
        }

        const admin = await prisma.platformAdmin.findUnique({
            where: { email }
        });

        if (!admin) {
            return res.status(401).json({ error: 'Geçersiz e-posta veya şifre' });
        }

        const isMatch = await bcrypt.compare(password, admin.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Geçersiz e-posta veya şifre' });
        }

        const accessToken = jwt.sign(
            { type: 'platform', platformAdminId: admin.id },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        res.json({
            accessToken,
            admin: {
                id: admin.id,
                email: admin.email,
                name: admin.name
            }
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/stats?month=YYYY-MM veya ?from=&to=
exports.getStats = async (req, res, next) => {
    try {
        const { month, from, to } = req.query;

        // month ile from/to birlikte gelirse 400 (Bölüm 7 kuralı)
        if (month && (from || to)) {
            return res.status(400).json({ error: 'month ve from/to birlikte kullanılamaz' });
        }

        const now = new Date();
        let startDate, endDate;
        let isDaily = true;

        if (month) {
            const [y, m] = month.split('-').map(Number);
            if (!y || !m || m < 1 || m > 12) {
                return res.status(400).json({ error: 'Geçersiz month formatı (YYYY-MM olmalıdır)' });
            }
            startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
            endDate = new Date(y, m, 0, 23, 59, 59, 999);
            isDaily = true;
        } else if (from && to) {
            startDate = new Date(from);
            endDate = new Date(to);
            endDate.setHours(23, 59, 59, 999);
            if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
                return res.status(400).json({ error: 'Geçersiz from/to formatı (YYYY-MM-DD olmalıdır)' });
            }
            // 31 günden uzunsa aylık çubuk
            const diffDays = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24));
            isDaily = diffDays <= 31;
        } else {
            // Varsayılan: Mevcut ay
            startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
            isDaily = true;
        }

        // 1. Üst kartlar: Toplam bize ödenen, Aktif / toplam, 7 gün içinde süresi dolacak, POS komisyonu
        const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

        const [allFeesSum, totalRestaurants, activeRestaurants, expiringIn7Days] = await Promise.all([
            prisma.platformFee.aggregate({
                _sum: { amount: true }
            }),
            prisma.restaurant.count(),
            prisma.restaurant.count({ where: { isActive: true } }),
            prisma.restaurant.count({
                where: {
                    isActive: true,
                    subscriptionExpiresAt: {
                        gte: now,
                        lte: in7Days
                    }
                }
            })
        ]);

        const paidTotal = Number(allFeesSum._sum.amount || 0);

        // 2. Seçili dönemdeki PlatformFee kayıtları
        const periodFees = await prisma.platformFee.findMany({
            where: {
                paidAt: {
                    gte: startDate,
                    lte: endDate
                }
            },
            include: {
                restaurant: {
                    select: {
                        id: true,
                        name: true,
                        package: { select: { name: true } }
                    }
                }
            },
            orderBy: { paidAt: 'desc' }
        });

        // 3. CSS Çubuk Serisi (Günlük veya Aylık)
        const chartSeries = [];
        if (isDaily) {
            // startDate'den endDate'e kadar her gün
            const current = new Date(startDate);
            while (current <= endDate) {
                const dayStr = current.toISOString().slice(0, 10);
                const dayStart = new Date(current.getFullYear(), current.getMonth(), current.getDate(), 0, 0, 0, 0);
                const dayEnd = new Date(current.getFullYear(), current.getMonth(), current.getDate(), 23, 59, 59, 999);

                const dayTotal = periodFees
                    .filter(f => f.paidAt >= dayStart && f.paidAt <= dayEnd)
                    .reduce((sum, f) => sum + Number(f.amount), 0);

                chartSeries.push({
                    key: dayStr,
                    label: String(current.getDate()).padStart(2, '0'),
                    amount: Math.round(dayTotal * 100) / 100
                });

                current.setDate(current.getDate() + 1);
            }
        } else {
            // Aylık çubuklar
            const monthNames = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
            const current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
            while (current <= endDate) {
                const monthKey = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`;
                const mStart = new Date(current.getFullYear(), current.getMonth(), 1, 0, 0, 0, 0);
                const mEnd = new Date(current.getFullYear(), current.getMonth() + 1, 0, 23, 59, 59, 999);

                const mTotal = periodFees
                    .filter(f => f.paidAt >= mStart && f.paidAt <= mEnd)
                    .reduce((sum, f) => sum + Number(f.amount), 0);

                chartSeries.push({
                    key: monthKey,
                    label: `${monthNames[current.getMonth()]} ${current.getFullYear().toString().slice(-2)}`,
                    amount: Math.round(mTotal * 100) / 100
                });

                current.setMonth(current.getMonth() + 1);
            }
        }

        // 4. Paket dağılımı
        const packages = await prisma.subscriptionPackage.findMany({
            select: { id: true, name: true }
        });

        const restaurants = await prisma.restaurant.findMany({
            select: {
                id: true,
                packageId: true,
                package: { select: { name: true } },
                isActive: true,
                subscriptionExpiresAt: true
            }
        });

        const planDistribution = { expired: 0 };
        packages.forEach(p => {
            planDistribution[p.name] = 0;
        });

        restaurants.forEach(r => {
            const isExpired = r.subscriptionExpiresAt && new Date(r.subscriptionExpiresAt) < now;
            if (!r.isActive || isExpired) {
                planDistribution.expired++;
            } else if (r.package?.name && planDistribution[r.package.name] !== undefined) {
                planDistribution[r.package.name]++;
            } else {
                // Varsayılan basic
                const firstPkg = packages[0]?.name;
                if (firstPkg && planDistribution[firstPkg] !== undefined) {
                    planDistribution[firstPkg]++;
                }
            }
        });

        // 5. Son 8 kayıt
        const recentRegistrations = await prisma.restaurant.findMany({
            select: {
                id: true,
                name: true,
                email: true,
                createdAt: true,
                isActive: true,
                package: { select: { name: true } }
            },
            orderBy: { createdAt: 'desc' },
            take: 8
        });

        // 6. Dönem içi tahsilat satırları (Alt tablo)
        const recentFees = periodFees.map(f => ({
            id: f.id,
            restaurantId: f.restaurant?.id,
            restaurantName: f.restaurant?.name || 'Bilinmiyor',
            packageName: f.restaurant?.package?.name || 'Standart',
            amount: Number(f.amount),
            periodStart: f.periodStart,
            periodEnd: f.periodEnd,
            paidAt: f.paidAt,
            note: f.note
        }));

        res.json({
            paidTotal,
            totalRestaurants,
            activeRestaurants,
            expiringIn7Days,
            posCommission: 0,
            posCommissionBadge: 'Yakında',
            selectedPeriod: {
                startDate,
                endDate,
                isDaily,
                totalPaidInPeriod: Math.round(periodFees.reduce((s, f) => s + Number(f.amount), 0) * 100) / 100
            },
            chartSeries,
            planDistribution,
            recentRegistrations: recentRegistrations.map(r => ({
                id: r.id,
                name: r.name,
                email: r.email,
                packageName: r.package?.name || 'Basic',
                createdAt: r.createdAt,
                isActive: r.isActive
            })),
            recentFees
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/restaurants
exports.getRestaurants = async (req, res, next) => {
    try {
        const { q, packageId, plan, status, page = 1, limit = 20 } = req.query;
        const pageNum = parseInt(page) || 1;
        const limitNum = Math.min(parseInt(limit) || 20, 100);
        const skip = (pageNum - 1) * limitNum;

        const where = {};
        if (q) {
            where.OR = [
                { name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } }
            ];
        }
        if (packageId) {
            where.packageId = parseInt(packageId);
        } else if (plan) {
            where.package = { slug: plan };
        }

        const now = new Date();
        if (status === 'active') {
            where.isActive = true;
            where.OR = [
                { subscriptionExpiresAt: null },
                { subscriptionExpiresAt: { gte: now } }
            ];
        } else if (status === 'suspended') {
            where.isActive = false;
        } else if (status === 'expired') {
            where.subscriptionExpiresAt = { lt: now };
        }

        const [total, items] = await Promise.all([
            prisma.restaurant.count({ where }),
            prisma.restaurant.findMany({
                where,
                skip,
                take: limitNum,
                orderBy: { createdAt: 'desc' },
                include: {
                    package: {
                        select: { id: true, name: true, slug: true }
                    },
                    platformFees: {
                        take: 1,
                        orderBy: { paidAt: 'desc' },
                        select: { amount: true }
                    }
                }
            })
        ]);

        const formatted = items.map(r => ({
            id: r.id,
            name: r.name,
            slug: r.slug,
            email: r.email,
            phone: r.phone,
            address: r.address ? r.address.split('\n')[0] : null,
            subscriptionPlan: r.package?.name || r.subscriptionPlan,
            package: r.package,
            subscriptionExpiresAt: r.subscriptionExpiresAt,
            isActive: r.isActive,
            createdAt: r.createdAt,
            lastFeeAmount: r.platformFees?.[0] ? Number(r.platformFees[0].amount) : null
        }));

        res.json({
            total,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum),
            restaurants: formatted
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/restaurants/:id
exports.getRestaurantById = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const restaurant = await prisma.restaurant.findUnique({
            where: { id },
            include: {
                package: true,
                platformFees: {
                    take: 5,
                    orderBy: { paidAt: 'desc' }
                },
                _count: {
                    select: {
                        tables: true,
                        menuItems: true,
                        orders: true,
                        staff: true
                    }
                }
            }
        });

        if (!restaurant) {
            return res.status(404).json({ error: 'Restoran bulunamadı' });
        }

        res.json({
            restaurant: {
                id: restaurant.id,
                name: restaurant.name,
                slug: restaurant.slug,
                email: restaurant.email,
                phone: restaurant.phone,
                address: restaurant.address,
                latitude: Number(restaurant.latitude),
                longitude: Number(restaurant.longitude),
                locationRadius: restaurant.locationRadius,
                sessionTimeout: restaurant.sessionTimeout,
                logoUrl: restaurant.logoUrl,
                themeSettings: restaurant.themeSettings,
                openingHours: restaurant.openingHours,
                subscriptionPlan: restaurant.package?.name || restaurant.subscriptionPlan,
                package: restaurant.package,
                subscriptionExpiresAt: restaurant.subscriptionExpiresAt,
                isActive: restaurant.isActive,
                createdAt: restaurant.createdAt,
                counts: restaurant._count,
                recentFees: restaurant.platformFees.map(f => ({
                    id: f.id,
                    amount: Number(f.amount),
                    paidAt: f.paidAt,
                    periodStart: f.periodStart,
                    periodEnd: f.periodEnd,
                    note: f.note
                }))
            }
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/restaurants/:id/stats?month= veya ?from=&to=
exports.getRestaurantStats = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { month, from, to, range } = req.query;

        const restaurant = await prisma.restaurant.findUnique({
            where: { id },
            select: { id: true, name: true }
        });
        if (!restaurant) {
            return res.status(404).json({ error: 'Restoran bulunamadı' });
        }

        const now = new Date();
        let startDate, endDate;
        let isDaily = true;

        if (month) {
            const [y, m] = month.split('-').map(Number);
            startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
            endDate = new Date(y, m, 0, 23, 59, 59, 999);
            isDaily = true;
        } else if (from && to) {
            startDate = new Date(from);
            endDate = new Date(to);
            endDate.setHours(23, 59, 59, 999);
            const diffDays = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24));
            isDaily = diffDays <= 31;
        } else {
            // Varsayılan: range parametresi (7, 30, 90) veya 30 gün
            const days = parseInt(range) || 30;
            startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
            endDate = now;
            isDaily = days <= 31;
        }

        const orders = await prisma.order.findMany({
            where: {
                restaurantId: id,
                createdAt: {
                    gte: startDate,
                    lte: endDate
                }
            },
            include: {
                orderItems: {
                    select: {
                        itemName: true,
                        quantity: true,
                        subtotal: true
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        const totalOrders = orders.length;
        const completedOrders = orders.filter(o => o.status === 'completed');
        const cancelledOrders = orders.filter(o => o.status === 'cancelled');
        const otherOrders = orders.filter(o => !['completed', 'cancelled'].includes(o.status));

        const revenue = completedOrders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
        const averageBasket = completedOrders.length > 0 ? revenue / completedOrders.length : 0;
        const cancellationRate = totalOrders > 0 ? (cancelledOrders.length / totalOrders) * 100 : 0;

        // Daily / Monthly Stats for CSS bars
        const chartMap = {};
        if (isDaily) {
            const cur = new Date(startDate);
            while (cur <= endDate) {
                const k = cur.toISOString().slice(0, 10);
                chartMap[k] = { label: String(cur.getDate()).padStart(2, '0'), revenue: 0, orderCount: 0 };
                cur.setDate(cur.getDate() + 1);
            }
            completedOrders.forEach(o => {
                const k = o.createdAt.toISOString().slice(0, 10);
                if (chartMap[k]) {
                    chartMap[k].revenue += Number(o.totalAmount);
                    chartMap[k].orderCount += 1;
                }
            });
        } else {
            const cur = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
            const monthNames = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
            while (cur <= endDate) {
                const k = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
                chartMap[k] = {
                    label: `${monthNames[cur.getMonth()]} ${cur.getFullYear().toString().slice(-2)}`,
                    revenue: 0,
                    orderCount: 0
                };
                cur.setMonth(cur.getMonth() + 1);
            }
            completedOrders.forEach(o => {
                const k = `${o.createdAt.getFullYear()}-${String(o.createdAt.getMonth() + 1).padStart(2, '0')}`;
                if (chartMap[k]) {
                    chartMap[k].revenue += Number(o.totalAmount);
                    chartMap[k].orderCount += 1;
                }
            });
        }

        const dailyStats = Object.keys(chartMap).map(k => ({
            date: k,
            label: chartMap[k].label,
            revenue: Math.round(chartMap[k].revenue * 100) / 100,
            orderCount: chartMap[k].orderCount
        }));

        // Top 5 Items
        const itemMap = {};
        completedOrders.forEach(o => {
            o.orderItems.forEach(item => {
                if (!itemMap[item.itemName]) {
                    itemMap[item.itemName] = { name: item.itemName, count: 0, total: 0 };
                }
                itemMap[item.itemName].count += item.quantity;
                itemMap[item.itemName].total += Number(item.subtotal);
            });
        });

        const top5Items = Object.values(itemMap)
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);

        // Recent 20 orders (Read-only)
        const recentOrders = orders.slice(0, 20).map(o => ({
            id: o.id,
            orderNumber: o.orderNumber,
            tableNumber: o.tableNumber,
            status: o.status,
            totalAmount: Number(o.totalAmount),
            createdAt: o.createdAt
        }));

        res.json({
            revenue: Math.round(revenue * 100) / 100,
            orderCount: totalOrders,
            averageBasket: Math.round(averageBasket * 100) / 100,
            cancellationRate: Math.round(cancellationRate * 10) / 10,
            statusDistribution: {
                completed: completedOrders.length,
                cancelled: cancelledOrders.length,
                other: otherOrders.length
            },
            dailyStats,
            top5Items,
            recentOrders
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/platform/restaurants/:id
exports.updateRestaurant = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { isActive, packageId, subscriptionPlan, subscriptionExpiresAt, suspendReason } = req.body;

        const current = await prisma.restaurant.findUnique({
            where: { id }
        });

        if (!current) {
            return res.status(404).json({ error: 'Restoran bulunamadı' });
        }

        const data = {};
        if (packageId !== undefined) {
            const parsedPkgId = parseInt(packageId);
            data.packageId = parsedPkgId;
            const targetPkg = await prisma.subscriptionPackage.findUnique({ where: { id: parsedPkgId } });
            if (targetPkg) {
                data.subscriptionPlan = targetPkg.slug;
            }
            // 30 gün geçerlilik süresi (o günden sonraki 30 gün)
            const now = new Date();
            const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
            data.subscriptionExpiresAt = periodEnd;

            // Eski aktif abonelikleri pasife alıp yeni paket için aktif abonelik oluştur
            await prisma.restaurantSubscription.updateMany({
                where: { restaurantId: id, status: 'active' },
                data: { status: 'passive', rejectReason: 'Plan yönetici tarafından değiştirildi' }
            });

            if (targetPkg) {
                await prisma.restaurantSubscription.create({
                    data: {
                        restaurantId: id,
                        packageId: parsedPkgId,
                        billingCycle: 'monthly',
                        status: 'active',
                        amount: targetPkg.monthlyPrice,
                        periodStart: now,
                        periodEnd: periodEnd,
                        reviewedAt: now
                    }
                });
            }
        }
        if (subscriptionPlan !== undefined && packageId === undefined) {
            data.subscriptionPlan = subscriptionPlan;
        }
        if (subscriptionExpiresAt !== undefined && packageId === undefined) {
            data.subscriptionExpiresAt = subscriptionExpiresAt ? new Date(subscriptionExpiresAt) : null;
        }

        let auditAction = null;
        let auditMetadata = {};

        if (isActive !== undefined) {
            data.isActive = Boolean(isActive);
            if (isActive === false && current.isActive === true) {
                if (!suspendReason || suspendReason.trim().length === 0) {
                    return res.status(400).json({ error: 'Pasifleştirme nedeni zorunludur' });
                }
                auditAction = 'restaurant.suspended';
                auditMetadata = { reason: suspendReason, adminId: req.platformAdminId };
            } else if (isActive === true && current.isActive === false) {
                auditAction = 'restaurant.activated';
                auditMetadata = { adminId: req.platformAdminId };
            }
        }

        const updated = await prisma.restaurant.update({
            where: { id },
            data,
            include: { package: true }
        });

        if (auditAction) {
            await prisma.auditLog.create({
                data: {
                    actorType: 'platform',
                    actorId: req.platformAdminId,
                    restaurantId: id,
                    action: auditAction,
                    metadata: auditMetadata
                }
            });
        }

        res.json({
            message: 'Restoran güncellendi',
            restaurant: updated
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/restaurants/:id/fees
exports.getRestaurantFees = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const fees = await prisma.platformFee.findMany({
            where: { restaurantId: id },
            orderBy: { paidAt: 'desc' }
        });

        res.json({
            fees: fees.map(f => ({
                id: f.id,
                amount: Number(f.amount),
                source: f.source,
                periodStart: f.periodStart,
                periodEnd: f.periodEnd,
                paidAt: f.paidAt,
                note: f.note
            }))
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/platform/restaurants/:id/fees
exports.createRestaurantFee = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { amount, periodStart, periodEnd, paidAt, note } = req.body;

        if (!amount || Number(amount) <= 0) {
            return res.status(400).json({ error: 'Geçerli bir tutar girin' });
        }
        if (!periodStart || !periodEnd || !paidAt) {
            return res.status(400).json({ error: 'Dönem ve ödeme tarihi zorunludur' });
        }

        const fee = await prisma.platformFee.create({
            data: {
                restaurantId: id,
                amount,
                source: 'subscription',
                periodStart: new Date(periodStart),
                periodEnd: new Date(periodEnd),
                paidAt: new Date(paidAt),
                note: note ? String(note).slice(0, 255) : null
            }
        });

        await prisma.auditLog.create({
            data: {
                actorType: 'platform',
                actorId: req.platformAdminId,
                restaurantId: id,
                action: 'fee.recorded',
                metadata: {
                    feeId: fee.id,
                    amount: Number(fee.amount),
                    periodStart,
                    periodEnd
                }
            }
        });

        res.status(201).json({
            message: 'Tahsilat kaydedildi',
            fee: {
                ...fee,
                amount: Number(fee.amount)
            }
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/restaurants/:id/staff
exports.getRestaurantStaff = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const staffList = await prisma.staff.findMany({
            where: { restaurantId: id },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
                createdAt: true
            },
            orderBy: { createdAt: 'desc' }
        });

        res.json({ staff: staffList });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/platform/restaurants/:id/staff/:staffId
exports.deactivateRestaurantStaff = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const staffId = parseInt(req.params.staffId);

        const staff = await prisma.staff.findFirst({
            where: { id: staffId, restaurantId: id }
        });

        if (!staff) {
            return res.status(404).json({ error: 'Personel bulunamadı' });
        }

        await prisma.staff.update({
            where: { id: staffId },
            data: { isActive: false }
        });

        await prisma.auditLog.create({
            data: {
                actorType: 'platform',
                actorId: req.platformAdminId,
                restaurantId: id,
                action: 'staff.deactivated_by_platform',
                metadata: { staffId, staffEmail: staff.email }
            }
        });

        res.json({ message: 'Personel pasifleştirildi' });
    } catch (error) {
        next(error);
    }
};

// ==================== PACKAGES ====================
// GET /api/v1/platform/packages
exports.getPackages = async (req, res, next) => {
    try {
        const packages = await prisma.subscriptionPackage.findMany({
            orderBy: { sortOrder: 'asc' },
            include: {
                _count: {
                    select: {
                        subscriptions: {
                            where: { status: 'active' }
                        },
                        restaurants: {
                            where: { isActive: true }
                        }
                    }
                }
            }
        });

        res.json({
            packages: packages.map(p => ({
                id: p.id,
                name: p.name,
                slug: p.slug,
                monthlyPrice: Number(p.monthlyPrice),
                yearlyPrice: Number(p.yearlyPrice),
                maxTables: p.maxTables,
                maxMenuItems: p.maxMenuItems,
                maxStaff: p.maxStaff,
                analyticsScope: p.analyticsScope,
                sortOrder: p.sortOrder,
                isActive: p.isActive,
                createdAt: p.createdAt,
                updatedAt: p.updatedAt,
                activeSubscribersCount: Math.max(p._count.subscriptions, p._count.restaurants)
            }))
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/platform/packages
exports.createPackage = async (req, res, next) => {
    try {
        const schema = Joi.object({
            name: Joi.string().max(80).required(),
            slug: Joi.string().max(80).optional(),
            monthlyPrice: Joi.number().positive().precision(2).required(),
            yearlyPrice: Joi.number().positive().precision(2).required(),
            maxTables: Joi.number().integer().positive().required(),
            maxMenuItems: Joi.number().integer().positive().required(),
            maxStaff: Joi.number().integer().positive().required(),
            analyticsScope: Joi.string().valid('daily', 'last_30_days', 'all').default('daily'),
            sortOrder: Joi.number().integer().default(0),
            isActive: Joi.boolean().default(true)
        });

        const { error, value } = schema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0]?.message });
        }

        const slug = value.slug || value.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');

        const existing = await prisma.subscriptionPackage.findUnique({
            where: { slug }
        });
        if (existing) {
            return res.status(409).json({ error: 'Bu paket kodu (slug) zaten kullanımda' });
        }

        const pkg = await prisma.subscriptionPackage.create({
            data: {
                ...value,
                slug
            }
        });

        res.status(201).json({
            message: 'Paket oluşturuldu',
            package: {
                ...pkg,
                monthlyPrice: Number(pkg.monthlyPrice),
                yearlyPrice: Number(pkg.yearlyPrice)
            }
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/platform/packages/:id
exports.updatePackage = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const schema = Joi.object({
            name: Joi.string().max(80).optional(),
            monthlyPrice: Joi.number().positive().precision(2).optional(),
            yearlyPrice: Joi.number().positive().precision(2).optional(),
            maxTables: Joi.number().integer().positive().optional(),
            maxMenuItems: Joi.number().integer().positive().optional(),
            maxStaff: Joi.number().integer().positive().optional(),
            analyticsScope: Joi.string().valid('daily', 'last_30_days', 'all').optional(),
            sortOrder: Joi.number().integer().optional(),
            isActive: Joi.boolean().optional()
        });

        const { error, value } = schema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0]?.message });
        }

        const pkg = await prisma.subscriptionPackage.update({
            where: { id },
            data: value
        });

        res.json({
            message: 'Paket güncellendi',
            package: {
                ...pkg,
                monthlyPrice: Number(pkg.monthlyPrice),
                yearlyPrice: Number(pkg.yearlyPrice)
            }
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/v1/platform/packages/:id
exports.deletePackage = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);

        const subscriberCount = await prisma.restaurant.count({
            where: { packageId: id }
        });

        const activeSubCount = await prisma.restaurantSubscription.count({
            where: { packageId: id, status: 'active' }
        });

        if (subscriberCount > 0 || activeSubCount > 0) {
            return res.status(400).json({ error: 'Bu pakette abone var.' });
        }

        await prisma.subscriptionPackage.delete({
            where: { id }
        });

        res.json({ message: 'Paket silindi' });
    } catch (error) {
        next(error);
    }
};

// ==================== SUBSCRIPTIONS (DEKONTLAR) ====================
// GET /api/v1/platform/subscriptions?status=pending|active|passive&page=
exports.getSubscriptions = async (req, res, next) => {
    try {
        const { status = 'pending', page = 1, limit = 20, packageId } = req.query;
        const pageNum = parseInt(page) || 1;
        const limitNum = Math.min(parseInt(limit) || 20, 100);
        const skip = (pageNum - 1) * limitNum;

        const where = {};
        if (status && ['pending', 'active', 'passive'].includes(status)) {
            where.status = status;
        }
        if (packageId) {
            where.packageId = parseInt(packageId);
        }

        const countsWhere = packageId ? { packageId: parseInt(packageId) } : {};

        const [countsPending, countsActive, countsPassive, total, items] = await Promise.all([
            prisma.restaurantSubscription.count({ where: { ...countsWhere, status: 'pending' } }),
            prisma.restaurantSubscription.count({ where: { ...countsWhere, status: 'active' } }),
            prisma.restaurantSubscription.count({ where: { ...countsWhere, status: 'passive' } }),
            prisma.restaurantSubscription.count({ where }),
            prisma.restaurantSubscription.findMany({
                where,
                skip,
                take: limitNum,
                orderBy: { createdAt: 'desc' },
                include: {
                    restaurant: {
                        select: { id: true, name: true, slug: true, email: true, phone: true }
                    },
                    package: {
                        select: { id: true, name: true, slug: true }
                    }
                }
            })
        ]);

        res.json({
            counts: {
                pending: countsPending,
                active: countsActive,
                passive: countsPassive
            },
            total,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum),
            subscriptions: items.map(s => ({
                id: s.id,
                restaurant: s.restaurant,
                package: s.package,
                billingCycle: s.billingCycle,
                status: s.status,
                amount: Number(s.amount),
                receiptUrl: s.receiptUrl,
                periodStart: s.periodStart,
                periodEnd: s.periodEnd,
                reviewedAt: s.reviewedAt,
                rejectReason: s.rejectReason,
                createdAt: s.createdAt
            }))
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/platform/subscriptions/:id
exports.updateSubscriptionStatus = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { status, rejectReason } = req.body;

        if (!status || !['active', 'passive'].includes(status)) {
            return res.status(400).json({ error: 'Geçersiz durum. (active veya passive olmalıdır)' });
        }

        const sub = await prisma.restaurantSubscription.findUnique({
            where: { id },
            include: { package: true, restaurant: true }
        });

        if (!sub) {
            return res.status(404).json({ error: 'Abonelik kaydı bulunamadı' });
        }

        const now = new Date();

        if (status === 'active') {
            // Dönem başlangıç ve bitiş
            const periodStart = now;
            const periodEnd = new Date(now);
            if (sub.billingCycle === 'yearly') {
                periodEnd.setFullYear(periodEnd.getFullYear() + 1);
            } else {
                periodEnd.setMonth(periodEnd.getMonth() + 1);
            }

            // 1. Abonelik güncelle
            const updatedSub = await prisma.restaurantSubscription.update({
                where: { id },
                data: {
                    status: 'active',
                    periodStart,
                    periodEnd,
                    reviewedAt: now,
                    rejectReason: null
                }
            });

            // 2. Restoran güncelle
            await prisma.restaurant.update({
                where: { id: sub.restaurantId },
                data: {
                    packageId: sub.packageId,
                    subscriptionPlan: sub.package.slug,
                    subscriptionExpiresAt: periodEnd,
                    isActive: true
                }
            });

            // 3. PlatformFee kaydet
            await prisma.platformFee.create({
                data: {
                    restaurantId: sub.restaurantId,
                    amount: sub.amount,
                    source: 'subscription',
                    periodStart,
                    periodEnd,
                    paidAt: now,
                    note: `${sub.package.name} (${sub.billingCycle === 'yearly' ? 'Yıllık' : 'Aylık'}) dekont onayı`
                }
            });

            // 4. Audit Log
            await prisma.auditLog.create({
                data: {
                    actorType: 'platform',
                    actorId: req.platformAdminId,
                    restaurantId: sub.restaurantId,
                    action: 'subscription.approved',
                    metadata: {
                        subscriptionId: sub.id,
                        packageId: sub.packageId,
                        amount: Number(sub.amount),
                        billingCycle: sub.billingCycle,
                        periodEnd
                    }
                }
            });

            return res.json({
                message: 'Abonelik onaylandı ve aktif edildi',
                subscription: updatedSub
            });
        }

        if (status === 'passive') {
            if (!rejectReason || rejectReason.trim().length < 3) {
                return res.status(400).json({ error: 'Reddetme nedeni zorunludur (en az 3 karakter)' });
            }

            const updatedSub = await prisma.restaurantSubscription.update({
                where: { id },
                data: {
                    status: 'passive',
                    rejectReason: rejectReason.trim(),
                    reviewedAt: now
                }
            });

            await prisma.auditLog.create({
                data: {
                    actorType: 'platform',
                    actorId: req.platformAdminId,
                    restaurantId: sub.restaurantId,
                    action: 'subscription.rejected',
                    metadata: {
                        subscriptionId: sub.id,
                        reason: rejectReason.trim()
                    }
                }
            });

            return res.json({
                message: 'Abonelik reddedildi / pasifleştirildi',
                subscription: updatedSub
            });
        }
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/map
exports.getMap = async (req, res, next) => {
    try {
        const restaurants = await prisma.restaurant.findMany({
            select: {
                id: true,
                name: true,
                slug: true,
                phone: true,
                address: true,
                latitude: true,
                longitude: true,
                package: { select: { name: true } },
                subscriptionPlan: true,
                isActive: true
            }
        });

        res.json({
            restaurants: restaurants.map(r => ({
                id: r.id,
                name: r.name,
                slug: r.slug,
                phone: r.phone,
                address: r.address,
                latitude: r.latitude ? Number(r.latitude) : null,
                longitude: r.longitude ? Number(r.longitude) : null,
                subscriptionPlan: r.package?.name || r.subscriptionPlan,
                isActive: r.isActive
            }))
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/audit?restaurantId=&page=
exports.getAuditLogs = async (req, res, next) => {
    try {
        const { restaurantId, page = 1, limit = 50 } = req.query;
        const pageNum = parseInt(page) || 1;
        const limitNum = Math.min(parseInt(limit) || 50, 200);
        const skip = (pageNum - 1) * limitNum;

        const where = {};
        if (restaurantId) {
            where.restaurantId = parseInt(restaurantId);
        }

        const [total, logs] = await Promise.all([
            prisma.auditLog.count({ where }),
            prisma.auditLog.findMany({
                where,
                skip,
                take: limitNum,
                orderBy: { createdAt: 'desc' },
                include: {
                    restaurant: {
                        select: { name: true, slug: true }
                    }
                }
            })
        ]);

        res.json({
            total,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum),
            logs
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/platform/settings
exports.getSettings = async (req, res, next) => {
    try {
        let setting = await prisma.platformSetting.findFirst({
            where: { id: 1 }
        });
        if (!setting) {
            setting = await prisma.platformSetting.create({
                data: {
                    id: 1,
                    supportEmail: 'destek@qresto.app'
                }
            });
        }

        const admin = await prisma.platformAdmin.findUnique({
            where: { id: req.platformAdminId },
            select: { name: true, email: true }
        });

        res.json({
            operator: admin,
            settings: {
                supportEmail: setting.supportEmail,
                supportPhone: setting.supportPhone,
                posCommissionRate: setting.posCommissionRate ? Number(setting.posCommissionRate) : null
            }
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/platform/settings
exports.updateSettings = async (req, res, next) => {
    try {
        const schema = Joi.object({
            supportEmail: Joi.string().email().optional(),
            supportPhone: Joi.string().max(30).optional().allow('', null)
        });

        const { error, value } = schema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0]?.message || 'Geçersiz ayarlar' });
        }

        const data = {};
        if (value.supportEmail !== undefined) data.supportEmail = value.supportEmail;
        if (value.supportPhone !== undefined) data.supportPhone = value.supportPhone || null;

        const updated = await prisma.platformSetting.upsert({
            where: { id: 1 },
            update: data,
            create: {
                id: 1,
                ...data
            }
        });

        res.json({
            message: 'Ayarlar güncellendi',
            settings: {
                supportEmail: updated.supportEmail,
                supportPhone: updated.supportPhone,
                posCommissionRate: updated.posCommissionRate ? Number(updated.posCommissionRate) : null
            }
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/platform/me/password
exports.changePassword = async (req, res, next) => {
    try {
        const schema = Joi.object({
            currentPassword: Joi.string().required(),
            newPassword: Joi.string().min(8).max(100).pattern(/^(?=.*[a-zA-Z])(?=.*\d)/).required().messages({
                'string.min': 'Yeni şifre en az 8 karakter olmalıdır',
                'string.pattern.base': 'Yeni şifre en az bir harf ve bir rakam içermelidir'
            })
        });

        const { error, value } = schema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0]?.message || 'Geçersiz veri' });
        }

        const admin = await prisma.platformAdmin.findUnique({
            where: { id: req.platformAdminId }
        });

        if (!admin) {
            return res.status(404).json({ error: 'Yönetici bulunamadı' });
        }

        const isMatch = await bcrypt.compare(value.currentPassword, admin.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Mevcut şifre hatalı' });
        }

        const newHash = await bcrypt.hash(value.newPassword, 12);
        await prisma.platformAdmin.update({
            where: { id: req.platformAdminId },
            data: { passwordHash: newHash }
        });

        res.json({ message: 'Şifreniz başarıyla değiştirildi' });
    } catch (error) {
        next(error);
    }
};
