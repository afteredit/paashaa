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
        Users: 'telegram_id', Remixers: 'telegram_id', Channels: 'channel_id', Artists: 'artist_id',
        Remixes: 'remix_id', VIPPlans: 'plan_id', VIPSubscriptions: 'subscription_id',
        Payments: 'payment_id', Ads: 'ad_id', SupportTickets: 'ticket_id',
        Sessions: 'telegram_id', MembershipChannels: 'membership_id', BroadcastQueue: 'job_id', PublishQueue: 'job_id'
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
        Users: 'telegram_id', Remixers: 'telegram_id', Channels: 'channel_id', Artists: 'artist_id',
        Remixes: 'remix_id', VIPPlans: 'plan_id', VIPSubscriptions: 'subscription_id',
        Payments: 'payment_id', Ads: 'ad_id', SupportTickets: 'ticket_id',
        Sessions: 'telegram_id', MembershipChannels: 'membership_id', BroadcastQueue: 'job_id', PublishQueue: 'job_id'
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
    Artists: 'updated_at',
    BroadcastQueue: 'demo_message_id',
    PublishQueue: 'created_by',
    Remixes: 'audio_post_mode',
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

test('artist names are parsed one per line, tagged automatically, and reused per remixer', () => {
  const context = createBotContext();
  context.artistInput = ['Nova Ray', 'NOVA RAY', 'Sahar & Co.'].join(String.fromCharCode(10));
  assert.deepEqual(Array.from(evaluate(context, 'parseArtistNames_(artistInput)'), String), ['Nova Ray', 'Sahar & Co.']);
  assert.equal(evaluate(context, "artistHashtag_('Nova Ray')"), '#Nova_Ray');
  assert.equal(evaluate(context, "artistHashtag_('Sahar & Co.')"), '#Sahar_Co');
  context.reservedArtistInput = ['constructor', '__proto__'].join(String.fromCharCode(10));
  assert.deepEqual(Array.from(evaluate(context, 'parseArtistNames_(reservedArtistInput)'), String), ['constructor', '__proto__']);

  let sequence = 0;
  context.Utilities.getUuid = function () { sequence += 1; return 'artist-id-' + sequence; };
  evaluate(context, "rememberArtistNames_('42', '42', ['Nova Ray', 'NOVA RAY', 'Sahar & Co.'])");
  context.__records.Remixes = [
    { remix_id: 'legacy', owner_id: '43', artist: 'Other Artist', status: 'published' }
  ];
  assert.equal(context.__records.Artists.length, 2);
  assert.deepEqual(Array.from(evaluate(context, "knownArtistNames_('42', '42')"), String).sort(), ['Nova Ray', 'Sahar & Co.'].sort());
  assert.deepEqual(Array.from(evaluate(context, "knownArtistNames_('43', '43')"), String), ['Other Artist']);
});

test('artist upload combines existing selections with multiple newly entered names', () => {
  const context = createBotContext();
  let sequence = 0;
  context.Utilities.getUuid = function () { sequence += 1; return 'artist-id-' + sequence; };
  context.__records.Artists = [{
    artist_id: 'existing-id', owner_id: '9001', name: 'Existing Artist', normalized_name: 'existing artist',
    created_by: '9001', created_at: new Date(0), updated_at: new Date(0)
  }];
  context.advanceUpload_ = function (chatId, userId, step, data) {
    context.__lastAdvance = { chatId, userId, step, data };
  };
  context.artistUploadData = {
    owner_id: '9001', artist_choices: ['Existing Artist'], artist_selected: []
  };
  context.selectArtistMessage = { from: { id: 9001 }, chat: { id: 9001 }, text: '▫️ 1. Existing Artist' };
  evaluate(context, "handleUploadSession_(selectArtistMessage, { step: 'artist', data: artistUploadData })");
  assert.deepEqual(Array.from(context.artistUploadData.artist_selected, String), ['Existing Artist']);

  context.addManualArtistsMessage = { from: { id: 9001 }, chat: { id: 9001 }, text: '✍️ افزودن دستی' };
  evaluate(context, "handleUploadSession_(addManualArtistsMessage, { step: 'artist', data: artistUploadData })");
  assert.equal(context.__lastAdvance.step, 'artist_manual');
  context.manualArtistsMessage = {
    from: { id: 9001 }, chat: { id: 9001 },
    text: ['New Artist', 'Collab Project'].join(String.fromCharCode(10))
  };
  evaluate(context, "handleUploadSession_(manualArtistsMessage, { step: 'artist_manual', data: artistUploadData })");
  assert.deepEqual(Array.from(context.artistUploadData.artist_selected, String), ['Existing Artist', 'New Artist', 'Collab Project']);
  assert.equal(context.__records.Artists.length, 3);

  context.continueArtistMessage = { from: { id: 9001 }, chat: { id: 9001 }, text: '✅ ادامه' };
  evaluate(context, "handleUploadSession_(continueArtistMessage, { step: 'artist', data: artistUploadData })");
  assert.equal(context.__lastAdvance.step, 'remixer_name');
  assert.equal(context.__lastAdvance.data.artist, ['Existing Artist', 'New Artist', 'Collab Project'].join(String.fromCharCode(10)));
});

