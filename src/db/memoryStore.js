import { AppError } from '../middleware/errorHandler.js';
import {
  calculateLoyaltyTier,
  calculatePointsEarned,
  calculateRedemption
} from '../utils/loyalty.js';
import { buildDailyReportSummary } from '../utils/reporting.js';

function createInitialData() {
  const now = new Date().toISOString();
  const todayDate = now.slice(0, 10);

  const branches = [
    { id: 1, code: 'KGL-KH', name: 'Kigali Heights Branch', location: 'KG 7 Ave, Kimihurura, Kigali', phone: '+250 788 100 101' },
    { id: 2, code: 'KGL-NC', name: 'Nyarugenge Central Branch', location: 'KN 4 Ave, Downtown, Kigali', phone: '+250 788 100 102' },
    { id: 3, code: 'KGL-RG', name: 'Remera Giporoso Branch', location: 'KG 11 Ave, Remera, Kigali', phone: '+250 788 100 103' }
  ];

  const products = [
    { id: 1, sku: 'FM-1001', name: 'Inyange Fresh Milk 1L', category: 'Dairy', unit: 'carton', unitPrice: 1500, costPrice: 1150, barcode: '6161100100011' },
    { id: 2, sku: 'FM-1002', name: 'Akandi Mineral Water 1.5L', category: 'Beverages', unit: 'bottle', unitPrice: 700, costPrice: 450, barcode: '6161100100028' },
    { id: 3, sku: 'FM-1003', name: 'Basmati Rice 5kg', category: 'Grains & Staples', unit: 'bag', unitPrice: 11500, costPrice: 9200, barcode: '6161100100035' },
    { id: 4, sku: 'FM-1004', name: 'Rwandan Arabica Coffee 250g', category: 'Beverages', unit: 'pack', unitPrice: 6500, costPrice: 4800, barcode: '6161100100042' },
    { id: 5, sku: 'FM-1005', name: 'Fresh Kigali Avocados', category: 'Fresh Produce', unit: 'kg', unitPrice: 1800, costPrice: 1200, barcode: '6161100100059' },
    { id: 6, sku: 'FM-1006', name: 'Golden Sunflower Oil 2L', category: 'Pantry', unit: 'bottle', unitPrice: 6800, costPrice: 5400, barcode: '6161100100066' },
    { id: 7, sku: 'FM-1007', name: 'Kabuye Brown Sugar 1kg', category: 'Pantry', unit: 'pack', unitPrice: 1900, costPrice: 1450, barcode: '6161100100073' },
    { id: 8, sku: 'FM-1008', name: 'Artisan Whole Wheat Bread', category: 'Bakery', unit: 'loaf', unitPrice: 2200, costPrice: 1500, barcode: '6161100100080' },
    { id: 9, sku: 'FM-1009', name: 'Farm Fresh Eggs (Tray of 30)', category: 'Dairy', unit: 'tray', unitPrice: 5500, costPrice: 4300, barcode: '6161100100097' },
    { id: 10, sku: 'FM-1010', name: 'Fresh Tilapia Fillet 1kg', category: 'Meat & Fish', unit: 'kg', unitPrice: 8500, costPrice: 6700, barcode: '6161100100103' },
    { id: 11, sku: 'FM-1011', name: 'Azam Wheat Flour 2kg', category: 'Grains & Staples', unit: 'pack', unitPrice: 3400, costPrice: 2600, barcode: '6161100100110' },
    { id: 12, sku: 'FM-1012', name: 'Fresh Roma Tomatoes', category: 'Fresh Produce', unit: 'kg', unitPrice: 1400, costPrice: 900, barcode: '6161100100127' }
  ];

  const lowStockPairs = new Set(['1:1', '1:8', '2:3', '2:10', '3:4', '3:9']);
  const lowQtyMap = { '1:1': 8, '1:8': 8, '2:3': 5, '2:10': 5, '3:4': 6, '3:9': 6 };

  const inventory = [];
  let invId = 1;
  for (const branch of branches) {
    for (const product of products) {
      const key = `${branch.id}:${product.id}`;
      inventory.push({
        id: invId++,
        branchId: branch.id,
        productId: product.id,
        quantity: lowStockPairs.has(key) ? lowQtyMap[key] : 45,
        reorderLevel: 15,
        updatedAt: now
      });
    }
  }

  const customers = [
    { id: 1, loyaltyCode: 'LOY-1001', fullName: 'Aline Uwimana', phone: '+250 788 234 561', email: 'aline.uwimana@example.rw', points: 420, tier: 'Gold', totalSpent: 420000, createdAt: now },
    { id: 2, loyaltyCode: 'LOY-1002', fullName: 'Jean Paul Habimana', phone: '+250 788 345 672', email: 'jp.habimana@example.rw', points: 185, tier: 'Silver', totalSpent: 185000, createdAt: now },
    { id: 3, loyaltyCode: 'LOY-1003', fullName: 'Diane Mukamana', phone: '+250 788 456 783', email: 'diane.m@example.rw', points: 65, tier: 'Bronze', totalSpent: 65000, createdAt: now },
    { id: 4, loyaltyCode: 'LOY-1004', fullName: 'Eric Ndayisaba', phone: '+250 788 567 894', email: 'eric.ndayisaba@example.rw', points: 290, tier: 'Silver', totalSpent: 290000, createdAt: now }
  ];

  const suppliers = [
    { id: 1, name: 'Inyange Industries Ltd', contactName: 'Claudine Ingabire', phone: '+250 788 800 201', email: 'orders@inyange.rw', leadTimeDays: 1 },
    { id: 2, name: 'Kigali Fresh Produce Co.', contactName: 'Patrick Mugisha', phone: '+250 788 800 202', email: 'supply@kigalifresh.rw', leadTimeDays: 1 },
    { id: 3, name: 'East Africa Grains Ltd', contactName: 'Samuel Nkurunziza', phone: '+250 788 800 203', email: 'sales@eagrains.rw', leadTimeDays: 3 },
    { id: 4, name: 'Rwanda Highland Coffee & Pantry', contactName: 'Grace Uwase', phone: '+250 788 800 204', email: 'trade@rwandahighland.rw', leadTimeDays: 2 }
  ];

  const supplierOrders = [
    {
      id: 1,
      orderNumber: 'PO-2026-0001',
      branchId: 1,
      supplierId: 1,
      status: 'ordered',
      totalCost: 57500,
      notes: 'Urgent milk restock for Kigali Heights',
      orderedAt: now,
      receivedAt: null,
      items: [{ productId: 1, quantity: 50, unitCost: 1150 }]
    }
  ];

  const sales = [
    {
      id: 1,
      receiptNumber: 'RCP-2026-0001',
      branchId: 1,
      customerId: 1,
      cashierName: 'Grace K.',
      paymentMethod: 'momo',
      subtotal: 20000,
      discountAmount: 0,
      totalAmount: 20000,
      pointsEarned: 20,
      pointsRedeemed: 0,
      createdAt: `${todayDate}T09:15:00.000Z`,
      items: [
        { productId: 1, quantity: 2, unitPrice: 1500, lineTotal: 3000 },
        { productId: 10, quantity: 2, unitPrice: 8500, lineTotal: 17000 }
      ]
    },
    {
      id: 2,
      receiptNumber: 'RCP-2026-0002',
      branchId: 2,
      customerId: 2,
      cashierName: 'Bosco M.',
      paymentMethod: 'cash',
      subtotal: 16800,
      discountAmount: 0,
      totalAmount: 16800,
      pointsEarned: 16,
      pointsRedeemed: 0,
      createdAt: `${todayDate}T10:30:00.000Z`,
      items: [
        { productId: 3, quantity: 1, unitPrice: 11500, lineTotal: 11500 },
        { productId: 5, quantity: 2, unitPrice: 1800, lineTotal: 3600 },
        { productId: 2, quantity: 2, unitPrice: 700, lineTotal: 1400 }
      ]
    }
  ];

  return { branches, products, inventory, customers, suppliers, supplierOrders, sales };
}

