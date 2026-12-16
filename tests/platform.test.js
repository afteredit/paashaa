'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readdirSync(root)
  .filter((name) => name.endsWith('.gs'))
  .sort()
  .map((name) => fs.readFileSync(path.join(root, name), 'utf8'))
  .join('\n\n');

test('single-file code.js bundle stays in sync with the modular Apps Script sources', () => {
  const bundle = fs.readFileSync(path.join(root, 'code.js'), 'utf8');
  assert.equal(bundle, source);
});

function createBotContext() {
  const context = {
    __owner: '9001',
    __remixers: {},
    __records: {},
    __sent: [],
    __writes: [],
    CacheService: {
      getScriptCache() {
        return { get() { return null; }, put() {}, remove() {} };
      }
    },
    LockService: {
      getScriptLock() { return { tryLock() { return true; }, releaseLock() {} }; },
      getUserLock() { return { tryLock() { return true; }, releaseLock() {} }; }
    },
    Utilities: { getUuid() { return 'test-id-0000'; }, sleep() {} },
    Logger: { log() {} }
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'combined-platform.gs' });
  vm.runInContext(`
    getOwnerId_ = function () { return __owner; };
    isOwner_ = function (id) { return String(id) === String(__owner); };
    getRemixer_ = function (id) { return __remixers[String(id)] || null; };
    listRecords_ = function (name) { return __records[name] || []; };
    getRecord_ = function (name, key) {
      const keys = {
        Users: 'telegram_id', Remixers: 'telegram_id', Channels: 'channel_id',
        Remixes: 'remix_id', VIPPlans: 'plan_id', VIPSubscriptions: 'subscription_id',
        Payments: 'payment_id', Ads: 'ad_id', SupportTickets: 'ticket_id',
        Sessions: 'telegram_id', MembershipChannels: 'membership_id', BroadcastQueue: 'job_id'
      };
      const field = keys[name];
      return field ? (listRecords_(name).find(function (row) { return String(row[field]) === String(key); }) || null) : null;
    };
    sendPlatformText_ = function (chatId, text, keyboard) { __sent.push({ chatId: chatId, text: text, keyboard: keyboard }); return true; };
    showAccessDenied_ = function () { return 'DENIED'; };
    saveRecord_ = function (name, record) {
      __writes.push({ name: name, record: record });
      const rows = __records[name] || (__records[name] = []);
      const keys = {
        Users: 'telegram_id', Remixers: 'telegram_id', Channels: 'channel_id',
        Remixes: 'remix_id', VIPPlans: 'plan_id', VIPSubscriptions: 'subscription_id',
        Payments: 'payment_id', Ads: 'ad_id', SupportTickets: 'ticket_id',
        Sessions: 'telegram_id', MembershipChannels: 'membership_id', BroadcastQueue: 'job_id'
      };
      const field = keys[name];
      const index = field ? rows.findIndex(function (row) { return String(row[field]) === String(record[field]); }) : -1;
      if (index >= 0) rows[index] = record; else rows.push(record);
      return record;
    };
    appendRecord_ = function (name, record) {
      __writes.push({ name: name, record: record });
      const rows = __records[name] || (__records[name] = []);
      rows.push(record);
      return record;
    };
    clearSession_ = function () {};
    logActivity_ = function () {};
  `, context);
  return context;
}

function evaluate(context, expression) {
  return vm.runInContext(expression, context);
}

function keyboardTexts(keyboard) {
  return Array.from(keyboard.keyboard || []).flatMap((row) =>
    Array.from(row).map((button) => String(button.text))
  );
}

test('schema changes stay trailing so setup can migrate existing Sheets without reordering data', () => {
  const context = createBotContext();
  const schemas = Array.from(evaluate(context, 'SCHEMAS_'), (schema) => ({
    name: String(schema.name), headers: Array.from(schema.headers, String)
  }));
  const tailByName = {
    BroadcastQueue: 'created_by',
    PublishQueue: 'created_by',
    Remixes: 'demo_message_id',
    SupportTickets: 'owner_id',
    VIPPlans: 'owner_id',
    VIPSubscriptions: 'owner_id',
    Payments: 'owner_id'
  };
  Object.entries(tailByName).forEach(([name, expectedTail]) => {
    const schema = schemas.find((candidate) => candidate.name === name);
    assert.ok(schema, `missing schema ${name}`);
    assert.equal(schema.headers.at(-1), expectedTail, `${name} new field should be appended`);
  });
});

