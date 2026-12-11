const prisma = require('../config/database');
const Joi = require('joi');
const CloudinaryService = require('../services/cloudinary.service');
const { invalidateMenuCache } = require('../utils/cacheInvalidation');
const { assertWithinPlan } = require('../services/planLimits');

const menuItemSchema = Joi.object({
    categoryId: Joi.number().integer().optional().allow(null),
    name: Joi.string().min(1).max(255).required(),
    nameEn: Joi.string().max(255).optional().allow(''),
    description: Joi.string().optional().allow(''),
    descriptionEn: Joi.string().optional().allow(''),
    price: Joi.number().positive().precision(2).required(),
    isAvailable: Joi.boolean().optional(),
    isFeatured: Joi.boolean().optional(),
    allergens: Joi.array().items(Joi.string()).optional(),
    dietaryInfo: Joi.array().items(Joi.string()).optional(),
    preparationTime: Joi.number().integer().min(0).optional().allow(null)
});

exports.getAll = async (req, res, next) => {
    try {
        const { categoryId, available, featured } = req.query;

        const where = { restaurantId: req.restaurantId };
        if (categoryId) where.categoryId = parseInt(categoryId);
        if (available === 'true') where.isAvailable = true;
        if (featured === 'true') where.isFeatured = true;

        const menuItems = await prisma.menuItem.findMany({
            where,
            include: { category: { select: { id: true, name: true } } },
            orderBy: [{ categoryId: 'asc' }, { displayOrder: 'asc' }]
        });

        res.json({ menuItems });
    } catch (error) {
        next(error);
    }
};

exports.create = async (req, res, next) => {
    try {
        const { error, value } = menuItemSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        // Check plan limits
        await assertWithinPlan(req.restaurant, 'menuItems');

        // Verify category belongs to restaurant
        if (value.categoryId) {
            const category = await prisma.category.findFirst({
                where: { id: value.categoryId, restaurantId: req.restaurantId }
            });
            if (!category) {
                return res.status(400).json({ error: 'Geçersiz kategori' });
            }
        }

        const maxOrder = await prisma.menuItem.aggregate({
            where: { restaurantId: req.restaurantId, categoryId: value.categoryId || null },
            _max: { displayOrder: true }
        });

        const menuItem = await prisma.menuItem.create({
            data: {
                ...value,
                restaurantId: req.restaurantId,
                displayOrder: (maxOrder._max.displayOrder || 0) + 1
            },
            include: { category: { select: { id: true, name: true } } }
        });

        await invalidateMenuCache(req.restaurantId);
        res.status(201).json({ menuItem });
    } catch (error) {
        next(error);
    }
};

exports.getById = async (req, res, next) => {
    try {
        const menuItem = await prisma.menuItem.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId },
            include: { category: { select: { id: true, name: true } } }
        });

        if (!menuItem) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        res.json({ menuItem });
    } catch (error) {
        next(error);
    }
};

exports.update = async (req, res, next) => {
    try {
        const { error, value } = menuItemSchema.validate(req.body);
        if (error) {
            error.isJoi = true;
            throw error;
        }

        if (value.categoryId) {
            const category = await prisma.category.findFirst({
                where: { id: value.categoryId, restaurantId: req.restaurantId }
            });
            if (!category) {
                return res.status(400).json({ error: 'Geçersiz kategori' });
            }
        }

        const result = await prisma.menuItem.updateMany({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId },
            data: value
        });

        if (result.count === 0) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        const menuItem = await prisma.menuItem.findUnique({
            where: { id: parseInt(req.params.id) },
            include: { category: { select: { id: true, name: true } } }
        });

        await invalidateMenuCache(req.restaurantId);
        res.json({ menuItem });
    } catch (error) {
        next(error);
    }
};

exports.delete = async (req, res, next) => {
    try {
        const deleted = await prisma.menuItem.deleteMany({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (deleted.count === 0) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        await invalidateMenuCache(req.restaurantId);
        res.json({ message: 'Ürün silindi' });
    } catch (error) {
        next(error);
    }
};

exports.toggleAvailability = async (req, res, next) => {
    try {
        const menuItem = await prisma.menuItem.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (!menuItem) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        const updated = await prisma.menuItem.update({
            where: { id: menuItem.id },
            data: { isAvailable: !menuItem.isAvailable }
        });

        await invalidateMenuCache(req.restaurantId);

        // Emit menu update event
        const io = req.app.get('io');
        if (io) {
            io.to(`restaurant_${req.restaurantId}`).emit('menu_updated', { type: 'availability', itemId: menuItem.id });
        }

        res.json({ menuItem: updated });
    } catch (error) {
        next(error);
    }
};

exports.toggleFeatured = async (req, res, next) => {
    try {
        const menuItem = await prisma.menuItem.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (!menuItem) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        const updated = await prisma.menuItem.update({
            where: { id: menuItem.id },
            data: { isFeatured: !menuItem.isFeatured }
        });

        await invalidateMenuCache(req.restaurantId);
        res.json({ menuItem: updated });
    } catch (error) {
        next(error);
    }
};

exports.uploadImage = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Lütfen bir resim dosyası yükleyin' });
        }

        const menuItem = await prisma.menuItem.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (!menuItem) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        // Upload to Cloudinary
        const result = await CloudinaryService.uploadImage(req.file.buffer, `qresto/restaurants/${req.restaurantId}/menu`);
        const imageUrl = result.secure_url;

        // If there was an old image, try to delete it
        if (menuItem.imageUrl) {
            const oldPublicId = CloudinaryService.getPublicIdFromUrl(menuItem.imageUrl);
            if (oldPublicId) {
                await CloudinaryService.deleteImage(oldPublicId).catch(() => {});
            }
        }

        // Update database
        const updated = await prisma.menuItem.update({
            where: { id: menuItem.id },
            data: { imageUrl }
        });

        await invalidateMenuCache(req.restaurantId);
        res.json({
            message: 'Resim başarıyla yüklendi',
            imageUrl: updated.imageUrl
        });
    } catch (error) {
        // Cloudinary yapılandırma hatası için daha açık mesaj
        if (error.statusCode === 503 || error.message?.includes('yapılandırılmamış')) {
            return res.status(503).json({
                error: 'Resim yükleme servisi yapılandırılmamış. Lütfen Cloudinary ayarlarınızı kontrol edin.'
            });
        }
        next(error);
    }
};

exports.deleteImage = async (req, res, next) => {
    try {
        const menuItem = await prisma.menuItem.findFirst({
            where: { id: parseInt(req.params.id), restaurantId: req.restaurantId }
        });

        if (!menuItem) {
            return res.status(404).json({ error: 'Ürün bulunamadı' });
        }

        if (menuItem.imageUrl) {
            const publicId = CloudinaryService.getPublicIdFromUrl(menuItem.imageUrl);
            if (publicId) {
                await CloudinaryService.deleteImage(publicId).catch(() => {});
            }
        }

        await prisma.menuItem.update({
            where: { id: menuItem.id },
            data: { imageUrl: null }
        });

        await invalidateMenuCache(req.restaurantId);
        res.json({ message: 'Görsel silindi' });
    } catch (error) {
        next(error);
    }
};
