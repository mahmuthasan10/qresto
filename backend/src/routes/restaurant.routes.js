const express = require('express');
const router = express.Router();
const restaurantController = require('../controllers/restaurant.controller');
const { authenticate, requireRole } = require('../middleware/authenticate');

// All routes require authentication
router.use(authenticate);

// GET /api/v1/restaurant/profile
router.get('/profile', restaurantController.getProfile);

// PUT /api/v1/restaurant/profile (Owner only)
router.put('/profile', requireRole('owner'), restaurantController.updateProfile);

// PATCH /api/v1/restaurant/location (Owner only)
router.patch('/location', requireRole('owner'), restaurantController.updateLocation);

// PATCH /api/v1/restaurant/settings (Owner only)
router.patch('/settings', requireRole('owner'), restaurantController.updateSettings);

// GET /api/v1/restaurant/stats
router.get('/stats', restaurantController.getStats);

// GET /api/v1/restaurant/stats/daily
router.get('/stats/daily', restaurantController.getDailyStats);

// POST /api/v1/restaurant/subscription (Owner only)
router.post('/subscription', requireRole('owner'), restaurantController.createSubscription);

// GET /api/v1/restaurant/subscription
router.get('/subscription', restaurantController.getSubscription);

module.exports = router;