test('owner is immutable authority; P1-P12 permissions stay independent and P12 is not owner', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: JSON.stringify(['P1', 'P5'])
  };
  assert.equal(evaluate(context, "isOwner_('9001')"), true);
  assert.equal(evaluate(context, "hasPermission_('9001', 'P4')"), true);
  assert.equal(evaluate(context, "isOwner_('42')"), false);
  assert.equal(evaluate(context, "hasPermission_('42', 'P1')"), true);
  assert.equal(evaluate(context, "hasPermission_('42', 'P5')"), true);
  assert.equal(evaluate(context, "hasPermission_('42', 'P4')"), false);

  context.__remixers['43'] = {
    telegram_id: '43', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: JSON.stringify(['P12'])
  };
  assert.equal(evaluate(context, "hasPermission_('43', 'P11')"), true);
  assert.equal(evaluate(context, "isOwner_('43')"), false);

  context.__remixers['44'] = {
    telegram_id: '44', status: 'inactive', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: JSON.stringify(['P12'])
  };
  assert.equal(evaluate(context, "hasPermission_('44', 'P1')"), false);
});

test('the main menu automatically opens the highest authorized panel and owner can switch to remixer mode', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]'
  };
  context.__remixers['43'] = {
    telegram_id: '43', status: 'inactive', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P12"]'
  };

  assert.equal(evaluate(context, "resolveUserPanel_('9001')"), 'owner');
  assert.equal(evaluate(context, "resolveUserPanel_('42')"), 'remixer');
  assert.equal(evaluate(context, "resolveUserPanel_('43')"), 'user');
  assert.equal(evaluate(context, "resolveUserPanel_('100')"), 'user');

  const ownerMenu = keyboardTexts(evaluate(context, "mainKeyboard_('9001')"));
  assert.ok(ownerMenu.includes('📊 داشبورد مرکزی'));
  assert.ok(ownerMenu.includes('🎛 پنل ریمیکسر'));
  assert.ok(ownerMenu.includes('👤 پنل کاربری'));
  assert.ok(!ownerMenu.includes('🎵 ریمیکس‌های جدید'));

  const remixerMenu = keyboardTexts(evaluate(context, "mainKeyboard_('42')"));
  assert.ok(remixerMenu.includes('🎵 مدیریت ریمیکس‌ها'));
  assert.ok(remixerMenu.includes('👤 پنل کاربری'));
  assert.ok(!remixerMenu.includes('🛠 پنل سازنده'));

  const userMenu = keyboardTexts(evaluate(context, "mainKeyboard_('100')"));
  assert.ok(userMenu.includes('🎵 ریمیکس‌های جدید'));
  assert.ok(!userMenu.includes('🛠 پنل سازنده'));
  assert.ok(!userMenu.includes('🎛 پنل ریمیکسر'));

  const ownerAsRemixer = keyboardTexts(evaluate(context, "remixerKeyboard_('9001')"));
  assert.ok(ownerAsRemixer.includes('🎵 مدیریت ریمیکس‌ها'));
  assert.ok(ownerAsRemixer.includes('🛠 پنل سازنده'));
});

test('the /start main-menu message identifies the automatically selected panel', () => {
  const context = createBotContext();
  context.getSetting_ = function () { return ''; };
  evaluate(context, "showMainMenu_('9001', '9001', true)");
  assert.match(context.__sent.at(-1).text, /پنل فعال شما: پنل سازندهٔ اصلی/);
  assert.ok(keyboardTexts(context.__sent.at(-1).keyboard).includes('📊 داشبورد مرکزی'));

  context.__sent.length = 0;
  evaluate(context, "showMainMenu_('100', '100', true)");
  assert.match(context.__sent.at(-1).text, /پنل فعال شما: پنل کاربران/);
  assert.ok(keyboardTexts(context.__sent.at(-1).keyboard).includes('🎵 ریمیکس‌های جدید'));
});

