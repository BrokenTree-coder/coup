const express = require('express');
const defaultAuthController = require('../controllers/authController');
const authMiddleware = require('../middlewares/authMiddleware');
const {
    validateRegisterBody,
    validateLoginBody
} = require('../validators/authValidator');

function createAuthRoutes({ authController = defaultAuthController } = {}) {
    const router = express.Router();

    router.post('/auth/register', validateRegisterBody, authController.handleRegister);
    router.post('/auth/login', validateLoginBody, authController.handleLogin);
    router.get('/auth/me', authMiddleware, authController.handleMe);

    return router;
}

const defaultRouter = createAuthRoutes();
defaultRouter.createAuthRoutes = createAuthRoutes;

module.exports = defaultRouter;
