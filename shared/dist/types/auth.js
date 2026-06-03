"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RolePermissions = exports.Permission = void 0;
var Permission;
(function (Permission) {
    Permission["BOOK_READ"] = "BOOK_READ";
    Permission["BOOK_CREATE"] = "BOOK_CREATE";
    Permission["BOOK_UPDATE"] = "BOOK_UPDATE";
    Permission["BOOK_DELETE"] = "BOOK_DELETE";
    Permission["BORROW_APPROVE"] = "BORROW_APPROVE";
    Permission["BORROW_REJECT"] = "BORROW_REJECT";
    Permission["USER_MANAGE"] = "USER_MANAGE";
    Permission["SETTINGS_MANAGE"] = "SETTINGS_MANAGE";
    Permission["BORROW_CREATE"] = "BORROW_CREATE";
    Permission["WISHLIST_MANAGE"] = "WISHLIST_MANAGE";
})(Permission || (exports.Permission = Permission = {}));
exports.RolePermissions = {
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
