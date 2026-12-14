import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { MemoryStore } from '../src/db/memoryStore.js';

describe('FreshMart REST API Integration Tests', () => {
  let app;

  beforeEach(() => {
    ({ app } = createApp(new MemoryStore()));
  });

  it('returns health and readiness checks plus 3 Kigali branches', async () => {
    const health = await request(app).get('/api/health').expect(200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.database, 'memory');

    await request(app).get('/api/ready').expect(200);

    const branches = await request(app).get('/api/branches').expect(200);
    assert.equal(branches.body.branches.length, 3);
  });

  it('completes POS checkout, deducts branch inventory, and updates loyalty points', async () => {
    const invBeforeRes = await request(app).get('/api/inventory?branchId=1').expect(200);
    const milkBefore = invBeforeRes.body.inventory.find((i) => i.productId === 1);
    assert.equal(milkBefore.quantity, 8);

    const saleRes = await request(app)
      .post('/api/sales')
      .send({
        branchId: 1,
        customerId: 1,
        cashierName: 'Alice',
        paymentMethod: 'momo',
        redeemPoints: 20,
        items: [{ productId: 1, quantity: 3 }]
      })
      .expect(201);

    const { sale } = saleRes.body;
    assert.equal(sale.subtotal, 4500);
    assert.equal(sale.pointsRedeemed, 20);
    assert.equal(sale.discountAmount, 1000);
    assert.equal(sale.totalAmount, 3500);
    assert.equal(sale.pointsEarned, 3);

    const invAfterRes = await request(app).get('/api/inventory?branchId=1').expect(200);
    const milkAfter = invAfterRes.body.inventory.find((i) => i.productId === 1);
    assert.equal(milkAfter.quantity, 5);
  });

  it('rejects POS checkout when branch stock is insufficient', async () => {
    const res = await request(app)
      .post('/api/sales')
      .send({
        branchId: 1,
        paymentMethod: 'cash',
        items: [{ productId: 1, quantity: 999 }]
      })
      .expect(409);

    assert.match(res.body.error, /Insufficient stock/);
  });

  it('creates and receives a supplier order and increments branch stock', async () => {
    const invBefore = await request(app).get('/api/inventory?branchId=2').expect(200);
    const riceBefore = invBefore.body.inventory.find((i) => i.productId === 3);
    assert.equal(riceBefore.quantity, 5);

    const createOrder = await request(app)
      .post('/api/supplier-orders')
      .send({
        branchId: 2,
        supplierId: 3,
        notes: 'Weekly rice replenishment',
        items: [{ productId: 3, quantity: 30 }]
      })
      .expect(201);

    const orderId = createOrder.body.order.id;
    assert.equal(createOrder.body.order.status, 'ordered');

    const receiveRes = await request(app)
      .patch(`/api/supplier-orders/${orderId}/receive`)
      .expect(200);
    assert.equal(receiveRes.body.order.status, 'received');

    const invAfter = await request(app).get('/api/inventory?branchId=2').expect(200);
    const riceAfter = invAfter.body.inventory.find((i) => i.productId === 3);
    assert.equal(riceAfter.quantity, 35);
  });

  it('produces accurate daily sales reporting summary', async () => {
    const reportRes = await request(app).get('/api/reports/daily').expect(200);
    const { report } = reportRes.body;
    assert.equal(report.summary.transactionCount, 2);
    assert.equal(report.summary.totalRevenue, 36800);
    assert.equal(report.byBranch.length, 3);
    assert.ok(report.topProducts.length > 0);
  });
});
