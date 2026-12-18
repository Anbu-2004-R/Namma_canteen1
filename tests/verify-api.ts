import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import WebSocket from 'ws';

const BASE_URL = (process.env['API_BASE_URL'] || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const WS_URL = BASE_URL.replace(/^http/, 'ws') + '/ws';

interface ApiResult<T = Record<string, unknown>> {
  status: number;
  data: T;
  text: string;
}

async function req<T = Record<string, unknown>>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers ?? {}),
  };
  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data: data as T, text };
}

function logPass(name: string) {
  console.log(`  PASS  ${name}`);
}

async function checkWsAuth(token: string, expectedRole: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('WebSocket auth timed out'));
    }, 5000);

    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'auth', token }));
    });
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8')) as { type?: string; role?: string };
      if (msg.type === 'auth:ok') {
        clearTimeout(timer);
        try {
          assert.equal(msg.role, expectedRole, `Expected WS role ${expectedRole}`);
          ws.close();
          resolve();
        } catch (err) {
          ws.terminate();
          reject(err);
        }
      }
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function main() {
  console.log(`Running Namma Canteen API verification against ${BASE_URL}...`);
  const runTag = crypto.randomBytes(4).toString('hex');
  let adminToken = '';

  try {
    // 1. Health, public overview, unauthenticated guard
    const health = await req<{ status: string; service: string }>('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    logPass('GET /api/health returns 200 ok');

    const overview = await req<{
      settings: { demoMode: boolean; taxRatePercent: number };
      sandboxAccounts?: Array<{ id: string; role: string; email: string }>;
      menuItems: Array<{
        id: string;
        name: string;
        price: number;
        stockCount: number;
        isRestockEligible: boolean;
        requiresLunchCheckIn: boolean;
        manualAvailable: boolean;
        stallId: string;
        categoryId: string;
      }>;
      categories: Array<{ id: string; requiresLunchCheckIn?: boolean }>;
      stalls: Array<{ id: string; isActive: boolean }>;
      pickupSlots: Array<{ id: string; isActive: boolean }>;
    }>('/api/v1/public/overview');
    assert.equal(overview.status, 200);
    assert.ok(overview.data.menuItems.length > 0, 'Catalog should contain menu items');
    assert.equal(overview.data.settings.demoMode, true, 'Demo mode must be enabled for verification');
    logPass('GET /api/v1/public/overview returns catalog & live metadata');

    const unauthWorkspace = await req('/api/v1/workspace');
    assert.equal(unauthWorkspace.status, 401);
    assert.equal(unauthWorkspace.data.code, 'UNAUTHENTICATED');
    const unauthOrders = await req('/api/v1/orders');
    assert.equal(unauthOrders.status, 401);
    logPass('Protected endpoints reject unauthenticated requests (401)');

    const activeStallIds = new Set(overview.data.stalls.filter((s) => s.isActive).map((s) => s.id));
    const lunchCatIds = new Set(
      overview.data.categories.filter((c) => c.requiresLunchCheckIn).map((c) => c.id),
    );
    const activeItems = overview.data.menuItems.filter(
      (m) => m.manualAvailable && m.stockCount >= 10 && activeStallIds.has(m.stallId),
    );
    const cookedItem = activeItems.find(
      (m) => !m.isRestockEligible && !m.requiresLunchCheckIn && !lunchCatIds.has(m.categoryId),
    );
    const lunchItem = activeItems.find(
      (m) => m.requiresLunchCheckIn || lunchCatIds.has(m.categoryId),
    );
    const snackItem = activeItems.find(
      (m) => m.isRestockEligible && !m.requiresLunchCheckIn && !lunchCatIds.has(m.categoryId),
    );
    assert.ok(cookedItem, 'Expected an available non-lunch cooked menu item');
    assert.ok(lunchItem, 'Expected an available lunch menu item');
    assert.ok(snackItem, 'Expected an available restock-eligible packaged snack');
    const taxRate = overview.data.settings.taxRatePercent || 0;

    // 2. Register student A, login, verify 5-attempt PIN lockout persists
    const emailA = `verify-a-${runTag}@campus.edu`;
    const regA = await req<{ token: string; user: { id: string; role: string } }>(
      '/api/v1/auth/register',
      {
        method: 'POST',
        body: {
          name: 'Verify Student A',
          email: emailA,
          rollNumber: `V${runTag.slice(0, 4).toUpperCase()}`,
          department: 'CSE',
          password: 'Password123!',
          pin: '5678',
          role: 'admin', // Must be ignored server-side
        },
      },
    );
    assert.equal(regA.status, 201, `Register failed: ${regA.text}`);
    assert.equal(regA.data.user.role, 'student', 'Server must ignore client-supplied admin role');

    const loginA = await req<{ token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emailA, password: 'Password123!' },
    });
    assert.equal(loginA.status, 200);
    const tokenA = loginA.data.token;

    const badLogin = await req('/api/v1/auth/login', {
      method: 'POST',
      body: { email: emailA, password: 'WrongPassword!' },
    });
    assert.equal(badLogin.status, 401);

    for (let i = 1; i <= 4; i += 1) {
      const attempt = await req('/api/v1/card/tap-in', {
        method: 'POST',
        token: tokenA,
        body: { pin: '0000' },
      });
      assert.equal(attempt.status, 401, `Expected 401 on wrong PIN attempt ${i}, got ${attempt.status}`);
      assert.equal(attempt.data.code, 'INVALID_PIN');
    }
    const fifth = await req('/api/v1/card/tap-in', {
      method: 'POST',
      token: tokenA,
      body: { pin: '0000' },
    });
    assert.equal(fifth.status, 423, `Expected 423 PIN_LOCKED on 5th attempt, got ${fifth.text}`);
    assert.equal(fifth.data.code, 'PIN_LOCKED');

    // Even correct PIN is rejected while locked
    const lockedCorrect = await req('/api/v1/card/tap-in', {
      method: 'POST',
      token: tokenA,
      body: { pin: '5678' },
    });
    assert.equal(lockedCorrect.status, 423);
    assert.equal(lockedCorrect.data.code, 'PIN_LOCKED');
    logPass('Student registration, role enforcement, login & 5-attempt PIN lockout (423)');

    // 3. Seeded demo sessions (student, staff, admin) & freeze/unfreeze + WebSocket auth
    const adminDemo = await req<{ token: string; user: { id: string; role: string } }>(
      '/api/v1/auth/demo-session',
      { method: 'POST', body: { role: 'admin' } },
    );
    assert.equal(adminDemo.status, 200, `Admin demo session failed: ${adminDemo.text}`);
    adminToken = adminDemo.data.token;

    const staffDemo = await req<{ token: string; user: { id: string; role: string } }>(
      '/api/v1/auth/demo-session',
      { method: 'POST', body: { role: 'staff' } },
    );
    assert.equal(staffDemo.status, 200, `Staff demo session failed: ${staffDemo.text}`);
    const staffToken = staffDemo.data.token;

    const staffMe = await req<{ user: { id: string; permissions: string[] } }>('/api/v1/auth/me', {
      token: staffToken,
    });
    assert.equal(staffMe.status, 200);
    const staffHasMenuEdit = staffMe.data.user.permissions.includes('MENU_EDIT');
    const snackActorToken = staffHasMenuEdit ? staffToken : adminToken;

    await checkWsAuth(adminToken, 'admin');
    logPass('WebSocket /ws message-based authentication succeeds');

    const stuDemo = await req<{ token: string; user: { id: string } }>('/api/v1/auth/demo-session', {
      method: 'POST',
      body: { profileId: 'stu-1' },
    });
    assert.equal(stuDemo.status, 200, `stu-1 demo session failed: ${stuDemo.text}`);
    const stu1Token = stuDemo.data.token;

    const tapStu1 = await req('/api/v1/card/tap-in', {
      method: 'POST',
      token: stu1Token,
      body: { pin: '1234' },
    });
    assert.equal(tapStu1.status, 200, `stu-1 tap-in failed: ${tapStu1.text}`);

    const freeze = await req('/api/v1/card/freeze', { method: 'POST', token: stu1Token });
    assert.equal(freeze.status, 200);

    // 4. Register student B for clean checkout, lunch guard, freeze, idempotency, BR-13 & balance checks
    const regB = await req<{ token: string; user: { id: string } }>('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Verify Student B',
        email: `verify-b-${runTag}@campus.edu`,
        password: 'Password123!',
        pin: '4321',
      },
    });
    assert.equal(regB.status, 201);
    const tokenB = regB.data.token;

    // Lunch item without tap-in must fail CHECKIN_REQUIRED
    const lunchBlocked = await req('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      body: {
        paymentMethod: 'wallet',
        items: [{ foodItemId: lunchItem.id, quantity: 1 }],
      },
    });
    assert.equal(lunchBlocked.status, 403, `Expected 403 CHECKIN_REQUIRED, got ${lunchBlocked.text}`);
    assert.equal(lunchBlocked.data.code, 'CHECKIN_REQUIRED');

    // Freeze & confirm CARD_FROZEN blocks wallet checkout
    assert.equal((await req('/api/v1/card/freeze', { method: 'POST', token: tokenB })).status, 200);
    const frozenCheckout = await req('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      body: {
        paymentMethod: 'wallet',
        items: [{ foodItemId: cookedItem.id, quantity: 1 }],
      },
    });
    assert.equal(frozenCheckout.status, 403);
    assert.equal(frozenCheckout.data.code, 'CARD_FROZEN');

    // Unfreeze with valid PIN and tap-in
    const unfreezeB = await req('/api/v1/card/unfreeze', {
      method: 'POST',
      token: tokenB,
      body: { pin: '4321' },
    });
    assert.equal(unfreezeB.status, 200);
    assert.equal(
      (await req('/api/v1/card/unfreeze', { method: 'POST', token: stu1Token, body: { pin: '1234' } }))
        .status,
      200,
    );
    assert.equal(
      (await req('/api/v1/card/tap-in', { method: 'POST', token: tokenB, body: { pin: '4321' } }))
        .status,
      200,
    );
    logPass('Lunch check-in guard (403) & card freeze/unfreeze enforcement (403)');

    // Insufficient wallet balance (starter wallet is ₹250; order 10x biryani or top-priced item)
    const tooMany = await req('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      body: {
        paymentMethod: 'wallet',
        items: [{ foodItemId: lunchItem.id, quantity: 10 }],
      },
    });
    assert.equal(tooMany.status, 409);
    assert.ok(
      tooMany.data.code === 'INSUFFICIENT_WALLET_BALANCE' || tooMany.data.code === 'INSUFFICIENT_STOCK',
      `Unexpected code: ${tooMany.data.code}`,
    );

    // Top up Student B wallet so we have plenty for order tests
    const topUp = await req<{ balance: number }>('/api/v1/wallet/top-up', {
      method: 'POST',
      token: tokenB,
      body: { amount: 500 },
    });
    assert.equal(topUp.status, 200, `Top-up failed: ${topUp.text}`);
    assert.equal(topUp.data.balance, 750);

    // Atomic checkout + idempotency + BR-13 server pricing (client price ignored)
    const idemKey = `verify-idem-${runTag}`;
    const order1 = await req<{
      order: { id: string; token: string; total: number; qrSignature?: string; prepStarted: boolean };
    }>('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      headers: { 'Idempotency-Key': idemKey },
      body: {
        paymentMethod: 'wallet',
        total: 0.01, // Tampered — must be ignored
        items: [{ foodItemId: cookedItem.id, quantity: 1, unitPrice: 0.01 }],
      },
    });
    assert.equal(order1.status, 201, `Order creation failed: ${order1.text}`);
    assert.match(order1.data.order.token, /^NC-\d{3}$/);
    const expectedTotal = Math.round(cookedItem.price * (1 + taxRate / 100) * 100) / 100;
    assert.equal(order1.data.order.total, expectedTotal, 'Server must compute total from DB price (BR-13)');

    const order1Replay = await req<{ order: { id: string; token: string }; idempotent?: boolean }>(
      '/api/v1/orders',
      {
        method: 'POST',
        token: tokenB,
        headers: { 'Idempotency-Key': idemKey },
        body: {
          paymentMethod: 'wallet',
          items: [{ foodItemId: cookedItem.id, quantity: 1 }],
        },
      },
    );
    assert.equal(order1Replay.status, 200);
    assert.equal(order1Replay.data.order.id, order1.data.order.id);
    assert.equal(order1Replay.data.order.token, order1.data.order.token);
    logPass('Atomic checkout, Idempotency-Key dedup, NC-XXX token & BR-13 server pricing');

    // 5. Student isolation & secret leak check
    const crossRead = await req(`/api/v1/orders/${order1.data.order.id}`, { token: stu1Token });
    assert.equal(crossRead.status, 403);
    assert.equal(crossRead.data.code, 'UNAUTHORIZED');

    const stuAdminDash = await req('/api/v1/admin/dashboard', { token: stu1Token });
    assert.equal(stuAdminDash.status, 403);

    const stuWorkspace = await req('/api/v1/workspace', { token: tokenB });
    assert.equal(stuWorkspace.status, 200);
    assert.ok(!stuWorkspace.text.includes('passwordHash'), 'Workspace must never leak passwordHash');
    assert.ok(!stuWorkspace.text.includes('pinHash'), 'Workspace must never leak pinHash');
    logPass('Student isolation (403 on cross-order & admin) and zero secret leaks');

    // 6. Staff RBAC & workflow transitions + QR verification
    const staffPriceAttempt = await req(`/api/v1/menu/${cookedItem.id}/price`, {
      method: 'PATCH',
      token: staffToken,
      body: { price: cookedItem.price + 5 },
    });
    assert.equal(staffPriceAttempt.status, 403, `Expected staff 403 on price edit, got ${staffPriceAttempt.text}`);
    assert.equal(staffPriceAttempt.data.code, 'UNAUTHORIZED');

    for (const nextStatus of ['accepted', 'preparing', 'ready']) {
      const step = await req(`/api/v1/orders/${order1.data.order.id}/status`, {
        method: 'PATCH',
        token: staffToken,
        body: { status: nextStatus },
      });
      assert.equal(step.status, 200, `Failed transition to ${nextStatus}: ${step.text}`);
    }

    const badTransition = await req(`/api/v1/orders/${order1.data.order.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'preparing' },
    });
    assert.equal(badTransition.status, 409);
    assert.equal(badTransition.data.code, 'INVALID_STATUS_TRANSITION');

    // Tampered QR signature rejected
    const badQr = await req<{ state: string }>('/api/v1/tokens/verify', {
      method: 'POST',
      token: staffToken,
      body: { token: `${order1.data.order.token}|deadbeefbad` },
    });
    assert.equal(badQr.status, 200);
    assert.equal(badQr.data.state, 'invalid');

    // Valid signed QR collects order; repeat returns already_used
    const signedPayload = order1.data.order.qrSignature
      ? `${order1.data.order.token}|${order1.data.order.qrSignature}`
      : order1.data.order.token;
    const goodQr = await req<{ state: string }>('/api/v1/tokens/verify', {
      method: 'POST',
      token: staffToken,
      body: { token: signedPayload },
    });
    assert.equal(goodQr.status, 200);
    assert.equal(goodQr.data.state, 'collected');

    const repeatQr = await req<{ state: string }>('/api/v1/orders/verify-token', {
      method: 'POST',
      token: staffToken,
      body: { token: signedPayload },
    });
    assert.equal(repeatQr.status, 200);
    assert.equal(repeatQr.data.state, 'already_used');
    logPass('Staff RBAC (403 price edit), transitions, invalid jump (409) & HMAC QR verify');

    // 7. Admin dashboard, menu create, price update -> priceHistory, audit logs
    const dash = await req<{ todayOrders: number; todayRevenue: number }>('/api/v1/admin/dashboard', {
      token: adminToken,
    });
    assert.equal(dash.status, 200);
    assert.equal(typeof dash.data.todayOrders, 'number');
    assert.equal(typeof dash.data.todayRevenue, 'number');

    const createdItem = await req<{ item: { id: string; price: number } }>('/api/v1/menu', {
      method: 'POST',
      token: adminToken,
      body: {
        name: `Test Pongal ${runTag}`,
        description: 'Automated verification dish',
        stallId: cookedItem.stallId,
        categoryId: cookedItem.categoryId,
        price: 40,
        stockCount: 15,
        prepMinutes: 6,
      },
    });
    assert.equal(createdItem.status, 201, `Create menu failed: ${createdItem.text}`);
    const newItemId = createdItem.data.item.id;

    const updatedPrice = await req('/api/v1/menu/' + newItemId + '/price', {
      method: 'PATCH',
      token: adminToken,
      body: { price: 55 },
    });
    assert.equal(updatedPrice.status, 200);

    const adminWs = await req<{ priceHistory: Array<{ foodItemId: string; oldPrice: number; newPrice: number }> }>(
      '/api/v1/workspace',
      { token: adminToken },
    );
    assert.ok(
      adminWs.data.priceHistory.some(
        (ph) => ph.foodItemId === newItemId && ph.oldPrice === 40 && ph.newPrice === 55,
      ),
      'Price history entry should be recorded',
    );

    const audits = await req<{ auditLogs: Array<{ action: string }> }>('/api/v1/admin/audit-logs', {
      token: adminToken,
    });
    assert.equal(audits.status, 200);
    assert.ok(audits.data.auditLogs.length > 0);
    logPass('Admin dashboard aggregations, menu CRUD, price history & audit logs');

    // 8. Missed pickup expiry: cooked (80% refund + wastage) & snack shortcut (restock, prepStarted=false)
    const cookedExpOrd = await req<{ order: { id: string; total: number } }>('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      body: {
        paymentMethod: 'wallet',
        items: [{ foodItemId: cookedItem.id, quantity: 1 }],
      },
    });
    assert.equal(cookedExpOrd.status, 201);
    const cookedExpId = cookedExpOrd.data.order.id;
    for (const s of ['accepted', 'preparing', 'ready']) {
      assert.equal(
        (
          await req(`/api/v1/orders/${cookedExpId}/status`, {
            method: 'PATCH',
            token: staffToken,
            body: { status: s },
          })
        ).status,
        200,
      );
    }

    const expCooked = await req<{
      refundAmount: number;
      retainedAmount: number;
      wastageLogged: boolean;
      restocked: boolean;
    }>(`/api/v1/orders/${cookedExpId}/expire`, {
      method: 'POST',
      token: staffToken,
      body: { forceDemo: true },
    });
    assert.equal(expCooked.status, 200, `Cooked expire failed: ${expCooked.text}`);
    const expectedRefund = Math.round(cookedExpOrd.data.order.total * 0.8 * 100) / 100;
    assert.equal(expCooked.data.refundAmount, expectedRefund);
    assert.equal(expCooked.data.wastageLogged, true);

    const expRepeat = await req(`/api/v1/orders/${cookedExpId}/expire`, {
      method: 'POST',
      token: staffToken,
      body: { forceDemo: true },
    });
    assert.equal(expRepeat.status, 409);

    // Packaged snack direct accepted -> ready (prepStarted stays false) -> expire -> restocked
    const menuBeforeSnack = await req<{ menuItems: Array<{ id: string; stockCount: number }> }>('/api/v1/menu');
    const stockBefore = menuBeforeSnack.data.menuItems.find((m) => m.id === snackItem.id)!.stockCount;

    const snackOrd = await req<{ order: { id: string } }>('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      body: {
        paymentMethod: 'wallet',
        items: [{ foodItemId: snackItem.id, quantity: 2 }],
      },
    });
    assert.equal(snackOrd.status, 201);
    const snackOrdId = snackOrd.data.order.id;

    assert.equal(
      (
        await req(`/api/v1/orders/${snackOrdId}/status`, {
          method: 'PATCH',
          token: snackActorToken,
          body: { status: 'accepted' },
        })
      ).status,
      200,
    );
    const snackShortcut = await req<{ order: { prepStarted: boolean; status: string } }>(
      `/api/v1/orders/${snackOrdId}/status`,
      {
        method: 'PATCH',
        token: snackActorToken,
        body: { status: 'ready' },
      },
    );
    assert.equal(snackShortcut.status, 200, `Snack shortcut failed: ${snackShortcut.text}`);
    assert.equal(snackShortcut.data.order.prepStarted, false, 'FR-H11 shortcut must keep prepStarted=false');

    const expSnack = await req<{ restocked: boolean }>(`/api/v1/orders/${snackOrdId}/expire`, {
      method: 'POST',
      token: staffToken,
      body: { forceDemo: true },
    });
    assert.equal(expSnack.status, 200);
    assert.equal(expSnack.data.restocked, true);

    const menuAfterSnack = await req<{ menuItems: Array<{ id: string; stockCount: number }> }>('/api/v1/menu');
    const stockAfter = menuAfterSnack.data.menuItems.find((m) => m.id === snackItem.id)!.stockCount;
    assert.equal(stockAfter, stockBefore, 'Restocked sealed snack should return to original stock count');
    logPass('Missed pickup 80% refund + wastage, repeat expire (409) & snack shortcut restock');

    // 9. Demo Mode gate blocks forceDemo expiry & demo-session when disabled
    const gateOrd = await req<{ order: { id: string } }>('/api/v1/orders', {
      method: 'POST',
      token: tokenB,
      body: {
        paymentMethod: 'cash_counter',
        items: [{ foodItemId: cookedItem.id, quantity: 1 }],
      },
    });
    assert.equal(gateOrd.status, 201);
    for (const s of ['accepted', 'preparing', 'ready']) {
      await req(`/api/v1/orders/${gateOrd.data.order.id}/status`, {
        method: 'PATCH',
        token: staffToken,
        body: { status: s },
      });
    }

    assert.equal(
      (
        await req('/api/v1/admin/settings', {
          method: 'PATCH',
          token: adminToken,
          body: { demoMode: false },
        })
      ).status,
      200,
    );

    const blockedExpire = await req(`/api/v1/orders/${gateOrd.data.order.id}/expire`, {
      method: 'POST',
      token: staffToken,
      body: { forceDemo: true },
    });
    assert.equal(blockedExpire.status, 403);
    assert.equal(blockedExpire.data.code, 'DEMO_MODE_REQUIRED');

    const blockedDemoLogin = await req('/api/v1/auth/demo-session', {
      method: 'POST',
      body: { role: 'student' },
    });
    assert.equal(blockedDemoLogin.status, 403);
    assert.equal(blockedDemoLogin.data.code, 'DEMO_MODE_REQUIRED');
    logPass('Demo Mode gate blocks forceDemo expiry & demo-session (403 DEMO_MODE_REQUIRED)');

    console.log('\nAll API verification checks passed.');
  } finally {
    if (adminToken) {
      await req('/api/v1/admin/settings', {
        method: 'PATCH',
        token: adminToken,
        body: { demoMode: true },
      }).catch(() => undefined);
    }
  }
}

main().catch((err) => {
  console.error('\nAPI verification failed:', err);
  process.exit(1);
});
