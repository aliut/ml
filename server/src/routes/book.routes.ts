import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { getBooks, getBookById, createBook, updateBook, deleteBook, autoDescribeBook } from '../controllers/book.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';
import { Permission } from '@smart-library/shared';

const router = Router();
const upload = multer({ dest: path.join(__dirname, '..', '..', 'public', 'uploads') });

router.get('/', authenticate, getBooks);
router.get('/:id', authenticate, getBookById);

router.post('/auto-describe', authenticate, requirePermission(Permission.BOOK_CREATE), autoDescribeBook);
router.post('/', authenticate, requirePermission(Permission.BOOK_CREATE), upload.single('coverImage'), createBook);
router.put('/:id', authenticate, requirePermission(Permission.BOOK_UPDATE), upload.single('coverImage'), updateBook);
router.delete('/:id', authenticate, requirePermission(Permission.BOOK_DELETE), deleteBook);

export default router;