export class MemoryStore {
  constructor() {
    this.mode = 'memory';
    this.data = createInitialData();
  }

  async checkReady() {
    return true;
  }

  async listBranches() {
    return [...this.data.branches];
  }

  async listProducts() {
    return [...this.data.products];
  }

  async createProduct({ sku, name, category, unit = 'pcs', unitPrice, costPrice, barcode = null, initialStock = 20, reorderLevel = 15 }) {
    if (this.data.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      throw new AppError(`Product with SKU ${sku} already exists`, 409);
    }
    const nextId = Math.max(0, ...this.data.products.map((p) => p.id)) + 1;
    const product = {
      id: nextId,
      sku: sku.trim(),
      name: name.trim(),
      category: category.trim(),
      unit: unit.trim(),
      unitPrice: Number(unitPrice),
      costPrice: Number(costPrice),
      barcode
    };
    this.data.products.push(product);

    const now = new Date().toISOString();
    let invId = Math.max(0, ...this.data.inventory.map((i) => i.id)) + 1;
    for (const branch of this.data.branches) {
      this.data.inventory.push({
        id: invId++,
        branchId: branch.id,
        productId: product.id,
        quantity: Number(initialStock),
        reorderLevel: Number(reorderLevel),
        updatedAt: now
      });
    }
    return product;
  }

