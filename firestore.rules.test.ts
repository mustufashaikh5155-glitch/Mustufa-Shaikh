// Verification suite definition for Pizza House Firestore Security Rules
export const DIRTY_DOZEN_CASES = [
  { name: 'Guest read order PII', operation: 'get', path: 'orders/ord-1', auth: null, expected: 'PERMISSION_DENIED' },
  { name: 'Guest list orders scrape', operation: 'list', path: 'orders', auth: null, expected: 'PERMISSION_DENIED' },
  { name: 'Order status shortcut on create', operation: 'create', path: 'orders/ord-bad-1', payload: { status: 'delivered' }, expected: 'PERMISSION_DENIED' },
  { name: 'Order UID spoofing', operation: 'create', path: 'orders/ord-bad-2', auth: { uid: 'userA' }, payload: { userId: 'userB' }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection', operation: 'create', path: 'orders/ord-bad-3', payload: { isAdminApproved: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Oversized document ID poisoning', operation: 'create', path: `orders/${'a'.repeat(200)}`, expected: 'PERMISSION_DENIED' },
  { name: 'Unverified admin email spoof', operation: 'list', path: 'contactMessages', auth: { email: 'mustufashaikh5155@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { name: 'Self-assigned admin escalation', operation: 'create', path: 'admins/userA', auth: { uid: 'userA' }, expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin pizza price tampering', operation: 'update', path: 'pizzas/pizza-1', auth: { uid: 'userA' }, payload: { price: 0.01 }, expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin contact message read', operation: 'list', path: 'contactMessages', auth: { uid: 'userA' }, expected: 'PERMISSION_DENIED' },
  { name: 'Client-forged order timestamp', operation: 'create', path: 'orders/ord-bad-4', payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: 'Empty cart items array', operation: 'create', path: 'orders/ord-bad-5', payload: { items: [] }, expected: 'PERMISSION_DENIED' },
] as const;
