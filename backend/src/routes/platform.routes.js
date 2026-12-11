const express = require('express');
const router = express.Router();
const platformController = require('../controllers/platform.controller');
const { authenticatePlatform } = require('../middleware/authenticate');

// Public
router.post('/login', platformController.login);

// Protected with platform auth
router.use(authenticatePlatform);

// Overview Stats
router.get('/stats', platformController.getStats);

// Restaurants
router.get('/restaurants', platformController.getRestaurants);
router.get('/restaurants/:id', platformController.getRestaurantById);
router.get('/restaurants/:id/stats', platformController.getRestaurantStats);
router.patch('/restaurants/:id', platformController.updateRestaurant);

// Restaurant Fees (Abonelik Tahsilat)
router.get('/restaurants/:id/fees', platformController.getRestaurantFees);
router.post('/restaurants/:id/fees', platformController.createRestaurantFee);

// Restaurant Staff (Platform view & deactivate)
router.get('/restaurants/:id/staff', platformController.getRestaurantStaff);
router.patch('/restaurants/:id/staff/:staffId', platformController.deactivateRestaurantStaff);

// Packages (CRUD)
router.get('/packages', platformController.getPackages);
router.post('/packages', platformController.createPackage);
router.patch('/packages/:id', platformController.updatePackage);
router.delete('/packages/:id', platformController.deletePackage);

// Subscriptions (Dekontlar)
router.get('/subscriptions', platformController.getSubscriptions);
router.patch('/subscriptions/:id', platformController.updateSubscriptionStatus);

// Map
router.get('/map', platformController.getMap);

// Audit Logs
router.get('/audit', platformController.getAuditLogs);

// Platform Settings & Admin Profile
router.get('/settings', platformController.getSettings);
router.patch('/settings', platformController.updateSettings);
router.patch('/me/password', platformController.changePassword);

module.exports = router;
