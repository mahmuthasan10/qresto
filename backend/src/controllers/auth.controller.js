const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const prisma = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const { logger } = require('../utils/logger');
const emailService = require('../services/email.service');

// Validation schemas
const registerSchema = Joi.object({
    name: Joi.string().min(2).max(255).required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(8).max(100).pattern(/^(?=.*[a-zA-Z])(?=.*\d)/).required().messages({
        'string.min': 'Şifre en az 8 karakter olmalıdır',
        'string.pattern.base': 'Şifre en az bir harf ve bir rakam içermelidir',
        'any.required': 'Şifre zorunludur'
    }),
    phone: Joi.string().max(20).optional(),
    address: Joi.string().optional(),
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required()
});

const loginSchema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
});

// Generate tokens
const generateTokens = (payload) => {
    // If payload is number (legacy), convert to restaurant object
    const tokenPayload = typeof payload === 'number'
        ? { type: 'restaurant', restaurantId: payload, role: 'owner' }
        : payload;

    const accessToken = jwt.sign(
        tokenPayload,
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
    );

    const refreshToken = jwt.sign(
        { ...tokenPayload, type: 'refresh' },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
    );

    return { accessToken, refreshToken };
};

// Generate slug from name
const generateSlug = (name) => {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .trim();
};

exports.register = async (req, res, next) => {
    try {
        // Validate input
        const { error, value } = registerSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        const { name, email, password, phone, address, latitude, longitude } = value;

        // Check if email exists in restaurants
        const existingRestaurant = await prisma.restaurant.findUnique({
            where: { email }
        });

        if (existingRestaurant) {
            return res.status(409).json({ error: 'Bu email zaten kayıtlı' });
        }

        // Check if email exists in staff
        const existingStaff = await prisma.staff.findUnique({
            where: { email }
        });

        if (existingStaff) {
            return res.status(409).json({ error: 'Bu email zaten kayıtlı' });
        }

        // Generate slug
        let slug = generateSlug(name);
        const existingSlug = await prisma.restaurant.findUnique({ where: { slug } });
        if (existingSlug) {
            slug = `${slug}-${uuidv4().slice(0, 6)}`;
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 12);

        // 14 days trial expiration
        const subscriptionExpiresAt = new Date();
        subscriptionExpiresAt.setDate(subscriptionExpiresAt.getDate() + 14);

        // Create restaurant
        const restaurant = await prisma.restaurant.create({
            data: {
                name,
                slug,
                email,
                passwordHash,
                phone,
                address,
                latitude,
                longitude,
                subscriptionPlan: 'trial',
                subscriptionExpiresAt
            },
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
                subscriptionPlan: true,
                subscriptionExpiresAt: true,
                createdAt: true
            }
        });

        // Generate tokens
        const { accessToken, refreshToken } = generateTokens({
            type: 'restaurant',
            restaurantId: restaurant.id,
            role: 'owner'
        });

        // Send welcome email (non-blocking)
        emailService.sendWelcome(email, name).catch(() => {});

        res.status(201).json({
            message: 'Kayıt başarılı',
            role: 'owner',
            restaurant: {
                ...restaurant,
                role: 'owner'
            },
            accessToken,
            refreshToken
        });
    } catch (error) {
        next(error);
    }
};

exports.login = async (req, res, next) => {
    try {
        // Validate input
        const { error, value } = loginSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        const { email, password } = value;

        // 1. Check Restaurant email first
        const restaurant = await prisma.restaurant.findUnique({
            where: { email }
        });

        if (restaurant) {
            const isValidPassword = await bcrypt.compare(password, restaurant.passwordHash);
            if (!isValidPassword) {
                return res.status(401).json({ error: 'Email veya şifre hatalı' });
            }

            const isExpired = restaurant.subscriptionExpiresAt && new Date(restaurant.subscriptionExpiresAt) < new Date();
            if (!restaurant.isActive || isExpired) {
                return res.status(403).json({ error: 'Hesap askıda veya süresi dolmuş' });
            }

            const { accessToken, refreshToken } = generateTokens({
                type: 'restaurant',
                restaurantId: restaurant.id,
                role: 'owner'
            });

            const { passwordHash: _, ...restaurantData } = restaurant;

            return res.json({
                message: 'Giriş başarılı',
                role: 'owner',
                restaurant: {
                    ...restaurantData,
                    role: 'owner'
                },
                accessToken,
                refreshToken
            });
        }

        // 2. Check Staff email
        const staff = await prisma.staff.findUnique({
            where: { email },
            include: { restaurant: true }
        });

        if (!staff) {
            return res.status(401).json({ error: 'Email veya şifre hatalı' });
        }

        const isValidPassword = await bcrypt.compare(password, staff.passwordHash);
        if (!isValidPassword) {
            return res.status(401).json({ error: 'Email veya şifre hatalı' });
        }

        if (!staff.isActive) {
            return res.status(403).json({ error: 'Personel hesabı devre dışı' });
        }

        const isRestoExpired = staff.restaurant.subscriptionExpiresAt && new Date(staff.restaurant.subscriptionExpiresAt) < new Date();
        if (!staff.restaurant.isActive || isRestoExpired) {
            return res.status(403).json({ error: 'İşletme hesabı askıda veya süresi dolmuş' });
        }

        const { accessToken, refreshToken } = generateTokens({
            type: 'staff',
            restaurantId: staff.restaurantId,
            staffId: staff.id,
            role: staff.role
        });

        const { passwordHash: _ph, ...restaurantData } = staff.restaurant;

        return res.json({
            message: 'Giriş başarılı',
            role: staff.role,
            staff: {
                id: staff.id,
                name: staff.name,
                email: staff.email,
                role: staff.role
            },
            restaurant: {
                ...restaurantData,
                role: staff.role
            },
            accessToken,
            refreshToken
        });
    } catch (error) {
        next(error);
    }
};

