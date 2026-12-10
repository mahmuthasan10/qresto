const prisma = require('../config/database');
const { logger } = require('../utils/logger');
const { getRestaurantPackage } = require('../services/planLimits');

/**
 * Resolves analytics date range and clamps according to package analyticsScope
 * daily: Only today (00:00 - 23:59), hourly trend (00-23)
 * last_30_days: Up to 30 days back, daily trend
 * all: Month picker or custom date range, day-by-day table
 */
async function resolveAnalyticsScopeAndRange(req) {
    const pkg = await getRestaurantPackage(req.restaurant || req.restaurantId);
    const scope = pkg.analyticsScope || 'daily';

    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();
    let clamped = false;

    if (scope === 'daily') {
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);
        if (req.query.from || req.query.period || req.query.month || req.query.to) {
            clamped = true;
        }
        return { startDate, endDate, scope, clamped, isHourly: true };
    }

    if (scope === 'last_30_days') {
        const maxStart = new Date();
        maxStart.setDate(maxStart.getDate() - 30);
        maxStart.setHours(0, 0, 0, 0);

        if (req.query.from) {
            const reqFrom = new Date(req.query.from);
            if (!isNaN(reqFrom.getTime())) {
                if (reqFrom < maxStart) {
                    startDate = maxStart;
                    clamped = true;
                } else {
                    startDate = reqFrom;
                    startDate.setHours(0, 0, 0, 0);
                }
            } else {
                startDate = maxStart;
            }
        } else if (req.query.period) {
            const days = parseInt(req.query.period) || 30;
            if (days > 30) {
                clamped = true;
                startDate = maxStart;
            } else {
                startDate.setDate(startDate.getDate() - Math.max(1, days));
                startDate.setHours(0, 0, 0, 0);
            }
        } else {
            startDate = maxStart;
        }

        if (req.query.to) {
            const reqTo = new Date(req.query.to);
            if (!isNaN(reqTo.getTime())) {
                endDate = reqTo;
                endDate.setHours(23, 59, 59, 999);
            }
        }

        if (req.query.month) {
            clamped = true;
        }

        return { startDate, endDate, scope, clamped, isHourly: false };
    }

    // scope === 'all'
    if (req.query.month) {
        const [year, month] = req.query.month.split('-').map(Number);
        if (year && month) {
            startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
            endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
            return { startDate, endDate, scope, clamped: false, isHourly: false, monthView: true };
        }
    }

    if (req.query.from) {
        const reqFrom = new Date(req.query.from);
        if (!isNaN(reqFrom.getTime())) {
            startDate = reqFrom;
            startDate.setHours(0, 0, 0, 0);
        }
    } else if (req.query.period) {
        const days = parseInt(req.query.period) || 30;
        startDate.setDate(startDate.getDate() - Math.max(1, days));
        startDate.setHours(0, 0, 0, 0);
    } else {
        startDate.setDate(startDate.getDate() - 30);
        startDate.setHours(0, 0, 0, 0);
    }

    if (req.query.to) {
        const reqTo = new Date(req.query.to);
        if (!isNaN(reqTo.getTime())) {
            endDate = reqTo;
            endDate.setHours(23, 59, 59, 999);
        }
    }

    return { startDate, endDate, scope, clamped: false, isHourly: false };
}

/**
 * GET /api/v1/analytics/summary
 */
