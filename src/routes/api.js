import express from 'express';
import { AppError } from '../middleware/errorHandler.js';

const VALID_PAYMENT_METHODS = new Set(['cash', 'momo', 'card']);

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parsePositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`${fieldName} must be a positive integer`, 400);
  }
  return num;
}

function parseNonNegativeNumber(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldName} must be a non-negative number`, 400);
  }
  return num;
}

function requireNonEmptyString(value, fieldName) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(`${fieldName} is required`, 400);
  }
  return value.trim();
}

export function createApiRouter(store) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'freshmart-api',
      database: store.mode,
      timestamp: new Date().toISOString()
    });
  });

  router.get('/ready', asyncHandler(async (_req, res) => {
    await store.checkReady();
    res.json({ status: 'ready', database: store.mode });
  }));

  router.get('/branches', asyncHandler(async (_req, res) => {
    const branches = await store.listBranches();
    res.json({ branches });
  }));

  router.get('/products', asyncHandler(async (_req, res) => {
    const products = await store.listProducts();
    res.json({ products });
  }));

  router.post('/products', asyncHandler(async (req, res) => {
    const sku = requireNonEmptyString(req.body?.sku, 'sku');
    const name = requireNonEmptyString(req.body?.name, 'name');
    const category = requireNonEmptyString(req.body?.category, 'category');
    const unit = typeof req.body?.unit === 'string' && req.body.unit.trim() ? req.body.unit.trim() : 'pcs';
    const unitPrice = parseNonNegativeNumber(req.body?.unitPrice, 'unitPrice');
    const costPrice = parseNonNegativeNumber(req.body?.costPrice, 'costPrice');
    const initialStock = req.body?.initialStock !== undefined
      ? parseNonNegativeNumber(req.body.initialStock, 'initialStock')
      : 20;
    const reorderLevel = req.body?.reorderLevel !== undefined
      ? parseNonNegativeNumber(req.body.reorderLevel, 'reorderLevel')
      : 15;

    const product = await store.createProduct({
      sku,
      name,
      category,
      unit,
      unitPrice,
      costPrice,
      barcode: req.body?.barcode || null,
      initialStock,
      reorderLevel
    });
    res.status(201).json({ product });
  }));

  router.get('/inventory', asyncHandler(async (req, res) => {
    const branchId = req.query.branchId ? parsePositiveInt(req.query.branchId, 'branchId') : null;
    const lowStockOnly = req.query.lowStock === 'true';
    const inventory = await store.listInventory({ branchId, lowStockOnly });
    res.json({ inventory });
  }));

  router.patch('/inventory/:id', asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const quantity = req.body?.quantity !== undefined
      ? parseNonNegativeNumber(req.body.quantity, 'quantity')
      : undefined;
    const reorderLevel = req.body?.reorderLevel !== undefined
      ? parseNonNegativeNumber(req.body.reorderLevel, 'reorderLevel')
      : undefined;

    if (quantity === undefined && reorderLevel === undefined) {
      throw new AppError('Provide quantity or reorderLevel to update', 400);
    }

    const item = await store.updateInventory(id, { quantity, reorderLevel });
    res.json({ item });
  }));

  router.get('/customers', asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const customers = await store.listCustomers(search);
    res.json({ customers });
  }));

  router.post('/customers', asyncHandler(async (req, res) => {
    const fullName = requireNonEmptyString(req.body?.fullName, 'fullName');
    const phone = requireNonEmptyString(req.body?.phone, 'phone');
    const email = typeof req.body?.email === 'string' && req.body.email.trim() ? req.body.email.trim() : null;
    const customer = await store.createCustomer({ fullName, phone, email });
    res.status(201).json({ customer });
  }));

  router.get('/suppliers', asyncHandler(async (_req, res) => {
    const suppliers = await store.listSuppliers();
    res.json({ suppliers });
  }));

  router.get('/supplier-orders', asyncHandler(async (req, res) => {
    const branchId = req.query.branchId ? parsePositiveInt(req.query.branchId, 'branchId') : null;
    const orders = await store.listSupplierOrders({ branchId });
    res.json({ orders });
  }));

  router.post('/supplier-orders', asyncHandler(async (req, res) => {
    const branchId = parsePositiveInt(req.body?.branchId, 'branchId');
    const supplierId = parsePositiveInt(req.body?.supplierId, 'supplierId');
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

    if (!Array.isArray(req.body?.items) || req.body.items.length === 0) {
      throw new AppError('items must be a non-empty array', 400);
    }

    const items = req.body.items.map((it, idx) => ({
      productId: parsePositiveInt(it?.productId, `items[${idx}].productId`),
      quantity: parsePositiveInt(it?.quantity, `items[${idx}].quantity`),
      unitCost: it?.unitCost !== undefined
        ? parseNonNegativeNumber(it.unitCost, `items[${idx}].unitCost`)
        : undefined
    }));

    const order = await store.createSupplierOrder({ branchId, supplierId, items, notes });
    res.status(201).json({ order });
  }));

  router.patch('/supplier-orders/:id/receive', asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const order = await store.receiveSupplierOrder(id);
    res.json({ order });
  }));

  router.get('/sales', asyncHandler(async (req, res) => {
    const branchId = req.query.branchId ? parsePositiveInt(req.query.branchId, 'branchId') : null;
    const date = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : null;
    const sales = await store.listSales({ branchId, date });
    res.json({ sales });
  }));

  router.post('/sales', asyncHandler(async (req, res) => {
    const branchId = parsePositiveInt(req.body?.branchId, 'branchId');
    const customerId = req.body?.customerId ? parsePositiveInt(req.body.customerId, 'customerId') : null;
    const cashierName = typeof req.body?.cashierName === 'string' && req.body.cashierName.trim()
      ? req.body.cashierName.trim()
      : 'Cashier 1';
    const paymentMethod = requireNonEmptyString(req.body?.paymentMethod, 'paymentMethod').toLowerCase();

    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      throw new AppError('paymentMethod must be one of: cash, momo, card', 400);
    }

    if (!Array.isArray(req.body?.items) || req.body.items.length === 0) {
      throw new AppError('items must be a non-empty array', 400);
    }

    const items = req.body.items.map((it, idx) => ({
      productId: parsePositiveInt(it?.productId, `items[${idx}].productId`),
      quantity: parsePositiveInt(it?.quantity, `items[${idx}].quantity`)
    }));

    const redeemPoints = req.body?.redeemPoints !== undefined
      ? parseNonNegativeNumber(req.body.redeemPoints, 'redeemPoints')
      : 0;

    const sale = await store.createSale({
      branchId,
      customerId,
      cashierName,
      paymentMethod,
      items,
      redeemPoints
    });
    res.status(201).json({ sale });
  }));

  router.get('/reports/daily', asyncHandler(async (req, res) => {
    const branchId = req.query.branchId ? parsePositiveInt(req.query.branchId, 'branchId') : null;
    const date = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : null;
    const report = await store.getDailyReport({ branchId, date });
    res.json({ report });
  }));

  return router;
}
