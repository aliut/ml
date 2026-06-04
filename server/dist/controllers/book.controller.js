"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.autoDescribeBook = exports.deleteBook = exports.updateBook = exports.createBook = exports.getBookById = exports.getBooks = void 0;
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
const fetchBookDetails = async (title, author) => {
    // 1. Try DuckDuckGo Web search first for general book details
    try {
        const query = `${title} ${author} book summary details`;
        const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9',
            }
        });
        if (response.ok) {
            const html = await response.text();
            const results = [];
            const titleRegex = /<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/gi;
            const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
            let titleMatch;
            let snippetMatch;
            titleRegex.lastIndex = 0;
            snippetRegex.lastIndex = 0;
            while (results.length < 3) {
                titleMatch = titleRegex.exec(html);
                snippetMatch = snippetRegex.exec(html);
                if (!titleMatch || !snippetMatch)
                    break;
                const rTitle = titleMatch[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
                const rSnippet = snippetMatch[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
                if (rTitle && rSnippet) {
                    results.push(`- **${rTitle}**\n  ${rSnippet}`);
                }
            }
            if (results.length > 0) {
                return `Web Search Results for "${title}" by ${author}:\n\n` + results.join('\n\n');
            }
        }
    }
    catch (error) {
        console.error('DuckDuckGo search in fetchBookDetails failed:', error.message);
    }
    // 2. Try OpenLibrary Search as a fallback
    try {
        const q = `${title} ${author}`;
        const searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=1`;
        const searchRes = await fetch(searchUrl);
        if (searchRes.ok) {
            const searchData = await searchRes.json();
            if (searchData.docs && searchData.docs.length > 0) {
                const doc = searchData.docs[0];
                const key = doc.key;
                const workUrl = `https://openlibrary.org${key}.json`;
                const workRes = await fetch(workUrl);
                let description = '';
                if (workRes.ok) {
                    const workData = await workRes.json();
                    if (workData.description) {
                        if (typeof workData.description === 'string') {
                            description = workData.description;
                        }
                        else if (workData.description.value) {
                            description = workData.description.value;
                        }
                    }
                }
                const firstPublishYear = doc.first_publish_year ? `First published: ${doc.first_publish_year}.` : '';
                const subjects = doc.subject ? `Subjects: ${doc.subject.slice(0, 5).join(', ')}.` : '';
                return `Book Info from OpenLibrary:
Title: ${doc.title}
Author: ${doc.author_name?.join(', ') || author}
Year: ${firstPublishYear}
Subjects: ${subjects}
Description: ${description || 'Not available'}`;
            }
        }
    }
    catch (err) {
        console.error('OpenLibrary fetch failed:', err.message);
    }
    // 3. Fallback to Wikipedia Search API
    try {
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(title + ' ' + author)}&format=json&origin=*`;
        const wikiRes = await fetch(wikiUrl);
        if (wikiRes.ok) {
            const data = await wikiRes.json();
            if (data.query && data.query.search && data.query.search.length > 0) {
                const bestMatch = data.query.search[0];
                return `Book Info from Wikipedia:
Title: ${title}
Author: ${author}
Summary: ${bestMatch.snippet.replace(/<[^>]*>/g, '')}`;
            }
        }
    }
    catch (err) {
        console.error('Wiki description fetch failed:', err.message);
    }
    return `No detailed information found online for "${title}" by ${author}. Write a generic, high-quality, professional library catalog description for this book.`;
};
const aiProvider_service_1 = require("../services/aiProvider.service");
const autoDescribeBook = async (req, res) => {
    try {
        const { title, author } = req.body;
        if (!title || !author) {
            return res.status(400).json({ error: 'Book title and author are required.' });
        }
        // Fetch details from the web using fetch helper
        const rawDetails = await fetchBookDetails(title, author);
        const messages = [
            {
                role: 'system',
                content: 'You are a professional cataloger for Bibliotheca. Write a highly precise, engaging, and short description (exactly 1-2 sentences, maximum 40-50 words) suitable for a library catalog card based on the provided details. Write only the plain text description. Do not include headers, tags, bullet points, introduction, or citation. Do not mention that you searched the web or are an AI.'
            },
            {
                role: 'user',
                content: `Raw Details:\n${rawDetails}\n\nGenerate the description for the book "${title}" by ${author}:`
            }
        ];
        const dummyConversationId = `auto-desc-${Date.now()}`;
        const description = await aiProvider_service_1.aiProvider.generateResponse(dummyConversationId, messages);
        res.json({ description: description.trim() });
    }
    catch (error) {
        console.error('Auto-description generation failed:', error.message);
        res.status(500).json({ error: `Failed to auto-generate description: ${error.message}` });
    }
};
exports.autoDescribeBook = autoDescribeBook;