test('role changes refresh a started user’s panel immediately and revoked remixers fall back to users', () => {
  const context = createBotContext();
  context.__records.Users = [{ telegram_id: '42', status: 'active' }];
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]'
  };

  assert.equal(evaluate(context, "notifyUserPanelChanged_('42', 'فعال شد')"), true);
  let labels = keyboardTexts(context.__sent.at(-1).keyboard);
  assert.ok(labels.includes('🎵 مدیریت ریمیکس‌ها'));
  assert.ok(!labels.includes('🎵 ریمیکس‌های جدید'));

  context.__remixers['42'].status = 'inactive';
  context.__remixers['42'].permissions_json = '[]';
  assert.equal(evaluate(context, "notifyUserPanelChanged_('42', 'غیرفعال شد')"), true);
  labels = keyboardTexts(context.__sent.at(-1).keyboard);
  assert.ok(labels.includes('🎵 ریمیکس‌های جدید'));
  assert.ok(!labels.includes('🎵 مدیریت ریمیکس‌ها'));
  assert.ok(!labels.includes('🎛 پنل ریمیکسر'));

  context.__records.Users[0].status = 'inactive';
  const sentCount = context.__sent.length;
  assert.equal(evaluate(context, "notifyUserPanelChanged_('42', 'نباید ارسال شود')"), false);
  assert.equal(context.__sent.length, sentCount);
});

test('channel access is tenant-scoped and expires with the remixer account', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]', channel_ids_json: '["-10042"]'
  };
  context.__remixers['43'] = {
    telegram_id: '43', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]', channel_ids_json: '[]'
  };
  const own = { channel_id: '-10042', owner_id: '42' };
  const other = { channel_id: '-10043', owner_id: '43' };
  context.ownChannel = own;
  context.otherChannel = other;
  assert.equal(evaluate(context, "canAccessChannel_('42', ownChannel)"), true);
  assert.equal(evaluate(context, "canAccessChannel_('42', otherChannel)"), false);
  assert.equal(evaluate(context, "canAccessChannel_('9001', otherChannel)"), true);
  assert.equal(evaluate(context, "canAccessChannel_('43', ownChannel)"), false);
});

test('remixer audience and support-ticket visibility only include their own downloaders', () => {
  const context = createBotContext();
  context.__records.Remixes = [
    { remix_id: 'r42', owner_id: '42' },
    { remix_id: 'r43', owner_id: '43' }
  ];
  context.__records.Downloads = [
    { user_id: '100', remix_id: 'r42', status: 'sent' },
    { user_id: '100', remix_id: 'r43', status: 'sent' },
    { user_id: '101', remix_id: 'r43', status: 'sent' },
    { user_id: '102', remix_id: 'r42', status: 'failed' }
  ];
  context.__records.Users = [
    { telegram_id: '100' }, { telegram_id: '101' }, { telegram_id: '102' }
  ];
  const scoped = evaluate(context, "tenantAudienceUserIds_('42')");
  assert.equal(scoped['100'], true);
  assert.equal(scoped['101'], undefined);
  assert.equal(scoped['102'], undefined);
  const global = evaluate(context, "tenantAudienceUserIds_('9001')");
  assert.equal(global['100'], true);
  assert.equal(global['101'], true);
  assert.equal(global['102'], true);

  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P3"]'
  };
  context.ownTicket = { ticket_id: 't1', user_id: '100', owner_id: '42' };
  context.otherTicket = { ticket_id: 't2', user_id: '100', owner_id: '43' };
  context.unscopedLegacyTicket = { ticket_id: 't3', user_id: '100' };
  assert.equal(evaluate(context, 'canAccessSupportTicket_("42", ownTicket)'), true);
  assert.equal(evaluate(context, 'canAccessSupportTicket_("42", otherTicket)'), false);
  assert.equal(evaluate(context, 'canAccessSupportTicket_("42", unscopedLegacyTicket)'), false);
});

test('support scope choices expose only tenants the user actually downloaded from', () => {
  const context = createBotContext();
  context.__records.Channels = [
    { channel_id: '-10042', display_name: 'Tenant 42' },
    { channel_id: '-10043', display_name: 'Tenant 43' }
  ];
  context.__records.Remixes = [
    { remix_id: 'r42', owner_id: '42', channel_id: '-10042' },
    { remix_id: 'r43', owner_id: '43', channel_id: '-10043' }
  ];
  context.__records.Downloads = [
    { user_id: '100', remix_id: 'r42', status: 'sent' },
    { user_id: '100', remix_id: 'r43', status: 'failed' }
  ];
  const scopes = Array.from(evaluate(context, "supportScopesForUser_('100')"), (scope) => String(scope.id));
  assert.deepEqual(scopes, ['9001', '42']);
});

