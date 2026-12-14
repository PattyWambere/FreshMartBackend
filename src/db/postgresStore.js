import pg from 'pg';
import { AppError } from '../middleware/errorHandler.js';
import {
  calculateLoyaltyTier,
  calculatePointsEarned,
  calculateRedemption
} from '../utils/loyalty.js';
import { buildDailyReportSummary } from '../utils/reporting.js';

const { Pool } = pg;

export class PostgresStore {
  constructor(config) {
    this.mode = 'postgres';
    this.pool = config.databaseUrl
      ? new Pool({ connectionString: config.databaseUrl })
      : new Pool(config.pg);
  }

  async checkReady() {
    await this.pool.query('SELECT 1');
    return true;
  }

  async close() {
    await this.pool.end();
  }

  async listBranches() {
    const { rows } = await this.pool.query(
      'SELECT id, code, name, location, phone FROM branches ORDER BY id ASC'
    );
    return rows;
  }

  async listProducts() {
    const { rows } = await this.pool.query(
      `SELECT id, sku, name, category, unit,
              unit_price::float8 AS "unitPrice",
              cost_price::float8 AS "costPrice",
              barcode
       FROM products ORDER BY id ASC`
    );
    return rows;
  }

  async createProduct({ sku, name, category, unit = 'pcs', unitPrice, costPrice, barcode = null, initialStock = 20, reorderLevel = 15 }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO products (sku, name, category, unit, unit_price, cost_price, barcode)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, sku, name, category, unit,
                   unit_price::float8 AS "unitPrice",
                   cost_price::float8 AS "costPrice",
                   barcode`,
        [sku.trim(), name.trim(), category.trim(), unit.trim(), Number(unitPrice), Number(costPrice), barcode]
      );
      const product = rows[0];

      await client.query(
        `INSERT INTO inventory (branch_id, product_id, quantity, reorder_level)
         SELECT id, $1, $2, $3 FROM branches`,
        [product.id, Number(initialStock), Number(reorderLevel)]
      );

      await client.query('COMMIT');
      return product;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listInventory({ branchId = null, lowStockOnly = false } = {}) {
    const params = [];
    const conditions = [];
    if (branchId) {
      params.push(Number(branchId));
      conditions.push(`i.branch_id = $${params.length}`);
    }
    if (lowStockOnly) {
      conditions.push('i.quantity <= i.reorder_level');
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await this.pool.query(
      `SELECT i.id,
              i.branch_id AS "branchId",
              b.code AS "branchCode",
              b.name AS "branchName",
              i.product_id AS "productId",
              p.sku,
              p.name AS "productName",
              p.category,
              p.unit,
              p.unit_price::float8 AS "unitPrice",
              p.cost_price::float8 AS "costPrice",
              i.quantity,
              i.reorder_level AS "reorderLevel",
              (i.quantity <= i.reorder_level) AS "isLowStock",
              i.updated_at AS "updatedAt"
       FROM inventory i
       JOIN branches b ON b.id = i.branch_id
       JOIN products p ON p.id = i.product_id
       ${whereClause}
       ORDER BY i.branch_id ASC, p.name ASC`,
      params
    );
    return rows;
  }

  async updateInventory(id, { quantity, reorderLevel }) {
    const sets = [];
    const params = [];
    if (quantity !== undefined) {
      params.push(Number(quantity));
      sets.push(`quantity = $${params.length}`);
    }
    if (reorderLevel !== undefined) {
      params.push(Number(reorderLevel));
      sets.push(`reorder_level = $${params.length}`);
    }
    if (!sets.length) {
      throw new AppError('No fields provided to update', 400);
    }
    params.push(Number(id));
    sets.push('updated_at = NOW()');

    const { rows } = await this.pool.query(
      `UPDATE inventory SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, branch_id`,
      params
    );
    if (!rows.length) {
      throw new AppError('Inventory record not found', 404);
    }
    const list = await this.listInventory({ branchId: rows[0].branch_id });
    return list.find((row) => row.id === Number(id));
  }

  async listCustomers(search = '') {
    const term = search.trim();
    const params = [];
    let whereClause = '';
    if (term) {
      params.push(`%${term}%`);
      whereClause = 'WHERE full_name ILIKE $1 OR loyalty_code ILIKE $1 OR phone ILIKE $1';
    }
    const { rows } = await this.pool.query(
      `SELECT id,
              loyalty_code AS "loyaltyCode",
              full_name AS "fullName",
              phone,
              email,
              points,
              tier,
              total_spent::float8 AS "totalSpent",
              created_at AS "createdAt"
       FROM customers
       ${whereClause}
       ORDER BY points DESC`,
      params
    );
    return rows;
  }

  async createCustomer({ fullName, phone, email = null }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tempCode = `TMP-${Date.now()}`;
      const { rows } = await client.query(
        `INSERT INTO customers (loyalty_code, full_name, phone, email, points, tier, total_spent)
         VALUES ($1, $2, $3, $4, 20, 'Bronze', 0)
         RETURNING id`,
        [tempCode, fullName.trim(), phone.trim(), email ? email.trim() : null]
      );
      const id = rows[0].id;
      const loyaltyCode = `LOY-${1000 + id}`;
      const updated = await client.query(
        `UPDATE customers SET loyalty_code = $1 WHERE id = $2
         RETURNING id,
                   loyalty_code AS "loyaltyCode",
                   full_name AS "fullName",
                   phone,
                   email,
                   points,
                   tier,
                   total_spent::float8 AS "totalSpent",
                   created_at AS "createdAt"`,
        [loyaltyCode, id]
      );
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listSuppliers() {
    const { rows } = await this.pool.query(
      `SELECT id, name,
              contact_name AS "contactName",
              phone, email,
              lead_time_days AS "leadTimeDays"
       FROM suppliers ORDER BY id ASC`
    );
    return rows;
  }

  async _fetchSupplierOrdersByWhere(whereClause, params) {
    const { rows: orders } = await this.pool.query(
      `SELECT so.id,
              so.order_number AS "orderNumber",
              so.branch_id AS "branchId",
              b.name AS "branchName",
              so.supplier_id AS "supplierId",
              s.name AS "supplierName",
              so.status,
              so.total_cost::float8 AS "totalCost",
              so.notes,
              so.ordered_at AS "orderedAt",
              so.received_at AS "receivedAt"
       FROM supplier_orders so
       JOIN branches b ON b.id = so.branch_id
       JOIN suppliers s ON s.id = so.supplier_id
       ${whereClause}
       ORDER BY so.id DESC`,
      params
    );

    if (!orders.length) return [];
    const orderIds = orders.map((o) => o.id);
    const { rows: items } = await this.pool.query(
      `SELECT soi.supplier_order_id AS "orderId",
              soi.product_id AS "productId",
              p.name AS "productName",
              p.sku,
              soi.quantity,
              soi.unit_cost::float8 AS "unitCost"
       FROM supplier_order_items soi
       JOIN products p ON p.id = soi.product_id
       WHERE soi.supplier_order_id = ANY($1::int[])
       ORDER BY soi.id ASC`,
      [orderIds]
    );

    const itemsByOrder = new Map();
    for (const it of items) {
      const list = itemsByOrder.get(it.orderId) || [];
      list.push({
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        quantity: it.quantity,
        unitCost: it.unitCost
      });
      itemsByOrder.set(it.orderId, list);
    }

    return orders.map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) || []
    }));
  }

  async listSupplierOrders({ branchId = null } = {}) {
    const params = [];
    let whereClause = '';
    if (branchId) {
      params.push(Number(branchId));
      whereClause = 'WHERE so.branch_id = $1';
    }
    return this._fetchSupplierOrdersByWhere(whereClause, params);
  }

  async createSupplierOrder({ branchId, supplierId, items, notes = '' }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const branchRes = await client.query('SELECT id FROM branches WHERE id = $1', [Number(branchId)]);
      if (!branchRes.rows.length) throw new AppError('Branch not found', 404);

      const supRes = await client.query('SELECT id FROM suppliers WHERE id = $1', [Number(supplierId)]);
      if (!supRes.rows.length) throw new AppError('Supplier not found', 404);

      let totalCost = 0;
      const resolvedItems = [];
      for (const item of items) {
        const prodRes = await client.query(
          'SELECT id, cost_price::float8 AS cost_price FROM products WHERE id = $1',
          [Number(item.productId)]
        );
        if (!prodRes.rows.length) throw new AppError(`Product ${item.productId} not found`, 404);
        const qty = Number(item.quantity);
        const unitCost = item.unitCost !== undefined ? Number(item.unitCost) : prodRes.rows[0].cost_price;
        totalCost += qty * unitCost;
        resolvedItems.push({ productId: prodRes.rows[0].id, quantity: qty, unitCost });
      }

      const tempNum = `PO-TMP-${Date.now()}`;
      const orderRes = await client.query(
        `INSERT INTO supplier_orders (order_number, branch_id, supplier_id, status, total_cost, notes)
         VALUES ($1, $2, $3, 'ordered', $4, $5)
         RETURNING id`,
        [tempNum, Number(branchId), Number(supplierId), totalCost, notes]
      );
      const orderId = orderRes.rows[0].id;
      const orderNumber = `PO-${new Date().getFullYear()}-${String(orderId).padStart(4, '0')}`;
      await client.query('UPDATE supplier_orders SET order_number = $1 WHERE id = $2', [orderNumber, orderId]);

      for (const it of resolvedItems) {
        await client.query(
          `INSERT INTO supplier_order_items (supplier_order_id, product_id, quantity, unit_cost)
           VALUES ($1, $2, $3, $4)`,
          [orderId, it.productId, it.quantity, it.unitCost]
        );
      }

      await client.query('COMMIT');
      const [hydrated] = await this._fetchSupplierOrdersByWhere('WHERE so.id = $1', [orderId]);
      return hydrated;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async receiveSupplierOrder(orderId) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: orderRows } = await client.query(
        'SELECT id, branch_id, status FROM supplier_orders WHERE id = $1 FOR UPDATE',
        [Number(orderId)]
      );
      if (!orderRows.length) throw new AppError('Supplier order not found', 404);
      const order = orderRows[0];
      if (order.status === 'received') {
        throw new AppError('Supplier order has already been received', 409);
      }
      if (order.status === 'cancelled') {
        throw new AppError('Cancelled orders cannot be received', 400);
      }

      const { rows: items } = await client.query(
        'SELECT product_id, quantity FROM supplier_order_items WHERE supplier_order_id = $1',
        [order.id]
      );

      for (const item of items) {
        await client.query(
          `INSERT INTO inventory (branch_id, product_id, quantity, reorder_level, updated_at)
           VALUES ($1, $2, $3, 15, NOW())
           ON CONFLICT (branch_id, product_id)
           DO UPDATE SET quantity = inventory.quantity + EXCLUDED.quantity, updated_at = NOW()`,
          [order.branch_id, item.product_id, item.quantity]
        );
      }

      await client.query(
        `UPDATE supplier_orders SET status = 'received', received_at = NOW() WHERE id = $1`,
        [order.id]
      );
      await client.query('COMMIT');
      const [hydrated] = await this._fetchSupplierOrdersByWhere('WHERE so.id = $1', [order.id]);
      return hydrated;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async _fetchSalesByWhere(whereClause, params) {
    const { rows: sales } = await this.pool.query(
      `SELECT s.id,
              s.receipt_number AS "receiptNumber",
              s.branch_id AS "branchId",
              b.name AS "branchName",
              s.customer_id AS "customerId",
              COALESCE(c.full_name, 'Walk-in Customer') AS "customerName",
              s.cashier_name AS "cashierName",
              s.payment_method AS "paymentMethod",
              s.subtotal::float8 AS "subtotal",
              s.discount_amount::float8 AS "discountAmount",
              s.total_amount::float8 AS "totalAmount",
              s.points_earned AS "pointsEarned",
              s.points_redeemed AS "pointsRedeemed",
              s.created_at AS "createdAt"
       FROM sales s
       JOIN branches b ON b.id = s.branch_id
       LEFT JOIN customers c ON c.id = s.customer_id
       ${whereClause}
       ORDER BY s.id DESC`,
      params
    );

    if (!sales.length) return [];
    const saleIds = sales.map((s) => s.id);
    const { rows: items } = await this.pool.query(
      `SELECT si.sale_id AS "saleId",
              si.product_id AS "productId",
              p.name AS "productName",
              p.sku,
              si.quantity,
              si.unit_price::float8 AS "unitPrice",
              si.line_total::float8 AS "lineTotal"
       FROM sale_items si
       JOIN products p ON p.id = si.product_id
       WHERE si.sale_id = ANY($1::int[])
       ORDER BY si.id ASC`,
      [saleIds]
    );

    const itemsBySale = new Map();
    for (const it of items) {
      const list = itemsBySale.get(it.saleId) || [];
      list.push({
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal
      });
      itemsBySale.set(it.saleId, list);
    }

    return sales.map((s) => ({
      ...s,
      items: itemsBySale.get(s.id) || []
    }));
  }

  async listSales({ branchId = null, date = null } = {}) {
    const params = [];
    const conditions = [];
    if (branchId) {
      params.push(Number(branchId));
      conditions.push(`s.branch_id = $${params.length}`);
    }
    if (date) {
      params.push(date);
      conditions.push(`s.created_at::date = $${params.length}::date`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    return this._fetchSalesByWhere(whereClause, params);
  }

  async createSale({ branchId, customerId = null, cashierName = 'Cashier 1', paymentMethod, items, redeemPoints = 0 }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const branchRes = await client.query('SELECT id, name FROM branches WHERE id = $1', [Number(branchId)]);
      if (!branchRes.rows.length) throw new AppError('Branch not found', 404);
      const branch = branchRes.rows[0];

      let customer = null;
      if (customerId) {
        const custRes = await client.query(
          'SELECT id, points, total_spent::float8 AS total_spent FROM customers WHERE id = $1 FOR UPDATE',
          [Number(customerId)]
        );
        if (!custRes.rows.length) throw new AppError('Customer not found', 404);
        customer = custRes.rows[0];
      }

      const qtyByProduct = new Map();
      for (const item of items) {
        const pid = Number(item.productId);
        const qty = Number(item.quantity);
        qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
      }

      const lineItems = [];
      let subtotal = 0;

      for (const [pid, totalQty] of qtyByProduct.entries()) {
        const prodRes = await client.query(
          'SELECT id, name, unit_price::float8 AS unit_price FROM products WHERE id = $1',
          [pid]
        );
        if (!prodRes.rows.length) throw new AppError(`Product ${pid} not found`, 404);
        const product = prodRes.rows[0];

        const invRes = await client.query(
          'SELECT id, quantity FROM inventory WHERE branch_id = $1 AND product_id = $2 FOR UPDATE',
          [branch.id, pid]
        );
        const available = invRes.rows.length ? invRes.rows[0].quantity : 0;
        if (available < totalQty) {
          throw new AppError(
            `Insufficient stock for ${product.name} at ${branch.name} (available: ${available})`,
            409
          );
        }

        const lineTotal = product.unit_price * totalQty;
        subtotal += lineTotal;
        lineItems.push({
          productId: pid,
          quantity: totalQty,
          unitPrice: product.unit_price,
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

      for (const line of lineItems) {
        await client.query(
          `UPDATE inventory SET quantity = quantity - $1, updated_at = NOW()
           WHERE branch_id = $2 AND product_id = $3`,
          [line.quantity, branch.id, line.productId]
        );
      }

      if (customer) {
        const newPoints = customer.points - pointsRedeemed + pointsEarned;
        const newTotalSpent = customer.total_spent + totalAmount;
        const newTier = calculateLoyaltyTier(newTotalSpent);
        await client.query(
          'UPDATE customers SET points = $1, total_spent = $2, tier = $3 WHERE id = $4',
          [newPoints, newTotalSpent, newTier, customer.id]
        );
      }

      const tempReceipt = `RCP-TMP-${Date.now()}`;
      const saleRes = await client.query(
        `INSERT INTO sales (receipt_number, branch_id, customer_id, cashier_name, payment_method, subtotal, discount_amount, total_amount, points_earned, points_redeemed)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          tempReceipt,
          branch.id,
          customer ? customer.id : null,
          cashierName.trim() || 'Cashier 1',
          paymentMethod,
          subtotal,
          discountAmount,
          totalAmount,
          pointsEarned,
          pointsRedeemed
        ]
      );
      const saleId = saleRes.rows[0].id;
      const receiptNumber = `RCP-${new Date().getFullYear()}-${String(saleId).padStart(4, '0')}`;
      await client.query('UPDATE sales SET receipt_number = $1 WHERE id = $2', [receiptNumber, saleId]);

      for (const line of lineItems) {
        await client.query(
          `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5)`,
          [saleId, line.productId, line.quantity, line.unitPrice, line.lineTotal]
        );
      }

      await client.query('COMMIT');
      const [hydrated] = await this._fetchSalesByWhere('WHERE s.id = $1', [saleId]);
      return hydrated;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getDailyReport({ branchId = null, date = null } = {}) {
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const [sales, lowStock, branches] = await Promise.all([
      this.listSales({ branchId, date: targetDate }),
      this.listInventory({ branchId, lowStockOnly: true }),
      this.listBranches()
    ]);
    return buildDailyReportSummary({
      date: targetDate,
      branchId,
      sales,
      lowStock,
      branches
    });
  }
}
