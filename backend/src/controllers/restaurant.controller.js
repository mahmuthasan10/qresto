const prisma = require('../config/database');
const Joi = require('joi');

// Validation schemas
const timeSlotSchema = Joi.object({
    open: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).required(),
    close: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).required()
}).custom((value, helpers) => {
    if (value.open >= value.close) {
        return helpers.message('Açılış saati kapanış saatinden önce olmalıdır');
    }
    return value;
});

const openingHoursSchema = Joi.object({
    mon: Joi.array().items(timeSlotSchema).max(2).default([]),
    tue: Joi.array().items(timeSlotSchema).max(2).default([]),
    wed: Joi.array().items(timeSlotSchema).max(2).default([]),
    thu: Joi.array().items(timeSlotSchema).max(2).default([]),
    fri: Joi.array().items(timeSlotSchema).max(2).default([]),
    sat: Joi.array().items(timeSlotSchema).max(2).default([]),
    sun: Joi.array().items(timeSlotSchema).max(2).default([])
});

const updateProfileSchema = Joi.object({
    name: Joi.string().min(2).max(255).optional(),
    phone: Joi.string().max(20).optional().allow(''),
    address: Joi.string().optional().allow(''),
    openingHours: openingHoursSchema.optional().allow(null)
});

const updateLocationSchema = Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required(),
    locationRadius: Joi.number().min(10).max(500).optional()
});

const updateSettingsSchema = Joi.object({
    sessionTimeout: Joi.number().min(5).max(120).optional(),
    locationRadius: Joi.number().min(10).max(500).optional(),
    openingHours: openingHoursSchema.optional().allow(null),
    themeSettings: Joi.object({
        primaryColor: Joi.string().pattern(/^#([0-9A-F]{3}){1,2}$/i).optional(),
        secondaryColor: Joi.string().pattern(/^#([0-9A-F]{3}){1,2}$/i).optional(),
        fontFamily: Joi.string().optional(),
        borderRadius: Joi.string().optional()
    }).optional()
});

// ...

exports.getProfile = async (req, res, next) => {
    try {
        const fullRestaurant = await prisma.restaurant.findUnique({
            where: { id: req.restaurantId },
            include: { package: true }
        });
        const { passwordHash, ...restaurant } = fullRestaurant || req.restaurant;
        res.json({ restaurant });
    } catch (error) {
        next(error);
    }
};

exports.updateProfile = async (req, res, next) => {
    try {
        const { error, value } = updateProfileSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        const restaurant = await prisma.restaurant.update({
            where: { id: req.restaurantId },
            data: value,
            select: {
                id: true,
                name: true,
                slug: true,
                email: true,
                phone: true,
                address: true,
                latitude: true,
                longitude: true,
                locationRadius: true,
                sessionTimeout: true,
                logoUrl: true,
                openingHours: true,
                themeSettings: true,
                subscriptionPlan: true,
                updatedAt: true
            }
        });

        res.json({ restaurant });
    } catch (error) {
        next(error);
    }
};

exports.updateLocation = async (req, res, next) => {
    try {
        const { error, value } = updateLocationSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        const restaurant = await prisma.restaurant.update({
            where: { id: req.restaurantId },
            data: value,
            select: {
                id: true,
                latitude: true,
                longitude: true,
                locationRadius: true,
                updatedAt: true
            }
        });

        res.json({ restaurant });
    } catch (error) {
        next(error);
    }
};

exports.updateSettings = async (req, res, next) => {
    try {
        const { error, value } = updateSettingsSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        const restaurant = await prisma.restaurant.update({
            where: { id: req.restaurantId },
            data: value,
            select: {
                id: true,
                sessionTimeout: true,
                locationRadius: true,
                themeSettings: true,
                updatedAt: true
            }
        });

        res.json({ restaurant });
    } catch (error) {
        next(error);
    }
};

exports.getStats = async (req, res, next) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const [todayOrders, todayValidOrders, totalOrders, activeTables, revenue] = await Promise.all([
            // Bugünkü siparişler (tümü)
            prisma.order.count({
                where: {
                    restaurantId: req.restaurantId,
                    createdAt: { gte: today }
                }
            }),
            // Bugünkü siparişler (iptal hariç - ortalama için)
            prisma.order.count({
                where: {
                    restaurantId: req.restaurantId,
                    createdAt: { gte: today },
                    status: { not: 'cancelled' }
                }
            }),
            // Toplam siparişler
            prisma.order.count({
                where: { restaurantId: req.restaurantId }
            }),
            // Aktif masalar
            prisma.session.count({
                where: {
                    restaurantId: req.restaurantId,
                    isActive: true,
                    expiresAt: { gt: new Date() }
                }
            }),
            // Bugünkü gelir
            prisma.order.aggregate({
                where: {
                    restaurantId: req.restaurantId,
                    createdAt: { gte: today },
                    status: { not: 'cancelled' }
                },
                _sum: { totalAmount: true }
            })
        ]);

        const todayRevenue = Number(revenue._sum.totalAmount || 0);
        const averageOrderValue = todayValidOrders > 0
            ? Math.round((todayRevenue / todayValidOrders) * 100) / 100
            : 0;

        res.json({
            stats: {
                todayOrders,
                totalOrders,
                activeTables,
                todayRevenue,
                averageOrderValue
            }
        });
    } catch (error) {
        next(error);
    }
};

