"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventType = void 0;
var EventType;
(function (EventType) {
    EventType["DB_UPDATE"] = "DB_UPDATE";
    EventType["BOOK_BORROWED"] = "BOOK_BORROWED";
    EventType["BOOK_RETURNED"] = "BOOK_RETURNED";
    EventType["SYSTEM_TASK"] = "SYSTEM_TASK";
    EventType["AI_ACTION"] = "AI_ACTION";
})(EventType || (exports.EventType = EventType = {}));
