"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMembers = exports.updateProfile = exports.getMe = exports.logout = exports.refresh = exports.login = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const prisma_1 = require("../db/prisma");
const jwt_1 = require("../utils/jwt");
const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await prisma_1.prisma.user.findUnique({ where: { email } });
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        const isMatch = await bcrypt_1.default.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        const accessToken = (0, jwt_1.generateAccessToken)(user.id, user.role);
        const refreshToken = (0, jwt_1.generateRefreshToken)(user.id);
        // Save session in DB
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
        await prisma_1.prisma.userSession.create({
            data: {
                userId: user.id,
                refreshToken,
                expiresAt,
            },
        });
        res.json({
            accessToken,
            refreshToken,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    }
    catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
exports.login = login;
const refresh = async (req, res) => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) {
            return res.status(400).json({ error: 'Refresh token is required' });
        }
        // Verify token structure
        let payload;
        try {
            payload = (0, jwt_1.verifyRefreshToken)(refreshToken);
        }
        catch (error) {
            return res.status(401).json({ error: 'Invalid refresh token' });
        }
        // Check if session exists in DB
        const session = await prisma_1.prisma.userSession.findFirst({
            where: {
                refreshToken,
                userId: payload.userId,
                expiresAt: { gt: new Date() }
            },
            include: { user: true }
        });
        if (!session) {
            return res.status(401).json({ error: 'Session expired or invalid' });
        }
        const accessToken = (0, jwt_1.generateAccessToken)(session.userId, session.user.role);
        const newRefreshToken = (0, jwt_1.generateRefreshToken)(session.userId);
        // Rotate refresh token
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);
        await prisma_1.prisma.userSession.update({
            where: { id: session.id },
            data: { refreshToken: newRefreshToken, expiresAt },
        });
        res.json({ accessToken, refreshToken: newRefreshToken });
    }
    catch (error) {
        console.error('Refresh error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
exports.refresh = refresh;
const logout = async (req, res) => {
    try {
        const { refreshToken } = req.body;
        if (refreshToken) {
            await prisma_1.prisma.userSession.deleteMany({
                where: { refreshToken }
            });
        }
        res.json({ message: 'Logged out successfully' });
    }
    catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
exports.logout = logout;
const getMe = async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, name: true, email: true, role: true, studentId: true }
        });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        res.json(user);
    }
    catch (error) {
        console.error('GetMe error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
exports.getMe = getMe;
const updateProfile = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { name, email, password } = req.body;
        const data = {};
        if (name)
            data.name = name;
        if (email) {
            // Validate unique email
            const existing = await prisma_1.prisma.user.findFirst({
                where: { email, id: { not: userId } }
            });
            if (existing) {
                return res.status(400).json({ error: 'Email is already in use by another account' });
            }
            data.email = email;
        }
        if (password) {
            data.password = await bcrypt_1.default.hash(password, 10);
        }
        const updatedUser = await prisma_1.prisma.user.update({
            where: { id: userId },
            data,
            select: { id: true, name: true, email: true, role: true, studentId: true }
        });
        res.json(updatedUser);
    }
    catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ error: 'Failed to update profile' });
    }
};
exports.updateProfile = updateProfile;
const getMembers = async (req, res) => {
    try {
        const members = await prisma_1.prisma.user.findMany({
            where: { role: 'STUDENT' },
            select: { id: true, name: true, email: true, studentId: true, createdAt: true }
        });
        res.json(members);
    }
    catch (error) {
        console.error('Get members error:', error);
        res.status(500).json({ error: 'Failed to fetch members' });
    }
};
exports.getMembers = getMembers;
