"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteBook = exports.updateBook = exports.createBook = exports.getBookById = exports.getBooks = void 0;
const prisma_1 = require("../db/prisma");
const getBooks = async (req, res) => {
    try {
        const books = await prisma_1.prisma.book.findMany({
            where: { deletedAt: null },
            include: { copies: true },
        });
        res.json(books);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch books' });
    }
};
exports.getBooks = getBooks;
const getBookById = async (req, res) => {
    try {
        const { id } = req.params;
        const book = await prisma_1.prisma.book.findUnique({
            where: { id, deletedAt: null },
            include: { copies: true },
        });
        if (!book)
            return res.status(404).json({ error: 'Book not found' });
        res.json(book);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch book' });
    }
};
exports.getBookById = getBookById;
const createBook = async (req, res) => {
    try {
        const { sku, title, author, genre, tags, description, shelfRow, shelfNumber, initialCopies } = req.body;
        const coverImage = req.file ? `/uploads/${req.file.filename}` : null;
        const book = await prisma_1.prisma.$transaction(async (tx) => {
            const newBook = await tx.book.create({
                data: {
                    sku, title, author, genre, tags, description, coverImage, shelfRow, shelfNumber,
                },
            });
            if (initialCopies && parseInt(initialCopies) > 0) {
                const copiesData = Array.from({ length: parseInt(initialCopies) }).map((_, i) => ({
                    bookId: newBook.id,
                    copyNumber: `C${newBook.id.substring(0, 4)}-${String(i + 1).padStart(3, '0')}`,
                    status: 'AVAILABLE'
                }));
                await tx.bookCopy.createMany({ data: copiesData });
            }
            return newBook;
        });
        res.status(201).json(book);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to create book' });
    }
};
exports.createBook = createBook;
const updateBook = async (req, res) => {
    try {
        const { id } = req.params;
        // Only extract valid Book schema fields to prevent Prisma errors
        const { sku, title, author, genre, tags, description, shelfRow, shelfNumber } = req.body;
        const data = {};
        if (sku !== undefined)
            data.sku = sku;
        if (title !== undefined)
            data.title = title;
        if (author !== undefined)
            data.author = author;
        if (genre !== undefined)
            data.genre = genre;
        if (tags !== undefined)
            data.tags = tags;
        if (description !== undefined)
            data.description = description;
        if (shelfRow !== undefined)
            data.shelfRow = shelfRow;
        if (shelfNumber !== undefined)
            data.shelfNumber = shelfNumber;
        if (req.file)
            data.coverImage = `/uploads/${req.file.filename}`;
        const updatedBook = await prisma_1.prisma.book.update({
            where: { id },
            data,
        });
        res.json(updatedBook);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update book' });
    }
};
exports.updateBook = updateBook;
const deleteBook = async (req, res) => {
    try {
        const { id } = req.params;
        const borrowedCopy = await prisma_1.prisma.bookCopy.findFirst({
            where: {
                bookId: id,
                status: 'BORROWED'
            }
        });
        if (borrowedCopy) {
            return res.status(400).json({ error: 'Cannot delete book because some copies are currently borrowed.' });
        }
        await prisma_1.prisma.book.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
        res.json({ message: 'Book deleted' });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to delete book' });
    }
};
exports.deleteBook = deleteBook;