exports.refreshToken = async (req, res, next) => {
    try {
        const { refreshToken } = req.body;

        if (!refreshToken) {
            return res.status(400).json({ error: 'Refresh token gerekli' });
        }

        // Verify refresh token
        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

        if (decoded.type !== 'refresh') {
            return res.status(401).json({ error: 'Geçersiz token tipi' });
        }

        // Check if restaurant exists
        const restaurant = await prisma.restaurant.findUnique({
            where: { id: decoded.restaurantId }
        });

        if (!restaurant || !restaurant.isActive) {
            return res.status(401).json({ error: 'Geçersiz token' });
        }

        // If staff, verify staff is active
        if (decoded.staffId) {
            const staff = await prisma.staff.findUnique({
                where: { id: decoded.staffId }
            });
            if (!staff || !staff.isActive) {
                return res.status(401).json({ error: 'Personel hesabı devre dışı' });
            }
        }

        const tokenPayload = decoded.staffId
            ? { type: 'staff', restaurantId: decoded.restaurantId, staffId: decoded.staffId, role: decoded.role }
            : { type: 'restaurant', restaurantId: decoded.restaurantId, role: 'owner' };

        const tokens = generateTokens(tokenPayload);

        res.json({
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken
        });
    } catch (error) {
        next(error);
    }
};

exports.forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Email adresi gerekli' });
        }

        const restaurant = await prisma.restaurant.findUnique({
            where: { email }
        });

        // Always return success for security (don't reveal if email exists)
        if (restaurant) {
            // Generate a secure reset token
            const crypto = require('crypto');
            const resetToken = crypto.randomBytes(32).toString('hex');
            const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

            await prisma.restaurant.update({
                where: { id: restaurant.id },
                data: { resetToken, resetTokenExpiry }
            });

            // Build reset URL
            const frontendUrl = process.env.FRONTEND_URL || process.env.CORS_ORIGIN;
            const resetUrl = `${frontendUrl}/admin/reset-password?token=${resetToken}`;

            logger.info(`Password reset requested for: ${email}`);

            // Send reset email
            const emailSent = await emailService.sendPasswordReset(email, resetUrl, restaurant.name);
            if (!emailSent) {
                logger.warn(`Password reset email could not be sent to: ${email}`);
                logger.info(`Reset URL (fallback): ${resetUrl}`);
            }
        }

        res.json({
            message: 'Eğer bu email kayıtlıysa, şifre sıfırlama bağlantısı gönderilecektir'
        });
    } catch (error) {
        next(error);
    }
};

exports.logout = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(400).json({ error: 'Token gerekli' });
        }

        const token = authHeader.split(' ')[1];
        const decoded = jwt.decode(token);

        if (decoded && decoded.exp) {
            const { redisClient } = require('../config/redis');
            const ttl = decoded.exp - Math.floor(Date.now() / 1000);
            if (ttl > 0) {
                await redisClient.set(`blacklist:${token}`, '1', 'EX', ttl);
            }
        }

        // Refresh token'i da blacklist'e ekle
        const { refreshToken } = req.body;
        if (refreshToken) {
            const refreshDecoded = jwt.decode(refreshToken);
            if (refreshDecoded && refreshDecoded.exp) {
                const { redisClient } = require('../config/redis');
                const ttl = refreshDecoded.exp - Math.floor(Date.now() / 1000);
                if (ttl > 0) {
                    await redisClient.set(`blacklist:${refreshToken}`, '1', 'EX', ttl);
                }
            }
        }

        res.json({ message: 'Çıkış başarılı' });
    } catch (error) {
        next(error);
    }
};

exports.resetPassword = async (req, res, next) => {
    try {
        const { token, newPassword } = req.body;

        if (!token || !newPassword) {
            return res.status(400).json({ error: 'Token ve yeni şifre gerekli' });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'Şifre en az 6 karakter olmalı' });
        }

        // Find restaurant by reset token
        const restaurant = await prisma.restaurant.findFirst({
            where: {
                resetToken: token,
                resetTokenExpiry: { gt: new Date() }
            }
        });

        if (!restaurant) {
            return res.status(400).json({ error: 'Geçersiz veya süresi dolmuş token' });
        }

        // Hash new password and clear reset token
        const passwordHash = await bcrypt.hash(newPassword, 12);

        await prisma.restaurant.update({
            where: { id: restaurant.id },
            data: {
                passwordHash,
                resetToken: null,
                resetTokenExpiry: null
            }
        });

        logger.info(`Password reset completed for: ${restaurant.email}`);

        res.json({
            message: 'Şifre başarıyla değiştirildi'
        });
    } catch (error) {
        next(error);
    }
};
