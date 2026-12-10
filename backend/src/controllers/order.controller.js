const prisma = require('../config/database');
const Joi = require('joi');
const { logger } = require('../utils/logger');

const statusValues = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];

const VALID_TRANSITIONS = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['preparing', 'cancelled'],
    preparing: ['ready', 'cancelled'],
    ready: ['completed'],
    completed: [],
    cancelled: []
};

const updateStatusSchema = Joi.object({
    status: Joi.string().valid(...statusValues).required(),
    cancellationReason: Joi.string().min(3).optional()
});

exports.getAll = async (req, res, next) => {
    try {
        const { status, tableId, tableNumber, period, page = 1, limit = 20 } = req.query;

        const where = { restaurantId: req.restaurantId };
        if (status && statusValues.includes(status)) where.status = status;
        if (tableId) where.tableId = parseInt(tableId);
        if (tableNumber) where.tableNumber = String(tableNumber);

        if (period === 'today') {
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            where.createdAt = { gte: start };
        } else if (period === '7d') {
            const start = new Date();
            start.setDate(start.getDate() - 7);
            start.setHours(0, 0, 0, 0);
            where.createdAt = { gte: start };
        } else if (period === '30d') {
            const start = new Date();
            start.setDate(start.getDate() - 30);
            start.setHours(0, 0, 0, 0);
            where.createdAt = { gte: start };
        }

        const safePage = Math.max(1, Math.min(1000, parseInt(page) || 1));
        const safeLimit = Math.max(1, Math.min(100, parseInt(limit) || 20));

        const [orders, total] = await Promise.all([
            prisma.order.findMany({
                where,
                include: {
                    orderItems: true,
                    table: { select: { tableNumber: true, tableName: true } }
                },
                orderBy: { createdAt: 'desc' },
                skip: (safePage - 1) * safeLimit,
                take: safeLimit
            }),
            prisma.order.count({ where })
        ]);

        res.json({
            orders,
            pagination: {
                total,
                page: safePage,
                limit: safeLimit,
                totalPages: Math.ceil(total / safeLimit)
            }
        });
    } catch (error) {
        next(error);
    }
};

exports.getActive = async (req, res, next) => {
    try {
        const orders = await prisma.order.findMany({
            where: {
                restaurantId: req.restaurantId,
                status: { in: ['pending', 'confirmed', 'preparing', 'ready'] }
            },
            include: {
                orderItems: true,
                table: { select: { tableNumber: true, tableName: true } }
            },
            orderBy: { createdAt: 'asc' }
        });

        res.json({ orders });
    } catch (error) {
        next(error);
    }
};

exports.getKitchen = async (req, res, next) => {
    try {
        const orders = await prisma.order.findMany({
            where: {
                restaurantId: req.restaurantId,
                status: { in: ['pending', 'confirmed', 'preparing', 'ready'] }
            },
            include: {
                orderItems: {
                    select: {
                        id: true,
                        itemName: true,
                        quantity: true,
                        notes: true
                    }
                }
            },
            orderBy: { createdAt: 'asc' }
        });

        res.json({ orders });
    } catch (error) {
        next(error);
    }
};


exports.getHistory = async (req, res, next) => {
    try {
        const { startDate, endDate, page = 1, limit = 50 } = req.query;

        const safePage = Math.max(1, Math.min(1000, parseInt(page) || 1));
        const safeLimit = Math.max(1, Math.min(100, parseInt(limit) || 50));

        const where = {
            restaurantId: req.restaurantId,
            status: { in: ['completed', 'cancelled'] }
        };

        if (startDate) {
            const d = new Date(startDate);
            if (!isNaN(d.getTime())) where.createdAt = { ...where.createdAt, gte: d };
        }
        if (endDate) {
            const d = new Date(endDate);
            if (!isNaN(d.getTime())) where.createdAt = { ...where.createdAt, lte: d };
        }

        const orders = await prisma.order.findMany({
            where,
            include: { orderItems: true },
            orderBy: { createdAt: 'desc' },
            skip: (safePage - 1) * safeLimit,
            take: safeLimit
        });

        res.json({ orders });
    } catch (error) {
        next(error);
    }
};