test('VIP subscriptions are scoped to their owning remixer, while platform VIP can cover tenant tracks', () => {
  const context = createBotContext();
  context.__records.VIPPlans = [
    { plan_id: 'p42', owner_id: '42' },
    { plan_id: 'p9001', owner_id: '9001' }
  ];
  context.__records.VIPSubscriptions = [
    { subscription_id: 's42', user_id: '100', plan_id: 'p42', owner_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z' }
  ];
  assert.equal(evaluate(context, "userIsVipForRemix_('100', {owner_id:'42'})"), true);
  assert.equal(evaluate(context, "userIsVipForRemix_('100', {owner_id:'43'})"), false);

  context.__records.VIPSubscriptions.push({
    subscription_id: 'sGlobal', user_id: '101', plan_id: 'p9001', owner_id: '9001', status: 'active', expires_at: '2099-01-01T00:00:00Z'
  });
  assert.equal(evaluate(context, "userIsVipForRemix_('101', {owner_id:'42'})"), true);
  assert.equal(evaluate(context, "userIsVipForRemix_('101', {owner_id:'9001'})"), true);
});

test('future VIP subscriptions do not grant access early and payment activation is idempotent', () => {
  const context = createBotContext();
  const now = Date.now();
  const existingExpiry = new Date(now + 10 * 86400000);
  context.__records.VIPPlans = [{ plan_id: 'p42', owner_id: '42', duration_days: 30 }];
  context.__records.VIPSubscriptions = [{
    subscription_id: 'sFuture', user_id: '100', plan_id: 'p42', owner_id: '42',
    status: 'active', starts_at: new Date(now + 10000), expires_at: existingExpiry
  }];
  assert.equal(evaluate(context, "userIsVipForRemix_('100', {owner_id:'42'})"), false);
  const first = evaluate(context, "activateVipSubscription_('100', 'p42', '42', 'payment-1')");
  const second = evaluate(context, "activateVipSubscription_('100', 'p42', '42', 'payment-1')");
  assert.equal(first.subscription_id, second.subscription_id);
  assert.equal(context.__records.VIPSubscriptions.length, 2);
  assert.equal(new Date(first.starts_at).getTime(), existingExpiry.getTime());
  assert.equal(evaluate(context, "userIsVipForRemix_('100', {owner_id:'42'})"), false);
});

test('payment review activates VIP once and rejects a second review', () => {
  const context = createBotContext();
  context.__records.VIPPlans = [{ plan_id: 'p42', owner_id: '42', duration_days: 30 }];
  context.__records.Payments = [{
    payment_id: 'pay1', user_id: '100', plan_id: 'p42', owner_id: '42',
    status: 'pending', amount: '10', currency: 'EUR'
  }];
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P5"]'
  };
  evaluate(context, "reviewPayment_('pay1', '42', true)");
  assert.equal(context.__records.Payments[0].status, 'approved');
  assert.equal(context.__records.VIPSubscriptions.length, 1);
  assert.throws(() => evaluate(context, "reviewPayment_('pay1', '42', true)"), /reviewed|پیدا نشد/);
  assert.equal(context.__records.VIPSubscriptions.length, 1);
});

test('a platform override queues a tenant remix only for that tenant audience', () => {
  const context = createBotContext();
  context.__records.Remixes = [{
    remix_id: 'r42', owner_id: '42', channel_id: '-10042',
    channel_message_id: '55', status: 'published'
  }];
  context.__records.Users = [
    { telegram_id: '100', status: 'active' },
    { telegram_id: '101', status: 'active' },
    { telegram_id: '102', status: 'active' }
  ];
  context.__records.Downloads = [
    { user_id: '100', remix_id: 'r42', status: 'sent' },
    { user_id: '101', remix_id: 'rOther', status: 'sent' }
  ];
  context.__records.BroadcastQueue = [{
    job_id: 'j1', owner_id: '42', created_by: '9001', kind: 'forward',
    channel_id: '-10042', message_id: '55', remix_id: 'r42', target_group: 'all',
    status: 'queued', cursor: 0, success_count: 0, failure_count: 0
  }];
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]'
  };
  const deliveries = [];
  context.telegramRequest_ = function (method, payload) {
    if (method === 'getMe') return { username: 'TestBot' };
    deliveries.push({ method: method, payload: payload });
    return { message_id: 77 };
  };
  evaluate(context, 'runBroadcastQueue_()');
  assert.deepEqual(deliveries.map((delivery) => delivery.payload.chat_id), [100]);
  assert.equal(deliveries[0].method, 'copyMessage');
  const savedJob = context.__writes.filter((write) => write.name === 'BroadcastQueue').at(-1).record;
  assert.equal(savedJob.owner_id, '42');
  assert.equal(savedJob.created_by, '9001');
  assert.equal(savedJob.status, 'completed');
});

