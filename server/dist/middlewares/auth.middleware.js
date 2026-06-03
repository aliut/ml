"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = exports.authenticate = void 0;
const jwt_1 = require("../utils/jwt");
const shared_1 = require("@smart-library/shared");
const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const payload = (0, jwt_1.verifyAccessToken)(token);
        req.user = payload;
        next();
    }
    catch (error) {
        return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
};
exports.authenticate = authenticate;
const requirePermission = (permission) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Unauthorized: No user session' });
        }
        const userRole = req.user.role;
        const permissions = shared_1.RolePermissions[userRole] || [];
        if (!permissions.includes(permission)) {
            return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
        }
        next();
    };
};
exports.requirePermission = requirePermission;
