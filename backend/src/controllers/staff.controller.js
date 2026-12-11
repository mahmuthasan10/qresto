const bcrypt = require('bcryptjs');
const Joi = require('joi');
const prisma = require('../config/database');
const { assertWithinPlan } = require('../services/planLimits');

const createStaffSchema = Joi.object({
    name: Joi.string().min(2).max(100).required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(6).max(100).required(),
    role: Joi.string().valid('manager', 'waiter', 'kitchen').required()
});

const updateStaffSchema = Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    role: Joi.string().valid('manager', 'waiter', 'kitchen').optional(),
    isActive: Joi.boolean().optional()
});

// GET /api/v1/staff
exports.getStaffList = async (req, res, next) => {
    try {
        const staff = await prisma.staff.findMany({
            where: { restaurantId: req.restaurantId },
            select: {
                id: true,
                restaurantId: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
                createdAt: true,
                updatedAt: true
            },
            orderBy: { createdAt: 'desc' }
        });

        res.json(staff);
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/staff
exports.createStaff = async (req, res, next) => {
    try {
        const { error, value } = createStaffSchema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0].message });
        }

        // Check plan limits
        await assertWithinPlan(req.restaurant, 'staff');

        // Check if email conflicts with any restaurant account
        const existingResto = await prisma.restaurant.findUnique({
            where: { email: value.email }
        });
        if (existingResto) {
            return res.status(409).json({ error: 'Bu e-posta adresi bir işletme hesabı olarak kayıtlı' });
        }

        // Check if email already used by another staff
        const existingStaff = await prisma.staff.findUnique({
            where: { email: value.email }
        });
        if (existingStaff) {
            return res.status(409).json({ error: 'Bu e-posta adresiyle kayıtlı personel zaten var' });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(value.password, salt);

        const newStaff = await prisma.staff.create({
            data: {
                restaurantId: req.restaurantId,
                name: value.name,
                email: value.email,
                passwordHash,
                role: value.role,
                isActive: true
            },
            select: {
                id: true,
                restaurantId: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
                createdAt: true
            }
        });

        // Audit log
        await prisma.auditLog.create({
            data: {
                actorType: req.role === 'owner' ? 'restaurant' : 'staff',
                actorId: req.staff?.id || req.restaurantId,
                restaurantId: req.restaurantId,
                action: 'staff.created',
                metadata: { staffId: newStaff.id, role: newStaff.role, email: newStaff.email }
            }
        });

        res.status(201).json({
            message: 'Personel başarıyla oluşturuldu',
            staff: newStaff
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/staff/:id
exports.updateStaff = async (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { error, value } = updateStaffSchema.validate(req.body);
        if (error) {
            return res.status(400).json({ error: error.details[0].message });
        }

        const existing = await prisma.staff.findFirst({
            where: { id, restaurantId: req.restaurantId }
        });

        if (!existing) {
            return res.status(404).json({ error: 'Personel bulunamadı' });
        }

        const updated = await prisma.staff.update({
            where: { id },
            data: value,
            select: {
                id: true,
                restaurantId: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
                updatedAt: true
            }
        });

        res.json({
            message: 'Personel güncellendi',
            staff: updated
        });
    } catch (error) {
        next(error);
    }
};