test('users can browse published remixes by exact artist name', () => {
  const context = createBotContext();
  context.__records.Remixes = [
    { remix_id: 'r1', status: 'published', artist: ['Nova Ray', 'Sahar & Co.'].join(String.fromCharCode(10)), title: 'First', published_at: '2026-01-02T00:00:00Z' },
    { remix_id: 'r2', status: 'published', artist: 'Nova Ray', title: 'Second', published_at: '2026-01-01T00:00:00Z' },
    { remix_id: 'r3', status: 'draft', artist: 'Nova Ray', title: 'Draft' }
  ];
  assert.deepEqual(Array.from(evaluate(context, 'publicArtistNames_()'), String), ['Nova Ray', 'Sahar & Co.']);

  evaluate(context, "showArtistFilterMenu_('100', '100')");
  assert.ok(keyboardTexts(context.__sent.at(-1).keyboard).includes('🎤 1. Nova Ray'));
  context.artistFilterMessage = { chat: { id: 100 }, from: { id: 100 }, text: '🎤 1. Nova Ray' };
  evaluate(context, "handleArtistFilterInput_(artistFilterMessage, { data: { page: 0, page_artist_names: ['Nova Ray'] } })");
  assert.match(context.__sent.at(-1).text, /ریمیکس‌های آرتیست: Nova Ray/);
  const session = evaluate(context, "getCurrentSession_('100')");
  assert.deepEqual(Array.from(session.data.remix_ids, String), ['r1', 'r2']);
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

test('manual demo upload accepts Telegram voice messages and remembers the media type', () => {
  const context = createBotContext();
  context.advanceUpload_ = function (chatId, userId, step, data, prompt) {
    context.__advancedUpload = { chatId, userId, step, data, prompt };
  };
  context.demoMessage = {
    from: { id: 9001 }, chat: { id: 9001 }, voice: { file_id: 'voice-demo-1', duration: 14 }
  };
  context.demoSession = { step: 'demo_file', data: { owner_id: '9001', demo_mode: 'manual' } };
  evaluate(context, 'handleUploadSession_(demoMessage, demoSession)');
  assert.equal(context.__advancedUpload.step, 'ad_id');
  assert.equal(context.__advancedUpload.data.demo_file_id, 'voice-demo-1');
  assert.equal(context.__advancedUpload.data.demo_media_type, 'voice');
  assert.match(context.__advancedUpload.prompt, /تبلیغ/);
});

test('a video can be uploaded in the cover step instead of a photo', () => {
  const context = createBotContext();
  context.advanceUpload_ = function (chatId, userId, step, data) {
    context.__advancedUpload = { step, data };
  };
  context.coverMessage = { from: { id: 9001 }, chat: { id: 9001 }, video: { file_id: 'cover-video-1' } };
  context.coverSession = { step: 'cover', data: { owner_id: '9001' } };
  evaluate(context, 'handleUploadSession_(coverMessage, coverSession)');
  assert.equal(context.__advancedUpload.step, 'video');
  assert.equal(context.__advancedUpload.data.video_file_id, 'cover-video-1');
  assert.equal(context.__advancedUpload.data.cover_file_id, '');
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
  const rows = evaluate(context, "remixInlineKeyboard_({remix_id:'r1', audio_file_id:'audio1', ad_id:'ad1'}, 'ExampleBot')");
  const json = JSON.stringify(rows);
  assert.match(json, /start=dl_r1/);
  assert.match(json, /start=ad_ad1/);
  assert.doesNotMatch(json, /https:\/\/example\.test\/campaign/);
});

test('forwarded channel captions are parsed into safe remix fields, tags, links, and media metadata', () => {
  const context = createBotContext();
  const caption = [
    'NEW REMIX RELEASE',
    'Song & Remix – Remix',
    '',
    'Artist:',
    'Nova Ray — #Nova_Ray',
    'Sahar & Co. — #Sahar_Co',
    '',
    'Remixer: DJ & X',
    'Mixed during a rooftop session.',
    'Details: A bright story',
    'Across two lines.',
    '#House #DeepHouse',
    'Links: Spotify'
  ].join('\n');
  context.forwardedMessage = {
    message_id: 800,
    forward_origin: {
      type: 'channel', message_id: 35,
      chat: { id: -100100, title: 'Original Mixes', username: 'original_mixes' }
    },
    caption,
    caption_entities: [{
      type: 'text_link', offset: caption.indexOf('Spotify'), length: 'Spotify'.length,
      url: 'https://open.spotify.com/track/123'
    }],
    audio: {
      file_id: 'audio-file', file_name: 'song.mp3', title: 'Metadata Song',
      performer: 'Metadata Artist', duration: 180
    }
  };

  const origin = evaluate(context, 'forwardedChannelOrigin_(forwardedMessage)');
  assert.equal(origin.chat_id, '-100100');
  assert.equal(origin.title, 'Original Mixes');
  const parsed = evaluate(context, 'parseForwardedRemixMessage_(forwardedMessage, forwardedChannelOrigin_(forwardedMessage))');
  assert.equal(parsed.title, 'Song & Remix');
  assert.deepEqual(Array.from(parsed.artist, String), ['Nova Ray', 'Sahar & Co.']);
  assert.equal(parsed.remixer_name, 'DJ & X');
  assert.equal(parsed.description, 'Mixed during a rooftop session.\nA bright story\nAcross two lines.');
  assert.equal(parsed.hashtags, '#House #DeepHouse');
  assert.equal(parsed.audio_file_id, 'audio-file');
  assert.equal(parsed.audio_media_type, 'audio');
  assert.equal(parsed.audio_post_mode, 'channel_post');
  assert.equal(parsed.publish_audio_as_post, true);
  const links = JSON.parse(evaluate(context, 'JSON.stringify(' + 'parseForwardedRemixMessage_(forwardedMessage, forwardedChannelOrigin_(forwardedMessage)).additional_links' + ')'));
  assert.deepEqual(links.map((link) => link.label), ['Spotify', 'Source post']);
  assert.equal(links[0].url, 'https://open.spotify.com/track/123');
  assert.equal(links[1].url, 'https://t.me/original_mixes/35');

  context.documentMessage = {
    message_id: 801,
    forward_origin: { type: 'channel', message_id: 36, chat: { id: -100100, title: 'Original Mixes' } },
    document: { file_id: 'document-audio', file_name: 'document-track.mp3', mime_type: 'audio/mpeg', duration: 95 }
  };
  const documentParsed = evaluate(context, 'parseForwardedRemixMessage_(documentMessage, forwardedChannelOrigin_(documentMessage))');
  assert.equal(documentParsed.title, 'document-track');
  assert.equal(documentParsed.audio_file_id, 'document-audio');
  assert.equal(documentParsed.audio_media_type, 'document');
  assert.equal(documentParsed.audio_post_mode, 'channel_post');
});

test('forward import is an additional P1 management action and preserves the manual upload path', () => {
  const denied = createBotContext();
  denied.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z', permissions_json: '[]'
  };
  assert.equal(evaluate(denied, "startRemixForwardImport_(42, '42')"), 'DENIED');
  assert.equal(denied.__records.Sessions, undefined);

  const context = createBotContext();
  context.__records.Channels = [{
    channel_id: '-1009001', owner_id: '9001', display_name: 'Main Channel', status: 'active', settings_json: '{}'
  }];
  const managementButtons = keyboardTexts(evaluate(context, "remixManagementKeyboard_('9001')"));
  assert.ok(managementButtons.includes('➕ آپلود ریمیکس جدید'));
  assert.ok(managementButtons.includes('📥 واردکردن با فوروارد'));
  evaluate(context, "handleMenuAction_({ chat: { id: 9001 } }, '9001', '📥 واردکردن با فوروارد')");
  const importSession = evaluate(context, "getCurrentSession_('9001')");
  assert.equal(importSession.state, 'import_remix');
  assert.equal(importSession.step, 'forward_message');
  assert.match(context.__sent.at(-1).text, /یک پیام ریمیکس را از کانال فوروارد کنید/);

  const multi = createBotContext();
  multi.__records.Channels = [
    { channel_id: '-1009001', owner_id: '9001', display_name: 'Main Channel', status: 'active', settings_json: '{}' },
    { channel_id: '-1009002', owner_id: '9001', display_name: 'Second Channel', status: 'active', settings_json: '{}' }
  ];
  evaluate(multi, "startRemixForwardImport_(9001, '9001')");
  const channelSession = evaluate(multi, "getCurrentSession_('9001')");
  assert.equal(channelSession.step, 'channel');
  const choices = Array.from(channelSession.data.channel_choices, (item) => ({ id: String(item.id), label: String(item.label) }));
  evaluate(multi, `handleRemixForwardImport_(
    { from: { id: 9001 }, chat: { id: 9001 }, text: ${JSON.stringify(choices[1].label)} },
    getCurrentSession_('9001')
  )`);
  const selectedSession = evaluate(multi, "getCurrentSession_('9001')");
  assert.equal(selectedSession.step, 'forward_message');
  assert.equal(selectedSession.data.channel_id, '-1009002');

  const manual = createBotContext();
  manual.__records.Channels = context.__records.Channels;
  evaluate(manual, "startRemixUpload_(9001, '9001')");
  const uploadSession = evaluate(manual, "getCurrentSession_('9001')");
  assert.equal(uploadSession.state, 'upload_remix');
  assert.equal(uploadSession.step, 'title');
});

test('a forwarded channel remix is tenant-scoped and saved as a draft pending the user choice', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]', channel_ids_json: '["-1004200"]'
  };
  context.__records.Channels = [{
    channel_id: '-1004200', owner_id: '9001', display_name: 'Shared Channel', status: 'active', settings_json: '{}'
  }];
  context.importMessage = {
    from: { id: 42 }, chat: { id: 42 }, message_id: 900,
    forward_origin: {
      type: 'channel', message_id: 25,
      chat: { id: -10077, title: 'Source Channel', username: 'source_channel' }
    },
    caption: ['Imported Title – Remix', 'Artist:', 'Nova Ray — #Nova_Ray', 'Details: Story text'].join('\n'),
    audio: { file_id: 'forwarded-full-audio', file_name: 'imported.mp3', duration: 165 }
  };

  evaluate(context, "handleRemixForwardImport_(importMessage, { state: 'import_remix', step: 'forward_message', data: { channel_id: '-1004200' } })");
  const remix = context.__records.Remixes[0];
  assert.equal(remix.status, 'draft');
  assert.equal(remix.owner_id, '42');
  assert.equal(remix.channel_id, '-1004200');
  assert.equal(remix.title, 'Imported Title');
  assert.equal(remix.artist, 'Nova Ray');
  assert.equal(remix.description, 'Story text');
  assert.equal(remix.audio_file_id, 'forwarded-full-audio');
  assert.equal(remix.audio_post_mode, 'channel_post');
  assert.equal(remix.published_at, '');
  assert.equal(remix.channel_message_id, '');
  assert.equal(JSON.parse(remix.additional_links_json)[0].url, 'https://t.me/source_channel/25');
  const session = evaluate(context, "getCurrentSession_('42')");
  assert.equal(session.state, 'import_remix');
  assert.equal(session.step, 'choice');
  assert.equal(session.data.remix_id, remix.remix_id);
  const buttons = keyboardTexts(context.__sent.at(-1).keyboard);
  assert.ok(buttons.includes('💾 فقط ثبت در فهرست'));
  assert.ok(buttons.includes('📢 انتشار در کانال'));
  assert.match(context.__sent.at(-1).text, /به‌صورت پیش‌نویس ثبت شد/);
  assert.match(context.__sent.at(-1).text, /📝 Story: Story text/);
});

