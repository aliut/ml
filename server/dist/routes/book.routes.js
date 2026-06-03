"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const book_controller_1 = require("../controllers/book.controller");
const auth_middleware_1 = require("../middlewares/auth.middleware");
const shared_1 = require("@smart-library/shared");
const router = (0, express_1.Router)();
const upload = (0, multer_1.default)({ dest: path_1.default.join(__dirname, '..', '..', 'public', 'uploads') });
router.get('/', auth_middleware_1.authenticate, book_controller_1.getBooks);
router.get('/:id', auth_middleware_1.authenticate, book_controller_1.getBookById);
router.post('/', auth_middleware_1.authenticate, (0, auth_middleware_1.requirePermission)(shared_1.Permission.BOOK_CREATE), upload.single('coverImage'), book_controller_1.createBook);
router.put('/:id', auth_middleware_1.authenticate, (0, auth_middleware_1.requirePermission)(shared_1.Permission.BOOK_UPDATE), upload.single('coverImage'), book_controller_1.updateBook);
router.delete('/:id', auth_middleware_1.authenticate, (0, auth_middleware_1.requirePermission)(shared_1.Permission.BOOK_DELETE), book_controller_1.deleteBook);
exports.default = router;
