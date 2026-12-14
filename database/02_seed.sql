-- FreshMart Supermarket Management System
-- Seed Data for 3 Kigali Branches

INSERT INTO branches (code, name, location, phone) VALUES
    ('KGL-KH', 'Kigali Heights Branch', 'KG 7 Ave, Kimihurura, Kigali', '+250 788 100 101'),
    ('KGL-NC', 'Nyarugenge Central Branch', 'KN 4 Ave, Downtown, Kigali', '+250 788 100 102'),
    ('KGL-RG', 'Remera Giporoso Branch', 'KG 11 Ave, Remera, Kigali', '+250 788 100 103')
ON CONFLICT (code) DO NOTHING;

INSERT INTO products (sku, name, category, unit, unit_price, cost_price, barcode) VALUES
    ('FM-1001', 'Inyange Fresh Milk 1L', 'Dairy', 'carton', 1500, 1150, '6161100100011'),
    ('FM-1002', 'Akandi Mineral Water 1.5L', 'Beverages', 'bottle', 700, 450, '6161100100028'),
    ('FM-1003', 'Basmati Rice 5kg', 'Grains & Staples', 'bag', 11500, 9200, '6161100100035'),
    ('FM-1004', 'Rwandan Arabica Coffee 250g', 'Beverages', 'pack', 6500, 4800, '6161100100042'),
    ('FM-1005', 'Fresh Kigali Avocados', 'Fresh Produce', 'kg', 1800, 1200, '6161100100059'),
    ('FM-1006', 'Golden Sunflower Oil 2L', 'Pantry', 'bottle', 6800, 5400, '6161100100066'),
    ('FM-1007', 'Kabuye Brown Sugar 1kg', 'Pantry', 'pack', 1900, 1450, '6161100100073'),
    ('FM-1008', 'Artisan Whole Wheat Bread', 'Bakery', 'loaf', 2200, 1500, '6161100100080'),
    ('FM-1009', 'Farm Fresh Eggs (Tray of 30)', 'Dairy', 'tray', 5500, 4300, '6161100100097'),
    ('FM-1010', 'Fresh Tilapia Fillet 1kg', 'Meat & Fish', 'kg', 8500, 6700, '6161100100103'),
    ('FM-1011', 'Azam Wheat Flour 2kg', 'Grains & Staples', 'pack', 3400, 2600, '6161100100110'),
    ('FM-1012', 'Fresh Roma Tomatoes', 'Fresh Produce', 'kg', 1400, 900, '6161100100127')
ON CONFLICT (sku) DO NOTHING;

-- Populate inventory across all 3 branches (including intentional low-stock items)
INSERT INTO inventory (branch_id, product_id, quantity, reorder_level)
SELECT b.id, p.id,
    CASE
        WHEN b.code = 'KGL-KH' AND p.sku IN ('FM-1001', 'FM-1008') THEN 8
        WHEN b.code = 'KGL-NC' AND p.sku IN ('FM-1003', 'FM-1010') THEN 5
        WHEN b.code = 'KGL-RG' AND p.sku IN ('FM-1004', 'FM-1009') THEN 6
        ELSE 45
    END,
    15
FROM branches b
CROSS JOIN products p
ON CONFLICT (branch_id, product_id) DO NOTHING;

INSERT INTO customers (loyalty_code, full_name, phone, email, points, tier, total_spent) VALUES
    ('LOY-1001', 'Aline Uwimana', '+250 788 234 561', 'aline.uwimana@example.rw', 420, 'Gold', 420000),
    ('LOY-1002', 'Jean Paul Habimana', '+250 788 345 672', 'jp.habimana@example.rw', 185, 'Silver', 185000),
    ('LOY-1003', 'Diane Mukamana', '+250 788 456 783', 'diane.m@example.rw', 65, 'Bronze', 65000),
    ('LOY-1004', 'Eric Ndayisaba', '+250 788 567 894', 'eric.ndayisaba@example.rw', 290, 'Silver', 290000)
ON CONFLICT (loyalty_code) DO NOTHING;

INSERT INTO suppliers (name, contact_name, phone, email, lead_time_days)
SELECT v.name, v.contact_name, v.phone, v.email, v.lead_time_days
FROM (VALUES
    ('Inyange Industries Ltd', 'Claudine Ingabire', '+250 788 800 201', 'orders@inyange.rw', 1),
    ('Kigali Fresh Produce Co.', 'Patrick Mugisha', '+250 788 800 202', 'supply@kigalifresh.rw', 1),
    ('East Africa Grains Ltd', 'Samuel Nkurunziza', '+250 788 800 203', 'sales@eagrains.rw', 3),
    ('Rwanda Highland Coffee & Pantry', 'Grace Uwase', '+250 788 800 204', 'trade@rwandahighland.rw', 2)
) AS v(name, contact_name, phone, email, lead_time_days)
WHERE NOT EXISTS (SELECT 1 FROM suppliers s WHERE s.name = v.name);

-- Sample supplier order
INSERT INTO supplier_orders (order_number, branch_id, supplier_id, status, total_cost, notes)
SELECT 'PO-2026-0001', b.id, s.id, 'ordered', 57500, 'Urgent milk restock for Kigali Heights'
FROM branches b, suppliers s
WHERE b.code = 'KGL-KH' AND s.name = 'Inyange Industries Ltd'
ON CONFLICT (order_number) DO NOTHING;

INSERT INTO supplier_order_items (supplier_order_id, product_id, quantity, unit_cost)
SELECT so.id, p.id, 50, p.cost_price
FROM supplier_orders so, products p
WHERE so.order_number = 'PO-2026-0001' AND p.sku = 'FM-1001'
AND NOT EXISTS (SELECT 1 FROM supplier_order_items WHERE supplier_order_id = so.id);

-- Sample initial sale for daily reporting
INSERT INTO sales (receipt_number, branch_id, customer_id, cashier_name, payment_method, subtotal, discount_amount, total_amount, points_earned, points_redeemed)
SELECT 'RCP-2026-0001', b.id, c.id, 'Grace K.', 'momo', 20000, 0, 20000, 20, 0
FROM branches b, customers c
WHERE b.code = 'KGL-KH' AND c.loyalty_code = 'LOY-1001'
ON CONFLICT (receipt_number) DO NOTHING;

INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, line_total)
SELECT s.id, p.id, 2, 1500, 3000
FROM sales s, products p
WHERE s.receipt_number = 'RCP-2026-0001' AND p.sku = 'FM-1001'
AND NOT EXISTS (SELECT 1 FROM sale_items WHERE sale_id = s.id AND product_id = p.id);

INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, line_total)
SELECT s.id, p.id, 2, 8500, 17000
FROM sales s, products p
WHERE s.receipt_number = 'RCP-2026-0001' AND p.sku = 'FM-1010'
AND NOT EXISTS (SELECT 1 FROM sale_items WHERE sale_id = s.id AND product_id = p.id);