  async listInventory({ branchId = null, lowStockOnly = false } = {}) {
    const branchMap = new Map(this.data.branches.map((b) => [b.id, b]));
    const productMap = new Map(this.data.products.map((p) => [p.id, p]));

    return this.data.inventory
      .filter((inv) => (!branchId || inv.branchId === Number(branchId)))
      .map((inv) => {
        const branch = branchMap.get(inv.branchId);
        const product = productMap.get(inv.productId);
        return {
          id: inv.id,
          branchId: inv.branchId,
          branchCode: branch.code,
          branchName: branch.name,
          productId: inv.productId,
          sku: product.sku,
          productName: product.name,
          category: product.category,
          unit: product.unit,
          unitPrice: product.unitPrice,
          costPrice: product.costPrice,
          quantity: inv.quantity,
          reorderLevel: inv.reorderLevel,
          isLowStock: inv.quantity <= inv.reorderLevel,
          updatedAt: inv.updatedAt
        };
      })
      .filter((row) => (!lowStockOnly || row.isLowStock))
      .sort((a, b) => a.branchId - b.branchId || a.productName.localeCompare(b.productName));
  }

  async updateInventory(id, { quantity, reorderLevel }) {
    const item = this.data.inventory.find((i) => i.id === Number(id));
    if (!item) {
      throw new AppError('Inventory record not found', 404);
    }
    if (quantity !== undefined) {
      item.quantity = Number(quantity);
    }
    if (reorderLevel !== undefined) {
      item.reorderLevel = Number(reorderLevel);
    }
    item.updatedAt = new Date().toISOString();
    const list = await this.listInventory({ branchId: item.branchId });
    return list.find((row) => row.id === item.id);
  }

  async listCustomers(search = '') {
    const term = search.trim().toLowerCase();
    return this.data.customers
      .filter((c) => (
        !term ||
        c.fullName.toLowerCase().includes(term) ||
        c.loyaltyCode.toLowerCase().includes(term) ||
        c.phone.toLowerCase().includes(term)
      ))
      .sort((a, b) => b.points - a.points);
  }

  async createCustomer({ fullName, phone, email = null }) {
    if (this.data.customers.some((c) => c.phone === phone.trim())) {
      throw new AppError('A loyalty customer with this phone number already exists', 409);
    }
    const nextId = Math.max(0, ...this.data.customers.map((c) => c.id)) + 1;
    const customer = {
      id: nextId,
      loyaltyCode: `LOY-${1000 + nextId}`,
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email ? email.trim() : null,
      points: 20, // Welcome bonus points
      tier: 'Bronze',
      totalSpent: 0,
      createdAt: new Date().toISOString()
    };
    this.data.customers.push(customer);
    return customer;
  }

