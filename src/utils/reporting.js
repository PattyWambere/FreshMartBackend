/**
 * Aggregate sales, branch totals, payment breakdowns, and top products for daily reporting.
 */
export function buildDailyReportSummary({ date, branchId, sales, lowStock, branches }) {
  const totalRevenue = sales.reduce((sum, s) => sum + s.totalAmount, 0);
  const totalDiscounts = sales.reduce((sum, s) => sum + s.discountAmount, 0);
  const transactionCount = sales.length;
  const averageBasket = transactionCount > 0 ? Math.round(totalRevenue / transactionCount) : 0;

  const paymentMap = new Map(
    ['cash', 'momo', 'card'].map((m) => [m, { paymentMethod: m, count: 0, totalAmount: 0 }])
  );
  const branchAgg = new Map(
    branches.map((b) => [
      b.id,
      { branchId: b.id, branchName: b.name, branchCode: b.code, transactionCount: 0, totalRevenue: 0 }
    ])
  );
  const productAgg = new Map();

  for (const sale of sales) {
    const pm = paymentMap.get(sale.paymentMethod);
    if (pm) {
      pm.count += 1;
      pm.totalAmount += sale.totalAmount;
    }

    const bEntry = branchAgg.get(sale.branchId);
    if (bEntry) {
      bEntry.transactionCount += 1;
      bEntry.totalRevenue += sale.totalAmount;
    }

    for (const item of sale.items) {
      const current = productAgg.get(item.productId) || {
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        unitsSold: 0,
        revenue: 0
      };
      current.unitsSold += item.quantity;
      current.revenue += item.lineTotal;
      productAgg.set(item.productId, current);
    }
  }

  return {
    date,
    branchId: branchId ? Number(branchId) : null,
    summary: {
      totalRevenue,
      transactionCount,
      averageBasket,
      totalDiscounts,
      lowStockCount: lowStock.length
    },
    byPaymentMethod: [...paymentMap.values()],
    byBranch: [...branchAgg.values()],
    topProducts: [...productAgg.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    recentSales: sales.slice(0, 10)
  };
}
