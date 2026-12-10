const { redisClient } = require('../config/redis');
const prisma = require('../config/database');

/**
 * Atomik sipariş numarası üretici.
 * Redis INCR ile race condition olmaz. Redis erişilemezse DB count fallback.
 *
 * @param {number} restaurantId
 * @param {string} [prefix='ORD'] - Sipariş numarası ön eki (ORD, TRT vb.)
 * @returns {Promise<string>} Örn: "ORD-20260415-001" veya "TRT-20260415-012"
 */
/**
 * Atomik sipariş numarası üretici ve oluşturma yardımcı fonksiyonu.
 * Redis INCR ile race condition olmaz. Redis erişilemezse DB count fallback.
 * Unique ihlalinde (Prisma P2002) en fazla 3 kez yeniden dener.
 */

async function generateOrderNumber(restaurantId, prefix = 'ORD') {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const redisKey = `qresto:order_counter:${restaurantId}:${prefix}:${dateStr}`;

    try {
        const counter = await redisClient.incr(redisKey);
        if (counter === 1) {
            const now = new Date();
            const midnight = new Date(now);
            midnight.setDate(midnight.getDate() + 1);
            midnight.setHours(2, 0, 0, 0); // Gece yarisi + 2 saat buffer
            const ttl = Math.round((midnight.getTime() - now.getTime()) / 1000);
            await redisClient.expire(redisKey, ttl);
        }
        return `${prefix}-${dateStr}-${String(counter).padStart(3, '0')}`;
    } catch {
        // Redis erişilemez: DB count fallback
        const startOfDay = new Date(today.setHours(0, 0, 0, 0));
        const count = await prisma.order.count({
            where: { restaurantId, createdAt: { gte: startOfDay } }
        });
        return `${prefix}-${dateStr}-${String(count + 1).padStart(3, '0')}`;
    }
}

async function createOrderWithRetry(prismaClientOrTx, orderData, prefix = 'ORD', maxRetries = 3) {
    let attempt = 0;
    while (attempt < maxRetries) {
        attempt++;
        const orderNumber = await generateOrderNumber(orderData.restaurantId, prefix);
        try {
            return await prismaClientOrTx.order.create({
                data: {
                    ...orderData,
                    orderNumber
                },
                include: {
                    orderItems: true
                }
            });
        } catch (error) {
            if (error.code === 'P2002' && attempt < maxRetries) {
                continue;
            }
            throw error;
        }
    }
}

module.exports = { generateOrderNumber, createOrderWithRetry };