exports.getById = async (req, res, next) => {
    try {
        const order = await prisma.order.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId },
            include: {
                orderItems: { include: { menuItem: { select: { imageUrl: true } } } },
                table: { select: { tableNumber: true, tableName: true } },
                session: { select: { startedAt: true, deviceInfo: true } }
            }
        });

        if (!order) {
            return res.status(404).json({ error: 'Sipariş bulunamadı' });
        }

        res.json({ order });
    } catch (error) {
        next(error);
    }
};

exports.updateStatus = async (req, res, next) => {
    try {
        const { error, value } = updateStatusSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        const order = await prisma.order.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (!order) {
            return res.status(404).json({ error: 'Sipariş bulunamadı' });
        }

        const oldStatus = order.status;
        const newStatus = value.status;

        // Geçersiz geçiş kontrolü: 409
        if (!VALID_TRANSITIONS[oldStatus] || !VALID_TRANSITIONS[oldStatus].includes(newStatus)) {
            return res.status(409).json({
                error: `Geçersiz durum geçişi: ${oldStatus} -> ${newStatus}. İleriye doğru tek yönlü geçiş yapılabilir.`
            });
        }

        if (newStatus === 'cancelled' && (!value.cancellationReason || value.cancellationReason.trim().length < 3)) {
            return res.status(400).json({ error: 'İptal nedeni en az 3 karakter olmalıdır' });
        }

        // Build update data
        const updateData = { status: newStatus };
        const now = new Date();

        switch (newStatus) {
            case 'confirmed':
                updateData.confirmedAt = now;
                break;
            case 'preparing':
                updateData.preparingAt = now;
                break;
            case 'ready':
                updateData.readyAt = now;
                break;
            case 'completed':
                updateData.completedAt = now;
                break;
            case 'cancelled':
                updateData.cancelledAt = now;
                updateData.cancellationReason = value.cancellationReason;
                break;
        }

        const updated = await prisma.order.update({
            where: { id: order.id },
            data: updateData,
            include: { orderItems: true, table: { select: { tableNumber: true } } }
        });

        const io = req.app.get('io');
        // Emit real-time update
        if (io) {
            io.to(`restaurant_${req.restaurantId}`).emit('order_status_updated', {
                orderId: updated.id,
                orderNumber: updated.orderNumber,
                status: updated.status,
                tableNumber: updated.tableNumber
            });
            logger.info(`Order ${updated.orderNumber} status updated: ${oldStatus} -> ${newStatus}`);
        }

        res.json({ order: updated });
    } catch (error) {
        logger.error('Update status error:', error);
        next(error);
    }
};

exports.cancel = async (req, res, next) => {
    try {
        const { cancellationReason, reason } = req.body;
        const cancelReason = (cancellationReason || reason || '').trim();

        if (cancelReason.length < 3) {
            return res.status(400).json({ error: 'İptal nedeni en az 3 karakter olmalıdır' });
        }

        const order = await prisma.order.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (!order) {
            return res.status(404).json({ error: 'Sipariş bulunamadı' });
        }

        if (!['pending', 'confirmed', 'preparing'].includes(order.status)) {
            return res.status(409).json({ error: 'Bu aşamadaki sipariş iptal edilemez' });
        }

        const cancelled = await prisma.order.update({
            where: { id: order.id },
            data: {
                status: 'cancelled',
                cancelledAt: new Date(),
                cancellationReason: cancelReason
            }
        });

        // Emit real-time update
        const io = req.app.get('io');
        if (io) {
            io.to(`restaurant_${req.restaurantId}`).emit('order_status_updated', {
                orderId: cancelled.id,
                orderNumber: cancelled.orderNumber,
                status: 'cancelled',
                tableNumber: cancelled.tableNumber
            });
        }

        res.json({ order: cancelled });
    } catch (error) {
        next(error);
    }
};