exports.getSummary = async (req, res, next) => {
    try {
        const { startDate, endDate, scope, clamped } = await resolveAnalyticsScopeAndRange(req);
        const restaurantId = req.restaurantId;

        const [orderCount, revenue, activeTables, cancelledCount] = await Promise.all([
            prisma.order.count({
                where: {
                    restaurantId,
                    createdAt: { gte: startDate, lte: endDate }
                }
            }),
            prisma.order.aggregate({
                where: {
                    restaurantId,
                    createdAt: { gte: startDate, lte: endDate },
                    status: { not: 'cancelled' }
                },
                _sum: { totalAmount: true }
            }),
            prisma.session.count({
                where: {
                    restaurantId,
                    isActive: true,
                    expiresAt: { gt: new Date() }
                }
            }),
            prisma.order.count({
                where: {
                    restaurantId,
                    createdAt: { gte: startDate, lte: endDate },
                    status: 'cancelled'
                }
            })
        ]);

        const totalRevenue = Number(revenue._sum.totalAmount || 0);
        const validOrders = orderCount - cancelledCount;
        const averageOrderValue = validOrders > 0 ? totalRevenue / validOrders : 0;

        res.json({
            clamped,
            scope,
            summary: {
                totalOrders: orderCount,
                totalRevenue: Math.round(totalRevenue * 100) / 100,
                averageOrderValue: Math.round(averageOrderValue * 100) / 100,
                activeTables,
                cancelledOrders: cancelledCount,
                completionRate: orderCount > 0
                    ? Math.round(((orderCount - cancelledCount) / orderCount) * 100)
                    : 0
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/v1/analytics/daily
 */
exports.getDailyTrend = async (req, res, next) => {
    try {
        const { startDate, endDate, scope, clamped, isHourly } = await resolveAnalyticsScopeAndRange(req);
        const restaurantId = req.restaurantId;

        const orders = await prisma.order.findMany({
            where: {
                restaurantId,
                createdAt: { gte: startDate, lte: endDate }
            },
            select: {
                createdAt: true,
                status: true,
                totalAmount: true
            }
        });

        if (isHourly) {
            const hourly = Array.from({ length: 24 }, (_, hour) => ({
                label: `${String(hour).padStart(2, '0')}:00`,
                hour,
                orders: 0,
                revenue: 0
            }));

            for (const order of orders) {
                const h = new Date(order.createdAt).getHours();
                if (hourly[h]) {
                    hourly[h].orders += 1;
                    if (order.status !== 'cancelled') {
                        hourly[h].revenue += Number(order.totalAmount);
                    }
                }
            }

            hourly.forEach(e => {
                e.revenue = Math.round(e.revenue * 100) / 100;
            });

            return res.json({
                clamped,
                scope,
                isHourly: true,
                dailyTrend: hourly
            });
        }

        // Daily or monthly grouping
        const diffMs = endDate.getTime() - startDate.getTime();
        const diffDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        const isMonthlyGrouping = diffDays > 32;

        if (isMonthlyGrouping) {
            const monthMap = {};
            for (const order of orders) {
                const ym = order.createdAt.toISOString().slice(0, 7);
                if (!monthMap[ym]) monthMap[ym] = { label: ym, orders: 0, revenue: 0 };
                monthMap[ym].orders += 1;
                if (order.status !== 'cancelled') monthMap[ym].revenue += Number(order.totalAmount);
            }
            const results = Object.values(monthMap).map(e => ({
                ...e,
                revenue: Math.round(e.revenue * 100) / 100
            }));
            return res.json({
                clamped,
                scope,
                isHourly: false,
                isMonthly: true,
                dailyTrend: results
            });
        }

        // Day by day
        const orderMap = {};
        for (const order of orders) {
            const dateStr = order.createdAt.toISOString().split('T')[0];
            if (!orderMap[dateStr]) {
                orderMap[dateStr] = { date: dateStr, label: dateStr, orders: 0, revenue: 0 };
            }
            orderMap[dateStr].orders += 1;
            if (order.status !== 'cancelled') {
                orderMap[dateStr].revenue += Number(order.totalAmount);
            }
        }

        const results = [];
        for (let i = 0; i < diffDays; i++) {
            const d = new Date(startDate);
            d.setDate(d.getDate() + i);
            const dateStr = d.toISOString().split('T')[0];
            const entry = orderMap[dateStr] || { date: dateStr, label: dateStr, orders: 0, revenue: 0 };
            entry.revenue = Math.round(entry.revenue * 100) / 100;
            results.push(entry);
        }

        res.json({
            clamped,
            scope,
            isHourly: false,
            isMonthly: false,
            dailyTrend: results
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/v1/analytics/top-items
 */
exports.getTopItems = async (req, res, next) => {
    try {
        const { startDate, endDate, scope, clamped } = await resolveAnalyticsScopeAndRange(req);
        const limit = Math.max(1, Math.min(20, parseInt(req.query.limit) || 10));
        const restaurantId = req.restaurantId;

        const items = await prisma.orderItem.findMany({
            where: {
                order: {
                    restaurantId,
                    createdAt: { gte: startDate, lte: endDate },
                    status: { not: 'cancelled' }
                }
            },
            select: {
                itemName: true,
                quantity: true,
                subtotal: true
            }
        });

        const itemMap = {};
        for (const item of items) {
            if (!itemMap[item.itemName]) {
                itemMap[item.itemName] = { quantity: 0, subtotal: 0 };
            }
            itemMap[item.itemName].quantity += item.quantity;
            itemMap[item.itemName].subtotal += Number(item.subtotal);
        }

        const topItems = Object.entries(itemMap)
            .map(([name, stats]) => ({
                name,
                totalQuantity: stats.quantity,
                totalRevenue: Math.round(stats.subtotal * 100) / 100
            }))
            .sort((a, b) => b.totalQuantity - a.totalQuantity)
            .slice(0, limit)
            .map((item, index) => ({
                rank: index + 1,
                ...item
            }));

        res.json({
            clamped,
            scope,
            topItems
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/v1/analytics/status-distribution
 */
exports.getStatusDistribution = async (req, res, next) => {
    try {
        const { startDate, endDate, scope, clamped } = await resolveAnalyticsScopeAndRange(req);
        const restaurantId = req.restaurantId;

        const distribution = await prisma.order.groupBy({
            by: ['status'],
            where: {
                restaurantId,
                createdAt: { gte: startDate, lte: endDate }
            },
            _count: { id: true }
        });

        const statusLabels = {
            pending: 'Beklemede',
            confirmed: 'Onaylandı',
            preparing: 'Hazırlanıyor',
            ready: 'Hazır',
            completed: 'Tamamlandı',
            cancelled: 'İptal'
        };

        const statusColors = {
            pending: '#f59e0b',
            confirmed: '#3b82f6',
            preparing: '#8b5cf6',
            ready: '#10b981',
            completed: '#6b7280',
            cancelled: '#ef4444'
        };

        res.json({
            clamped,
            scope,
            statusDistribution: distribution.map(item => ({
                status: item.status,
                label: statusLabels[item.status] || item.status,
                count: item._count.id,
                color: statusColors[item.status] || '#9ca3af'
            }))
        });
    } catch (error) {
        next(error);
    }
};
