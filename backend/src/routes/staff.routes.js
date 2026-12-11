const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staff.controller');
const { authenticate, requireRole } = require('../middleware/authenticate');

// All staff endpoints require authentication and owner role
router.use(authenticate);
router.use(requireRole('owner'));

router.get('/', staffController.getStaffList);
router.post('/', staffController.createStaff);
router.patch('/:id', staffController.updateStaff);

module.exports = router;