  async listSuppliers() {
    return [...this.data.suppliers];
  }

  _hydrateSupplierOrder(order) {
    const branch = this.data.branches.find((b) => b.id === order.branchId);
    const supplier = this.data.suppliers.find((s) => s.id === order.supplierId);
    const productMap = new Map(this.data.products.map((p) => [p.id, p]));
    return {
      ...order,
      branchName: branch ? branch.name : '',
      supplierName: supplier ? supplier.name : '',
      items: order.items.map((it) => {
        const prod = productMap.get(it.productId);
        return {
          ...it,
          productName: prod ? prod.name : '',
          sku: prod ? prod.sku : ''
        };
      })
    };
  }

  async listSupplierOrders({ branchId = null } = {}) {
    return this.data.supplierOrders
      .filter((o) => !branchId || o.branchId === Number(branchId))
      .map((o) => this._hydrateSupplierOrder(o))
      .sort((a, b) => b.id - a.id);
  }

  async createSupplierOrder({ branchId, supplierId, items, notes = '' }) {
    const branch = this.data.branches.find((b) => b.id === Number(branchId));
    if (!branch) throw new AppError('Branch not found', 404);
    const supplier = this.data.suppliers.find((s) => s.id === Number(supplierId));
    if (!supplier) throw new AppError('Supplier not found', 404);

    let totalCost = 0;
    const orderItems = items.map((item) => {
      const product = this.data.products.find((p) => p.id === Number(item.productId));
      if (!product) throw new AppError(`Product ${item.productId} not found`, 404);
      const qty = Number(item.quantity);
      const unitCost = item.unitCost !== undefined ? Number(item.unitCost) : product.costPrice;
      totalCost += qty * unitCost;
      return { productId: product.id, quantity: qty, unitCost };
    });

    const nextId = Math.max(0, ...this.data.supplierOrders.map((o) => o.id)) + 1;
    const order = {
      id: nextId,
      orderNumber: `PO-${new Date().getFullYear()}-${String(nextId).padStart(4, '0')}`,
      branchId: branch.id,
      supplierId: supplier.id,
      status: 'ordered',
      totalCost,
      notes,
      orderedAt: new Date().toISOString(),
      receivedAt: null,
      items: orderItems
    };
    this.data.supplierOrders.push(order);
    return this._hydrateSupplierOrder(order);
  }

  async receiveSupplierOrder(orderId) {
    const order = this.data.supplierOrders.find((o) => o.id === Number(orderId));
    if (!order) throw new AppError('Supplier order not found', 404);
    if (order.status === 'received') {
      throw new AppError('Supplier order has already been received', 409);
    }
    if (order.status === 'cancelled') {
      throw new AppError('Cancelled orders cannot be received', 400);
    }

    const now = new Date().toISOString();
    for (const item of order.items) {
      let inv = this.data.inventory.find(
        (i) => i.branchId === order.branchId && i.productId === item.productId
      );
      if (inv) {
        inv.quantity += item.quantity;
        inv.updatedAt = now;
      } else {
        const nextInvId = Math.max(0, ...this.data.inventory.map((i) => i.id)) + 1;
        this.data.inventory.push({
          id: nextInvId,
          branchId: order.branchId,
          productId: item.productId,
          quantity: item.quantity,
          reorderLevel: 15,
          updatedAt: now
        });
      }
    }

    order.status = 'received';
    order.receivedAt = now;
    return this._hydrateSupplierOrder(order);
  }

  _hydrateSale(sale) {
    const branch = this.data.branches.find((b) => b.id === sale.branchId);
    const customer = sale.customerId
      ? this.data.customers.find((c) => c.id === sale.customerId)
      : null;
    const productMap = new Map(this.data.products.map((p) => [p.id, p]));
    return {
      ...sale,
      branchName: branch ? branch.name : '',
      customerName: customer ? customer.fullName : 'Walk-in Customer',
      items: sale.items.map((it) => {
        const prod = productMap.get(it.productId);
        return {
          ...it,
          productName: prod ? prod.name : '',
          sku: prod ? prod.sku : ''
        };
      })
    };
  }