test('forward import rejects non-channel forwards and inaccessible destination channels', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z',
    permissions_json: '["P1"]', channel_ids_json: '[]'
  };
  context.__records.Channels = [{
    channel_id: '-1009001', owner_id: '9001', display_name: 'Other Tenant Channel', status: 'active', settings_json: '{}'
  }];
  context.nonChannelForward = {
    from: { id: 42 }, chat: { id: 42 }, message_id: 1,
    forward_origin: { type: 'hidden_user', sender_user: { id: 12 } }, text: 'A remix'
  };
  evaluate(context, "handleRemixForwardImport_(nonChannelForward, { step: 'forward_message', data: { channel_id: '-1009001' } })");
  assert.equal(context.__records.Remixes, undefined);
  assert.match(context.__sent.at(-1).text, /فورواردشده از کانال نیست/);

  context.channelForward = {
    from: { id: 42 }, chat: { id: 42 }, message_id: 2,
    forward_origin: { type: 'channel', message_id: 18, chat: { id: -10077, title: 'Source' } }, text: 'A remix'
  };
  assert.equal(evaluate(context, "handleRemixForwardImport_(channelForward, { step: 'forward_message', data: { channel_id: '-1009001' } })"), 'DENIED');
  assert.equal(context.__records.Remixes, undefined);
});