exports.getDailyStats = async (req, res, next) => {
    try {
        const days = Math.max(1, Math.min(90, parseInt(req.query.days) || 7));
        const results = [];

        for (let i = 0; i < days; i++) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            date.setHours(0, 0, 0, 0);

            const nextDate = new Date(date);
            nextDate.setDate(nextDate.getDate() + 1);

            const [orderCount, revenue] = await Promise.all([
                prisma.order.count({
                    where: {
                        restaurantId: req.restaurantId,
                        createdAt: { gte: date, lt: nextDate }
                    }
                }),
                prisma.order.aggregate({
                    where: {
                        restaurantId: req.restaurantId,
                        createdAt: { gte: date, lt: nextDate },
                        status: { not: 'cancelled' }
                    },
                    _sum: { totalAmount: true }
                })
            ]);

            results.push({
                date: date.toISOString().split('T')[0],
                orders: orderCount,
                revenue: revenue._sum.totalAmount || 0
            });
        }

        res.json({ dailyStats: results.reverse() });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/restaurant/subscription
exports.createSubscription = async (req, res, next) => {
    try {
        const schema = Joi.object({
            packageId: Joi.number().integer().positive().required(),
            billingCycle: Joi.string().valid('monthly', 'yearly').required(),
            receiptUrl: Joi.string().uri().max(500).required()
        });

        const { error, value } = schema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0]?.message });
        }

        const pkg = await prisma.subscriptionPackage.findUnique({
            where: { id: value.packageId }
        });
        if (!pkg || !pkg.isActive) {
            return res.status(404).json({ error: 'Geçersiz veya pasif abonelik paketi' });
        }

        // Zaten bekleyen bir dekont varsa 409 dön
        const pending = await prisma.restaurantSubscription.findFirst({
            where: {
                restaurantId: req.restaurantId,
                status: 'pending'
            }
        });
        if (pending) {
            return res.status(409).json({ error: 'Zaten incelenen bir dekontunuz bulunmaktadır.' });
        }

        const amount = value.billingCycle === 'yearly' ? pkg.yearlyPrice : pkg.monthlyPrice;

        const sub = await prisma.restaurantSubscription.create({
            data: {
                restaurantId: req.restaurantId,
                packageId: pkg.id,
                billingCycle: value.billingCycle,
                amount,
                receiptUrl: value.receiptUrl,
                status: 'pending'
            },
            include: { package: true }
        });

        res.status(201).json({
            message: 'Dekont başarıyla yüklendi, operatör onayına gönderildi',
            subscription: {
                ...sub,
                amount: Number(sub.amount)
            }
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/restaurant/subscription
exports.getSubscription = async (req, res, next) => {
    try {
        const current = await prisma.restaurantSubscription.findFirst({
            where: { restaurantId: req.restaurantId },
            orderBy: { createdAt: 'desc' },
            include: { package: true }
        });

        const history = await prisma.restaurantSubscription.findMany({
            where: { restaurantId: req.restaurantId },
            orderBy: { createdAt: 'desc' },
            take: 10,
            include: { package: true }
        });

        res.json({
            current: current ? {
                ...current,
                amount: Number(current.amount)
            } : null,
            history: history.map(h => ({
                ...h,
                amount: Number(h.amount)
            }))
        });
    } catch (error) {
        next(error);
    }
};

