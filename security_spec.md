# Pizza House Security Specification

## 1. Data Invariants
1. Public catalog collections (`categories`, `pizzas`, `offers`, `branches`, `reviews`, `settings`) are readable by storefront visitors and writable exclusively by verified administrators.
2. Customer `orders` contain PII (`customerName`, `customerPhone`, `deliveryAddress`). Unauthenticated users may create new `pending` orders with `userId == 'guest'`, and authenticated users must match `userId == request.auth.uid`. Nobody except an Admin or the authenticated order owner may read an order; `list` queries are strictly bound by `isAdmin()` or `resource.data.userId == request.auth.uid`.
3. Customer `contactMessages` contain PII (`name`, `email`, `phone`, `message`). Public visitors may only `create` messages with `status == 'unread'` and `createdAt == request.time`. Only verified Admins may read, list, update, or delete inquiries.
4. Admin privileges require either verified email matching the bootstrapped owner or an existing document in `/admins/{uid}` with `email_verified == true`.
5. All document IDs must match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), all strings enforce explicit `.size()` bounds, and all timestamps enforce `request.time`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Guest Read PII Leak**: Unauthenticated `get(/orders/ord-1)` -> `PERMISSION_DENIED`
2. **Guest List Orders Scraping**: Unauthenticated `list(/orders)` -> `PERMISSION_DENIED`
3. **Order Status Forgery on Create**: Create order with `status: "delivered"` -> `PERMISSION_DENIED`
4. **UID Spoofing on Order Create**: Signed-in user A creates order with `userId: "userB"` -> `PERMISSION_DENIED`
5. **Shadow Field Injection on Order**: Create order with extra `isAdminApproved: true` -> `PERMISSION_DENIED`
6. **Oversized ID Poisoning**: Create order at `/orders/${"a".repeat(200)}` -> `PERMISSION_DENIED`
7. **Unverified Admin Email Spoof**: Token with admin email and `email_verified: false` reads `/contactMessages` -> `PERMISSION_DENIED`
8. **Self-Assigned Admin Escalation**: Signed-in non-admin writes `/admins/${uid}` -> `PERMISSION_DENIED`
9. **Public Price Tampering**: Signed-in non-admin updates `/pizzas/pizza-1` `price: 0.01` -> `PERMISSION_DENIED`
10. **Contact Inquiry PII Leak**: Signed-in non-admin `list(/contactMessages)` -> `PERMISSION_DENIED`
11. **Timestamp Forgery**: Create order with client-forged `createdAt` in past -> `PERMISSION_DENIED`
12. **Empty Cart Order**: Create order with `items: []` -> `PERMISSION_DENIED`