test('import draft choice supports save-only and immediate publish without bypassing tenant ownership', () => {
  const saveContext = createBotContext();
  saveContext.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z', permissions_json: '["P1"]'
  };
  saveContext.__records.Remixes = [{ remix_id: 'r42', owner_id: '42', status: 'draft', title: 'Saved Track' }];
  evaluate(saveContext, `handleRemixForwardImport_(
    { from: { id: 42 }, chat: { id: 42 }, text: '💾 فقط ثبت در فهرست' },
    { state: 'import_remix', step: 'choice', data: { remix_id: 'r42', publish_audio_as_post: false } }
  )`);
  assert.equal(saveContext.__records.Remixes[0].status, 'draft');
  assert.match(saveContext.__sent.at(-1).text, /به‌صورت پیش‌نویس ذخیره شد/);

  const publishContext = createBotContext();
  publishContext.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z', permissions_json: '["P1"]'
  };
  publishContext.__records.Remixes = [{ remix_id: 'r42', owner_id: '42', status: 'draft', title: 'Imported Track' }];
  evaluate(publishContext, `publishRemix_ = function (chatId, actorId, remixId, options) {
    __publishCall = { chatId: chatId, actorId: actorId, remixId: remixId, options: options };
    return 'PUBLISHED';
  }`);
  const result = evaluate(publishContext, `handleRemixForwardImport_(
    { from: { id: 42 }, chat: { id: 42 }, text: '📢 انتشار در کانال' },
    { state: 'import_remix', step: 'choice', data: { remix_id: 'r42', publish_audio_as_post: true } }
  )`);
  assert.equal(result, 'PUBLISHED');
  assert.equal(publishContext.__publishCall.actorId, '42');
  assert.equal(publishContext.__publishCall.remixId, 'r42');
  assert.equal(publishContext.__publishCall.options.importedAudioAsPost, true);
});

