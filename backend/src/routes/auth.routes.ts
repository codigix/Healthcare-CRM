import { Router } from 'express';
import * as auth from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';

export const authRoutes = Router();
authRoutes.get('/dummy-logins', auth.departmentLogins);
authRoutes.post('/register', auth.register);
authRoutes.post('/login', auth.login);
authRoutes.get('/profile', authenticate, auth.profile);
authRoutes.put('/profile', authenticate, auth.updateProfile);
authRoutes.post('/change-password', authenticate, auth.changePassword);