  async listSales({ branchId = null, date = null } = {}) {
    return this.data.sales
      .filter((s) => (!branchId || s.branchId === Number(branchId)))
      .filter((s) => (!date || s.createdAt.slice(0, 10) === date))
      .map((s) => this._hydrateSale(s))
      .sort((a, b) => b.id - a.id);
  }

  async createSale({ branchId, customerId = null, cashierName = 'Cashier 1', paymentMethod, items, redeemPoints = 0 }) {
    const branch = this.data.branches.find((b) => b.id === Number(branchId));
    if (!branch) throw new AppError('Branch not found', 404);

    let customer = null;
    if (customerId) {
      customer = this.data.customers.find((c) => c.id === Number(customerId));
      if (!customer) throw new AppError('Customer not found', 404);
    }

    // Aggregate quantities per product so duplicate line items cannot bypass stock check
    const qtyByProduct = new Map();
    for (const item of items) {
      const pid = Number(item.productId);
      const qty = Number(item.quantity);
      qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
    }

    const lineItems = [];
    let subtotal = 0;

    for (const [pid, totalQty] of qtyByProduct.entries()) {
      const product = this.data.products.find((p) => p.id === pid);
      if (!product) throw new AppError(`Product ${pid} not found`, 404);
      const inv = this.data.inventory.find(
        (i) => i.branchId === branch.id && i.productId === pid
      );
      if (!inv || inv.quantity < totalQty) {
        throw new AppError(
          `Insufficient stock for ${product.name} at ${branch.name} (available: ${inv ? inv.quantity : 0})`,
          409
        );
      }
      const lineTotal = product.unitPrice * totalQty;
      subtotal += lineTotal;
      lineItems.push({
        productId: pid,
        quantity: totalQty,
        unitPrice: product.unitPrice,
        lineTotal
      });
    }

    let pointsRedeemed = 0;
    let discountAmount = 0;
    if (customer && redeemPoints > 0) {
      const redemption = calculateRedemption({
        subtotal,
        availablePoints: customer.points,
        requestedPoints: redeemPoints
      });
      pointsRedeemed = redemption.pointsRedeemed;
      discountAmount = redemption.discountAmount;
    }

    const totalAmount = Math.max(0, subtotal - discountAmount);
    const pointsEarned = customer ? calculatePointsEarned(totalAmount) : 0;
    const now = new Date().toISOString();

    // Commit stock deduction
    for (const line of lineItems) {
      const inv = this.data.inventory.find(
        (i) => i.branchId === branch.id && i.productId === line.productId
      );
      inv.quantity -= line.quantity;
      inv.updatedAt = now;
    }

    // Update customer loyalty balance and tier
    if (customer) {
      customer.points = customer.points - pointsRedeemed + pointsEarned;
      customer.totalSpent += totalAmount;
      customer.tier = calculateLoyaltyTier(customer.totalSpent);
    }

    const nextId = Math.max(0, ...this.data.sales.map((s) => s.id)) + 1;
    const sale = {
      id: nextId,
      receiptNumber: `RCP-${new Date().getFullYear()}-${String(nextId).padStart(4, '0')}`,
      branchId: branch.id,
      customerId: customer ? customer.id : null,
      cashierName: cashierName.trim() || 'Cashier 1',
      paymentMethod,
      subtotal,
      discountAmount,
      totalAmount,
      pointsEarned,
      pointsRedeemed,
      createdAt: now,
      items: lineItems
    };
    this.data.sales.push(sale);
    return this._hydrateSale(sale);
  }

  async getDailyReport({ branchId = null, date = null } = {}) {
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const sales = await this.listSales({ branchId, date: targetDate });
    const lowStock = await this.listInventory({ branchId, lowStockOnly: true });
    return buildDailyReportSummary({
      date: targetDate,
      branchId,
      sales,
      lowStock,
      branches: this.data.branches
    });
  }
}