test('a P1 remixer cannot publish another tenant’s imported draft', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z', permissions_json: '["P1"]'
  };
  context.__records.Remixes = [{ remix_id: 'r43', owner_id: '43', status: 'draft', title: 'Other Tenant Track' }];
  context.publishAttempts = 0;
  evaluate(context, "publishRemix_ = function () { publishAttempts += 1; }");
  evaluate(context, `handleRemixForwardImport_(
    { from: { id: 42 }, chat: { id: 42 }, text: '📢 انتشار در کانال' },
    { state: 'import_remix', step: 'choice', data: { remix_id: 'r43', publish_audio_as_post: true } }
  )`);
  assert.equal(context.publishAttempts, 0);
  assert.match(context.__sent.at(-1).text, /پیش‌نویس پیدا نشد/);
});

test('imported Audio and Document posts publish their forwarded media and retain download links', () => {
  ['audio', 'document'].forEach((mediaType, index) => {
    const context = createBotContext();
    context.__records.Channels = [{
      channel_id: '-1009001', owner_id: '9001', display_name: 'Main Channel', status: 'active', settings_json: '{}'
    }];
    context.__records.Remixes = [{
      remix_id: 'import-' + mediaType, owner_id: '9001', channel_id: '-1009001', status: 'draft',
      title: 'Imported Track', artist: 'Nova Ray', remixer_name: 'DJ', description: 'Story', hashtags: '#House',
      additional_links_json: '[]', cover_file_id: '', video_file_id: '',
      audio_file_id: 'forwarded-' + mediaType, audio_media_type: mediaType, audio_post_mode: 'channel_post',
      demo_file_id: '', demo_media_type: '', ad_id: '', access_level: 'free',
      channel_message_id: '', demo_message_id: '', downloads_total: 0
    }];
    context.checkBotChannelAdmin_ = function () { return true; };
    context.telegramCalls = [];
    context.telegramRequest_ = function (method, payload) {
      context.telegramCalls.push({ method: method, payload: payload });
      if (method === 'getMe') return { username: 'ExampleBot' };
      return { message_id: 300 + index };
    };
    context.enqueueForwardJob_ = function () {};

    evaluate(context, "publishRemix_(9001, '9001', 'import-" + mediaType + "')");
    const method = mediaType === 'document' ? 'sendDocument' : 'sendAudio';
    const call = context.telegramCalls.find((item) => item.method === method);
    assert.ok(call, method + ' should publish the forwarded source media');
    assert.equal(call.payload[mediaType], 'forwarded-' + mediaType);
    assert.ok(JSON.stringify(call.payload.reply_markup).includes('start=dl_import-' + mediaType));
    const stored = context.__records.Remixes[0];
    assert.equal(stored.status, 'published');
    assert.equal(stored.published_media_type, mediaType);

    context.telegramCalls.length = 0;
    evaluate(context, "deliverRemix_(100, '100', 'import-" + mediaType + "', 'test')");
    const delivery = context.telegramCalls.find((item) => item.method === method);
    assert.ok(delivery, method + ' should also deliver the imported source file');
    assert.equal(delivery.payload[mediaType], 'forwarded-' + mediaType);
  });
});

