import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create Library Settings
  await prisma.librarySettings.create({
    data: {
      libraryName: 'Smart Library',
      borrowDuration: 14,
      fineRate: 0.5,
      maxBooks: 5,
      renewalLimits: 2,
      activeAIProvider: 'LMStudio',
      aiEndpoint: 'http://localhost:1234/v1',
      aiModel: 'local-model',
      aiTemperature: 0.7,
      aiMaxTokens: 1000,
      enableAI: true,
      enableVisualizer: true,
      enableNotifications: true,
      maintenanceMode: false,
    },
  });

  // Create Users
  const adminPassword = await bcrypt.hash('Admin@1234', 10);
  const admin = await prisma.user.create({
    data: {
      name: 'System Admin',
      email: 'admin@library.com',
      password: adminPassword,
      role: 'LIBRARIAN',
    },
  });

  const studentPassword = await bcrypt.hash('Student@1234', 10);
  const student = await prisma.user.create({
    data: {
      name: 'Ali Hassan',
      email: 'ali@library.com',
      password: studentPassword,
      role: 'STUDENT',
      studentId: '22F-0123',
    },
  });

  // Create 20 Books with Copies
  const genres = ['Fiction', 'Technology', 'History', 'Psychology', 'Philosophy', 'Self-Help'];
  
  for (let i = 1; i <= 20; i++) {
    const book = await prisma.book.create({
      data: {
        sku: `SKU-${1000 + i}`,
        title: `Library Book Title ${i}`,
        author: `Author ${i}`,
        genre: genres[i % genres.length],
        tags: `["tag1", "tag2"]`,
        description: `This is a fascinating description for book ${i}.`,
        shelfRow: `Row-${String.fromCharCode(65 + (i % 5))}`,
        shelfNumber: `Shelf-${(i % 10) + 1}`,
        copies: {
          create: [
            { copyNumber: `C${i}-001`, status: 'AVAILABLE' },
            { copyNumber: `C${i}-002`, status: i % 3 === 0 ? 'BORROWED' : 'AVAILABLE' },
            { copyNumber: `C${i}-003`, status: 'AVAILABLE' },
          ],
        },
      },
      include: {
        copies: true,
      },
    });

    // Create some existing data
    if (i === 3) { // Active borrow
      const borrowedCopy = book.copies.find(c => c.status === 'BORROWED');
      if (borrowedCopy) {
        await prisma.borrow.create({
          data: {
            userId: student.id,
            bookCopyId: borrowedCopy.id,
            status: 'ACTIVE',
            borrowedAt: new Date(),
            dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days from now
          },
        });
      }
    }

    if (i === 6) { // Overdue borrow
      const borrowedCopy = book.copies.find(c => c.status === 'BORROWED');
      if (borrowedCopy) {
        await prisma.borrow.create({
          data: {
            userId: student.id,
            bookCopyId: borrowedCopy.id,
            status: 'OVERDUE',
            borrowedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000), // 20 days ago
            dueDate: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), // Due 6 days ago
            fineAmount: 3.0,
          },
        });
      }
    }

    if (i === 9) { // Wishlist
      await prisma.wishlist.create({
        data: {
          userId: student.id,
          bookId: book.id,
        },
      });
    }
  }

  // Create notifications
  await prisma.notification.create({
    data: {
      userId: student.id,
      type: 'OVERDUE',
      title: 'Book Overdue',
      message: 'Library Book Title 6 is overdue. Please return it.',
      status: 'UNREAD',
    },
  });

  // Create a chat history
  const conversation = await prisma.chatConversation.create({
    data: {
      userId: student.id,
      messages: {
        create: [
          { role: 'user', content: 'Do you have any books on Technology?', providerUsed: null },
          { role: 'assistant', content: 'Yes, we have several books on Technology. Library Book Title 2 is available.', providerUsed: 'LMStudio' },
        ],
      },
    },
  });

  console.log('Seeding complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