test('channel management cannot mutate another tenant channel via a shared channel id', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P2","P10","P11"]', channel_ids_json: '["-10043"]'
  };
  context.sharedChannel = { channel_id: '-10043', owner_id: '43' };
  assert.equal(evaluate(context, "canAccessChannel_('42', sharedChannel)"), true);
  assert.equal(evaluate(context, "canManageChannel_('42', sharedChannel)"), false);
  assert.equal(evaluate(context, "ownsChannel_('42', sharedChannel)"), false);
});

test('a remixer with P3 cannot change global user status', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P3"]'
  };
  const result = evaluate(context, `handleSetUserStatusInput_(
    { from: { id: 42 }, chat: { id: 42 }, text: '100' },
    { state: 'set_user_status', step: 'telegram_id', data: { status: 'blocked' } }
  )`);
  assert.equal(result, 'DENIED');
  assert.equal(context.__writes.length, 0);
});

test('callbacks from group chats or inactive accounts cannot trigger private actions', () => {
  const context = createBotContext();
  context.__records.Users = [{ telegram_id: '100', status: 'blocked' }];
  context.__callbackCalls = [];
  context.telegramRequest_ = function (method, payload) {
    context.__callbackCalls.push({ method: method, payload: payload });
    return true;
  };
  context.verifyAndDeliverCallback_ = function () { context.__callbackCalls.push({ method: 'delivered' }); };
  evaluate(context, `handlePlatformCallback_({
    id: 'cb1', from: { id: 100 }, data: 'checkdl:r42',
    message: { chat: { id: 100, type: 'private' } }
  })`);
  assert.equal(context.__callbackCalls.some((call) => call.method === 'delivered'), false);
  assert.equal(context.__callbackCalls[0].payload.show_alert, true);

  context.__records.Users = [{ telegram_id: '101', status: 'active' }];
  evaluate(context, `handlePlatformCallback_({
    id: 'cb2', from: { id: 101 }, data: 'checkdl:r42',
    message: { chat: { id: -100123, type: 'supergroup' } }
  })`);
  assert.equal(context.__callbackCalls.some((call) => call.method === 'delivered'), false);
});

test('advertising and inline URLs remain HTTPS and carry a bot-tracked ad deep link', () => {
  const context = createBotContext();
  context.__records.Ads = [{
    ad_id: 'ad1', status: 'active', starts_at: new Date(Date.now() - 1000),
    ends_at: '', target_url: 'https://example.test/campaign', button_text: 'Sponsor'
  }];
  const rows = evaluate(context, "remixInlineKeyboard_({remix_id:'r1', ad_id:'ad1'}, 'ExampleBot')");
  const json = JSON.stringify(rows);
  assert.match(json, /start=dl_r1/);
  assert.match(json, /start=ad_ad1/);
  assert.doesNotMatch(json, /https:\/\/example\.test\/campaign/);
});

test('session back navigation restores the previous state without discarding its data', () => {
  const context = createBotContext();
  evaluate(context, "saveSession_('42', 'upload_remix', 'title', { title: 'first title' })");
  evaluate(context, "saveSession_('42', 'upload_remix', 'artist', { title: 'first title', artist: 'artist' })");
  const current = evaluate(context, "getCurrentSession_('42')");
  assert.equal(current.step, 'artist');
  assert.equal(current.data.__back.step, 'title');
  evaluate(context, "goBackSession_('42', '42')");
  const restored = evaluate(context, "getCurrentSession_('42')");
  assert.equal(restored.step, 'title');
  assert.equal(restored.data.title, 'first title');
});