test('remix posts without a full audio file do not expose a broken download button', () => {
  const context = createBotContext();
  assert.equal(JSON.stringify(evaluate(context, "remixInlineKeyboard_({remix_id:'text-only'}, 'ExampleBot')")), '[]');
  context.__telegramCalls = [];
  context.telegramRequest_ = function (method, payload) {
    context.__telegramCalls.push({ method: method, payload: payload });
    return { message_id: 101 };
  };
  evaluate(context, `broadcastMessageTo_(
    { kind: 'forward', channel_id: '-10042', message_id: '100', demo_message_id: '' },
    200, { inline_keyboard: [] }
  )`);
  assert.equal(context.__telegramCalls[0].payload.reply_markup, undefined);
});

test('post captions render the release layout, artist hashtags, safe links, and channel ID in HTML', () => {
  const context = createBotContext();
  context.__records.Channels = [{ channel_id: '-10042', settings_json: JSON.stringify({ hashtags: '#House' }) }];
  context.captionRemix = {
    remix_id: 'r1', channel_id: '-10042', title: 'Song & Remix', artist: ['Nova Ray', 'Sahar & Co.'].join(String.fromCharCode(10)),
    remixer_name: 'DJ Remix', description: 'New <club> sound', hashtags: '#Dance', instagram_url: 'https://instagram.com/dj',
    remixer_telegram: '@djremixer', additional_links_json: JSON.stringify([
      { label: 'Spotify', url: 'https://open.spotify.com/track?id=42&source=bot' }
    ])
  };
  const caption = evaluate(context, 'formatRemixCaption_(captionRemix)');
  context.caption = caption;
  assert.match(caption, /<b>NEW REMIX RELEASE<\/b>/);
  assert.match(caption, /<b>Song &amp; Remix – Remix<\/b>/);
  assert.match(caption, /<b>Artist:<\/b>\nNova Ray — #Nova_Ray\nSahar &amp; Co\. — #Sahar_Co/);
  assert.match(caption, /<b>Remixer:<\/b> DJ Remix/);
  assert.match(caption, /<b>Remix Channel ID:<\/b> <code>-10042<\/code>$/);
  assert.match(caption, /<a href="https:\/\/open\.spotify\.com\/track\?id=42&amp;source=bot">Spotify<\/a>/);
  assert.match(caption, /<b>Details:<\/b> New &lt;club&gt; sound/);
  assert.ok(evaluate(context, 'captionVisibleText_(caption)').length <= 950);

  const longArtists = Array.from({ length: 8 }, (_, index) => ('Performer' + index + ' ').padEnd(60, 'X'));
  context.longCaptionRemix = Object.assign({}, context.captionRemix, {
    title: 'T'.repeat(120), artist: longArtists.join(String.fromCharCode(10)),
    remixer_name: 'R'.repeat(60), description: 'D'.repeat(180), hashtags: '#LongTag '.repeat(20)
  });
  context.longCaption = evaluate(context, 'formatRemixCaption_(longCaptionRemix)');
  assert.ok(evaluate(context, 'captionVisibleText_(longCaption)').length <= 950);
  assert.match(context.longCaption, /<b>Artist:<\/b>\n#Performer0/);
  assert.doesNotMatch(context.longCaption, /<b>Artist:<\/b>\nPerformer0 /);
});

test('voice demo is the CTA-bearing post and paired campaigns copy both post and demo', () => {
  const context = createBotContext();
  context.__records.Channels = [{
    channel_id: '-1009001', owner_id: '9001', display_name: 'Remix Channel', status: 'active', settings_json: '{}'
  }];
  context.__records.Remixes = [{
    remix_id: 'rVoice', owner_id: '9001', channel_id: '-1009001', status: 'draft', title: 'Voice Demo',
    artist: 'Nova Ray', remixer_name: 'DJ', description: '', hashtags: '', instagram_url: '', remixer_telegram: '',
    additional_links_json: '[]', cover_file_id: 'cover-photo', video_file_id: '', audio_file_id: 'full-song',
    demo_file_id: 'voice-file', demo_media_type: 'voice', demo_message_id: '', ad_id: '', access_level: 'free',
    published_media_type: '', channel_message_id: '', downloads_total: 0
  }];
  context.checkBotChannelAdmin_ = function () { return true; };
  context.clearSession_ = function () {};
  context.__telegramCalls = [];
  context.telegramRequest_ = function (method, payload) {
    context.__telegramCalls.push({ method, payload });
    if (method === 'getMe') return { username: 'ExampleBot' };
    if (method === 'sendPhoto') return { message_id: 101 };
    if (method === 'sendVoice') return { message_id: 102 };
    return { message_id: 103 };
  };
  context.enqueueForwardJob_ = function () { context.__forwardArgs = Array.from(arguments); };
  evaluate(context, "publishRemix_(9001, '9001', 'rVoice')");

  const photo = context.__telegramCalls.find((call) => call.method === 'sendPhoto');
  const voice = context.__telegramCalls.find((call) => call.method === 'sendVoice');
  assert.ok(photo);
  assert.ok(!photo.payload.reply_markup, 'when a demo follows, the button should not sit under the cover');
  assert.ok(voice);
  assert.equal(voice.payload.voice, 'voice-file');
  assert.ok(voice.payload.reply_markup.inline_keyboard.length > 0);
  assert.equal(context.__records.Remixes[0].demo_message_id, '102');
  assert.equal(context.__forwardArgs[5], '102');

  context.__telegramCalls.length = 0;
  context.job = { kind: 'forward', channel_id: '-1009001', message_id: '101', demo_message_id: '102' };
  context.forwardMarkup = { inline_keyboard: [[{ text: 'Download', url: 'https://t.me/ExampleBot?start=dl_rVoice' }]] };
  evaluate(context, 'broadcastMessageTo_(job, 100, forwardMarkup)');
  assert.equal(context.__telegramCalls.length, 2);
  assert.equal(context.__telegramCalls[0].method, 'copyMessage');
  assert.equal(context.__telegramCalls[0].payload.message_id, 101);
  assert.equal(context.__telegramCalls[0].payload.reply_markup, undefined);
  assert.equal(context.__telegramCalls[1].payload.message_id, 102);
  assert.deepEqual(context.__telegramCalls[1].payload.reply_markup, context.forwardMarkup);
});

test('video cover publication keeps download buttons beneath the separate audio demo', () => {
  const context = createBotContext();
  context.__records.Channels = [{
    channel_id: '-1009002', owner_id: '9001', display_name: 'Video Channel', status: 'active', settings_json: '{}'
  }];
  context.__records.Remixes = [{
    remix_id: 'rVideo', owner_id: '9001', channel_id: '-1009002', status: 'draft', title: 'Video Cover',
    artist: 'Nova Ray', remixer_name: 'DJ', additional_links_json: '[]',
    cover_file_id: '', video_file_id: 'video-cover-file', audio_file_id: 'full-song',
    demo_file_id: 'audio-demo-file', demo_media_type: 'audio', demo_message_id: '', ad_id: '', access_level: 'free',
    published_media_type: '', channel_message_id: '', downloads_total: 0
  }];
  context.checkBotChannelAdmin_ = function () { return true; };
  context.clearSession_ = function () {};
  context.telegramCalls = [];
  context.telegramRequest_ = function (method, payload) {
    context.telegramCalls.push({ method, payload });
    if (method === 'getMe') return { username: 'ExampleBot' };
    if (method === 'sendVideo') return { message_id: 201 };
    if (method === 'sendAudio') return { message_id: 202 };
    return { message_id: 203 };
  };
  context.enqueueForwardJob_ = function () {};
  evaluate(context, "publishRemix_(9001, '9001', 'rVideo')");

  const video = context.telegramCalls.find((call) => call.method === 'sendVideo');
  const audio = context.telegramCalls.find((call) => call.method === 'sendAudio');
  assert.ok(video);
  assert.equal(video.payload.video, 'video-cover-file');
  assert.equal(video.payload.reply_markup, undefined);
  assert.ok(audio);
  assert.equal(audio.payload.audio, 'audio-demo-file');
  assert.ok(audio.payload.reply_markup.inline_keyboard.length > 0);
  assert.equal(context.__records.Remixes[0].published_media_type, 'video');
  assert.equal(context.__records.Remixes[0].demo_message_id, '202');
});

test('remix deletion requires confirmation, hides the record, cancels queued jobs, and deletes channel posts', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z', permissions_json: '["P1"]'
  };
  context.__records.Remixes = [
    {
      remix_id: 'rDelete', owner_id: '42', channel_id: '-10042', title: 'My Published Remix', artist: 'Nova Ray',
      status: 'published', channel_message_id: '501', demo_message_id: '502'
    },
    { remix_id: 'rOther', owner_id: '43', channel_id: '-10043', title: 'Other Tenant', artist: 'Other Artist', status: 'published' }
  ];
  context.__records.PublishQueue = [{ job_id: 'p1', remix_id: 'rDelete', status: 'queued' }];
  context.__records.BroadcastQueue = [{ job_id: 'b1', remix_id: 'rDelete', kind: 'forward', status: 'queued' }];
  context.saveSession_ = function (userId, state, step, data) {
    context.__session = { state, step, data };
    return context.__session;
  };
  context.clearSession_ = function () { context.__session = null; };
  context.deleteCalls = [];
  context.telegramRequest_ = function (method, payload) {
    context.deleteCalls.push({ method, payload });
    return true;
  };

  evaluate(context, "handleMenuAction_({ chat: { id: 42 } }, '42', '🗑 حذف ریمیکس')");
  assert.equal(context.__session.state, 'delete_remix');
  assert.equal(context.__session.step, 'select');
  assert.deepEqual(Array.from(context.__session.data.remix_ids, String), ['rDelete']);
  context.managementKeyboard = evaluate(context, "remixManagementKeyboard_('42')");
  assert.ok(keyboardTexts(context.managementKeyboard).includes('🗑 حذف ریمیکس'));
  assert.match(context.__sent.at(-1).text, /ریمیکس موردنظر را برای حذف انتخاب کنید/);

  context.deleteSelection = {
    from: { id: 42 }, chat: { id: 42 }, text: '🗑️ 1. My Published Remix — منتشرشده'
  };
  evaluate(context, 'handleDeleteRemixInput_(deleteSelection, __session)');
  assert.equal(context.__session.step, 'confirm');
  assert.equal(context.__session.data.remix_id, 'rDelete');
  assert.match(context.__sent.at(-1).text, /حذف «My Published Remix»/);
  assert.ok(keyboardTexts(context.__sent.at(-1).keyboard).includes('🗑️ تأیید حذف'));
  assert.ok(keyboardTexts(context.__sent.at(-1).keyboard).includes('❌ لغو حذف'));
  assert.equal(context.__records.Remixes[0].status, 'published', 'selection alone must not delete');

  context.deleteConfirmation = { from: { id: 42 }, chat: { id: 42 }, text: '🗑️ تأیید حذف' };
  evaluate(context, 'handleSessionInput_(deleteConfirmation, __session)');
  assert.equal(context.__records.Remixes[0].status, 'deleted');
  assert.equal(context.__records.PublishQueue[0].status, 'cancelled');
  assert.equal(context.__records.BroadcastQueue[0].status, 'cancelled');
  assert.deepEqual(context.deleteCalls.map((call) => call.payload.message_id), [501, 502]);
  assert.match(context.__sent.at(-1).text, /از فهرست ربات و امکان دانلود حذف شد/);
  assert.deepEqual(Array.from(evaluate(context, 'publicArtistNames_()'), String), ['Other Artist']);
});

