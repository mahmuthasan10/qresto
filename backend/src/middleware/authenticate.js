const jwt = require('jsonwebtoken');
const prisma = require('../config/database');

const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Yetkilendirme token\'ı gerekli' });
        }

        const token = authHeader.split(' ')[1];
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            return res.status(401).json({ error: 'Geçersiz token' });
        }

        // Platform token'ı işletme route'una kullanılamaz
        if (decoded.type === 'platform') {
            return res.status(401).json({ error: 'Platform token bu işlem için kullanılamaz' });
        }

        // Check token blacklist (logout)
        const { redisClient } = require('../config/redis');
        try {
            const isBlacklisted = await redisClient.get(`blacklist:${token}`);
            if (isBlacklisted) {
                return res.status(401).json({ error: 'Token geçersiz (çıkış yapılmış)' });
            }
        } catch {
            // Redis error ignored
        }

        let role = 'owner';
        let staff = null;

        if (decoded.type === 'staff') {
            staff = await prisma.staff.findUnique({
                where: { id: decoded.staffId }
            });

            if (!staff || !staff.isActive) {
                return res.status(403).json({ error: 'Personel hesabı devre dışı veya bulunamadı' });
            }
            role = staff.role;
            decoded.restaurantId = staff.restaurantId;
        } else {
            role = decoded.role || 'owner';
        }

        // Get restaurant
        const restaurant = await prisma.restaurant.findUnique({
            where: { id: decoded.restaurantId }
        });

        if (!restaurant) {
            return res.status(401).json({ error: 'Restoran bulunamadı' });
        }

        // Hesap askıda veya abonelik süresi dolmuş kontrolü
        const isExpired = restaurant.subscriptionExpiresAt && new Date(restaurant.subscriptionExpiresAt) < new Date();
        if (!restaurant.isActive || isExpired) {
            return res.status(403).json({ error: 'Hesap askıda veya süresi dolmuş' });
        }

        req.restaurant = restaurant;
        req.restaurantId = restaurant.id;
        req.role = role;
        req.staff = staff;
        next();
    } catch (error) {
        next(error);
    }
};

const requireRole = (...roles) => {
    return (req, res, next) => {
        if (!req.role) {
            return res.status(403).json({ error: 'Rol bulunamadı' });
        }
        // Sahip her işletme route'una girer
        if (req.role === 'owner') {
            return next();
        }
        if (roles.includes(req.role)) {
            return next();
        }
        return res.status(403).json({ error: 'Bu işlem için yetkiniz yok' });
    };
};

const authenticatePlatform = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Platform yetkilendirme token\'ı gerekli' });
        }

        const token = authHeader.split(' ')[1];
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            return res.status(401).json({ error: 'Geçersiz platform token' });
        }

        if (decoded.type !== 'platform' || !decoded.platformAdminId) {
            return res.status(403).json({ error: 'Platform yetkisi gerekli' });
        }

        const admin = await prisma.platformAdmin.findUnique({
            where: { id: decoded.platformAdminId }
        });

        if (!admin) {
            return res.status(401).json({ error: 'Platform yöneticisi bulunamadı' });
        }

        req.platformAdmin = admin;
        req.platformAdminId = admin.id;
        next();
    } catch (error) {
        next(error);
    }
};

module.exports = { authenticate, requireRole, authenticatePlatform };

