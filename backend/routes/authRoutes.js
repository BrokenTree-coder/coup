const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middlewares/authMiddleware');
const {
    validateRegisterBody,
    validateLoginBody
} = require('../validators/authValidator');

router.post('/auth/register', validateRegisterBody, authController.handleRegister);
router.post('/auth/login', validateLoginBody, authController.handleLogin);
router.get('/auth/me', authMiddleware, authController.handleMe);

module.exports = router;
