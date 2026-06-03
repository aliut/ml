export enum Permission {
  BOOK_READ = 'BOOK_READ',
  BOOK_CREATE = 'BOOK_CREATE',
  BOOK_UPDATE = 'BOOK_UPDATE',
  BOOK_DELETE = 'BOOK_DELETE',
  BORROW_APPROVE = 'BORROW_APPROVE',
  BORROW_REJECT = 'BORROW_REJECT',
  USER_MANAGE = 'USER_MANAGE',
  SETTINGS_MANAGE = 'SETTINGS_MANAGE',
  BORROW_CREATE = 'BORROW_CREATE',
  WISHLIST_MANAGE = 'WISHLIST_MANAGE'
}

export const RolePermissions: Record<string, Permission[]> = {
  LIBRARIAN: [
    Permission.BOOK_READ,
    Permission.BOOK_CREATE,
    Permission.BOOK_UPDATE,
    Permission.BOOK_DELETE,
    Permission.BORROW_APPROVE,
    Permission.BORROW_REJECT,
    Permission.USER_MANAGE,
    Permission.SETTINGS_MANAGE,
    Permission.BORROW_CREATE,
    Permission.WISHLIST_MANAGE
  ],
  STUDENT: [
    Permission.BOOK_READ,
    Permission.BORROW_CREATE,
    Permission.WISHLIST_MANAGE
  ]
};