test('inactive users cannot continue bot flows until they send /start', () => {
  const context = createBotContext();
  context.__user = { telegram_id: '100', status: 'inactive' };
  context.__menuCalls = [];
  context.ensureUser_ = function () { return context.__user; };
  context.showMainMenu_ = function () { context.__menuCalls.push('main'); };
  evaluate(context, `handlePlatformUpdate_({ message: {
    from: { id: 100 }, chat: { id: 100, type: 'private' }, text: '/menu'
  } })`);
  assert.equal(context.__menuCalls.length, 0);
  evaluate(context, `handlePlatformUpdate_({ message: {
    from: { id: 100 }, chat: { id: 100, type: 'private' }, text: '/start'
  } })`);
  assert.equal(context.__user.status, 'active');
  assert.deepEqual(context.__menuCalls, ['main']);
});

test('spreadsheet backups fail closed unless the registered Google account invokes them', () => {
  const context = createBotContext();
  const properties = { BACKUP_ADMIN_EMAIL: 'admin@example.test' };
  context.PropertiesService = { getScriptProperties() { return {
    getProperty(key) { return properties[key] || ''; },
    setProperty(key, value) { properties[key] = value; }
  }; } };
  context.Session = {
    getActiveUser() { return { getEmail() { return 'editor@example.test'; } }; },
    getEffectiveUser() { return { getEmail() { return 'editor@example.test'; } }; }
  };
  context.runMenuAction_ = function (_title, callback) { callback(); };
  assert.throws(() => evaluate(context, 'backupSpreadsheetNow()'), /Google/);
});

test('only the Google account that initialized the Sheet can bootstrap the immutable owner', () => {
  const context = createBotContext();
  const properties = { BACKUP_ADMIN_EMAIL: 'admin@example.test' };
  let prompted = false;
  context.PropertiesService = { getScriptProperties() { return {
    getProperty(key) { return properties[key] || ''; },
    setProperty(key, value) { properties[key] = value; }
  }; } };
  context.Session = {
    getActiveUser() { return { getEmail() { return 'editor@example.test'; } }; },
    getEffectiveUser() { return { getEmail() { return 'editor@example.test'; } }; }
  };
  context.getSetting_ = function () { return ''; };
  context.runMenuAction_ = function (_title, callback) { callback(); };
  context.promptText_ = function () { prompted = true; return '42'; };
  context.uiAlert_ = function () {};
  assert.throws(() => evaluate(context, 'setOwnerId()'), /Google/);
  assert.equal(prompted, false);
  assert.equal(properties.OWNER_ID, undefined);
});

test('the registered project administrator can bootstrap the owner once', () => {
  const context = createBotContext();
  const properties = { BACKUP_ADMIN_EMAIL: 'admin@example.test' };
  context.PropertiesService = { getScriptProperties() { return {
    getProperty(key) { return properties[key] || ''; },
    setProperty(key, value) { properties[key] = value; }
  }; } };
  context.Session = {
    getActiveUser() { return { getEmail() { return 'admin@example.test'; } }; },
    getEffectiveUser() { return { getEmail() { return 'admin@example.test'; } }; }
  };
  context.getSetting_ = function () { return ''; };
  context.runMenuAction_ = function (_title, callback) { callback(); };
  context.promptText_ = function () { return '9001'; };
  context.getSpreadsheet_ = function () { return {}; };
  context.ensureSchemas_ = function () {};
  context.upsertSetting_ = function () {};
  context.uiAlert_ = function () {};
  evaluate(context, 'setOwnerId()');
  assert.equal(properties.OWNER_ID, '9001');
  assert.equal(properties.OWNER_ID_LOCKED, 'true');
});

test('registered super-owner cannot be replaced through the setup menu', () => {
  const context = createBotContext();
  const properties = { OWNER_ID: '9001', OWNER_ID_LOCKED: 'true' };
  let prompted = false;
  context.PropertiesService = { getScriptProperties() { return {
    getProperty(key) { return properties[key] || ''; },
    setProperty(key, value) { properties[key] = value; }
  }; } };
  context.getSetting_ = function () { return ''; };
  context.runMenuAction_ = function (_title, callback) { callback(); };
  context.promptText_ = function () { prompted = true; return '42'; };
  context.uiAlert_ = function () {};
  evaluate(context, 'setOwnerId()');
  assert.equal(prompted, false);
  assert.equal(properties.OWNER_ID, '9001');
  assert.equal(properties.OWNER_ID_LOCKED, 'true');
});
