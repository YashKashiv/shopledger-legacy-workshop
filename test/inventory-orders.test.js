const assert = require('node:assert/strict');
const test = require('node:test');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

test('sellable stock excludes units held for wholesale quotes', () => {
  assert.equal(inventory.getSellableStock({ stock: 5, reserved: 2 }), 3);
  assert.equal(inventory.getSellableStock({ stock: 1, reserved: 2 }), 0);
});

test('a sale below the sellable stock deducts physical stock only', () => {
  const product = { id: 1, name: 'Rice', stock: 5, reserved: 2 };
  const items = [{ id: product.id, qty: 2 }];

  assert.deepEqual(inventory.check([product], items), { ok: true });
  inventory.reserve([product], items);

  assert.equal(product.stock, 3);
  assert.equal(product.reserved, 2);
  assert.equal(inventory.getSellableStock(product), 1);
});

test('a sale of the last sellable unit succeeds', () => {
  const product = { id: 1, name: 'Rice', stock: 3, reserved: 2 };

  assert.equal(inventory.getSellableStock(product), 1);
  assert.deepEqual(inventory.check([product], [{ id: product.id, qty: 1 }]), { ok: true });
});

test('two lines for the same product cannot oversell its last unit', () => {
  const product = { id: 1, name: 'Rice', stock: 3, reserved: 2 };
  const items = [{ id: 1, qty: 1 }, { id: product.id, qty: 1 }];

  assert.equal(inventory.check([product], items).ok, false);
});

test('cancellation restores physical stock for an order line with id', () => {
  const product = { id: 1, name: 'Rice', stock: 5, reserved: 2 };
  const db = { products: [product], orders: [], nextOrderId: 1 };
  const items = [{ id: product.id, qty: 2 }];

  inventory.reserve(db.products, items);
  const order = orders.add(db, { items, date: '2026-11-29' });
  const result = orders.cancel(db, order.id, 'Customer request');

  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.cancelReason, 'Customer request');
  assert.equal(product.stock, 5);
  assert.equal(product.reserved, 2);
  assert.equal(inventory.getSellableStock(product), 3);
});

test('CURRENT BEHAVIOUR: a cancellation line with productId reduces reserved units only', () => {
  const product = { id: 1, name: 'Rice', stock: 3, reserved: 2 };
  const db = { products: [product], orders: [], nextOrderId: 1 };
  const items = [{ productId: product.id, qty: 1 }];
  const order = orders.add(db, { items, date: '2026-11-29' });

  assert.equal(orders.cancel(db, order.id).ok, true);
  assert.equal(product.stock, 3);
  assert.equal(product.reserved, 1);
  assert.equal(inventory.getSellableStock(product), 2);
});