test('bot-catalog deletion succeeds even when Telegram refuses to remove an old channel post', () => {
  const context = createBotContext();
  context.__records.Remixes = [{
    remix_id: 'old-post', owner_id: '9001', channel_id: '-10042', title: 'Old Post',
    status: 'published', channel_message_id: '900', demo_message_id: ''
  }];
  context.clearSession_ = function () {};
  context.telegramRequest_ = function () { throw new Error('message is too old'); };
  evaluate(context, "softDeleteRemix_('100', '9001', 'old-post')");
  assert.equal(context.__records.Remixes[0].status, 'deleted');
  assert.match(context.__sent.at(-1).text, /از فهرست ربات و امکان دانلود حذف شد/);
  assert.match(context.__sent.at(-1).text, /ممکن است پیام.*باقی مانده باشد/);
});

test('a remixer cannot delete another tenant remix even with P1', () => {
  const context = createBotContext();
  context.__remixers['42'] = {
    telegram_id: '42', status: 'active', expires_at: '2099-01-01T00:00:00Z', permissions_json: '["P1"]'
  };
  context.__records.Remixes = [{ remix_id: 'r43', owner_id: '43', status: 'published', channel_message_id: '700' }];
  const result = evaluate(context, "softDeleteRemix_('42', '42', 'r43')");
  assert.equal(result, 'DENIED');
  assert.equal(context.__records.Remixes[0].status, 'published');
  assert.equal(context.__writes.length, 0);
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
