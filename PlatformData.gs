const PERMISSION_LABELS_ = Object.freeze({
  P1: 'مدیریت ریمیکس',
  P2: 'مدیریت کانال',
  P3: 'مدیریت کاربران',
  P4: 'مدیریت تبلیغات',
  P5: 'مدیریت VIP',
  P6: 'مشاهده آمار',
  P7: 'ارسال پیام',
  P8: 'مدیریت عضویت',
  P9: 'مدیریت دمو',
  P10: 'مدیریت محتوا',
  P11: 'تنظیمات اختصاصی',
  P12: 'دسترسی کامل ریمیکسر'
});

const PLATFORM_CACHE_TTL_ = 900;

function ensureDefaultRoles_(spreadsheet) {
  const defaults = [
    { role_id: 'role_content', name: 'مدیر محتوا', permissions_json: ['P1', 'P9', 'P10'] },
    { role_id: 'role_ads', name: 'مدیر تبلیغات', permissions_json: ['P4', 'P7'] },
    { role_id: 'role_users', name: 'مدیر کاربران', permissions_json: ['P3', 'P5', 'P6'] },
    { role_id: 'role_full', name: 'مدیر کامل ریمیکسر', permissions_json: ['P12'] }
  ];
  defaults.forEach(function (role) {
    if (!findRecord_('Roles', role.role_id)) {
      appendRecord_('Roles', {
        role_id: role.role_id,
        name: role.name,
        permissions_json: JSON.stringify(role.permissions_json),
        created_at: new Date(),
        created_by: getOwnerId_() || ''
      });
    }
  });
}

function sheetFor_(sheetName) {
  const sheet = getSpreadsheet_().getSheetByName(sheetName);
  if (!sheet) throw new Error('تب ' + sheetName + ' پیدا نشد؛ ابتدا ساخت دیتابیس را اجرا کنید.');
  return sheet;
}

function headersFor_(sheetName) {
  for (let i = 0; i < SCHEMAS_.length; i += 1) {
    if (SCHEMAS_[i].name === sheetName) return SCHEMAS_[i].headers;
  }
  throw new Error('ساختار تب ' + sheetName + ' تعریف نشده است.');
}

function valuesToRecord_(headers, values) {
  const record = {};
  headers.forEach(function (header, index) { record[header] = values[index]; });
  return record;
}

function findRecord_(sheetName, key) {
  const sheet = sheetFor_(sheetName);
  const headers = headersFor_(sheetName);
  if (sheet.getLastRow() < 2) return null;
  const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(String(key))
    .matchEntireCell(true)
    .findNext();
  if (!match) return null;
  return valuesToRecord_(headers, sheet.getRange(match.getRow(), 1, 1, headers.length).getValues()[0]);
}

function findRecordRow_(sheetName, key) {
  const sheet = sheetFor_(sheetName);
  if (sheet.getLastRow() < 2) return 0;
  const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(String(key))
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : 0;
}

function listRecords_(sheetName, limit) {
  const sheet = sheetFor_(sheetName);
  const headers = headersFor_(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const startRow = limit ? Math.max(2, lastRow - Number(limit) + 1) : 2;
  const rowCount = lastRow - startRow + 1;
  return sheet.getRange(startRow, 1, rowCount, headers.length).getValues()
    .map(function (values) { return valuesToRecord_(headers, values); });
}

function appendRecord_(sheetName, record) {
  const sheet = sheetFor_(sheetName);
  const headers = headersFor_(sheetName);
  const values = headers.map(function (header) { return safeSheetValue_(record[header]); });
  sheet.appendRow(values);
  return record;
}

function saveRecord_(sheetName, record) {
  const sheet = sheetFor_(sheetName);
  const headers = headersFor_(sheetName);
  const key = record[headers[0]];
  if (key === undefined || key === null || String(key) === '') {
    throw new Error('کلید اصلی برای تب ' + sheetName + ' خالی است.');
  }
  const row = findRecordRow_(sheetName, key);
  let merged = {};
  if (row) merged = valuesToRecord_(headers, sheet.getRange(row, 1, 1, headers.length).getValues()[0]);
  Object.keys(record).forEach(function (field) { merged[field] = record[field]; });
  const values = headers.map(function (header) { return safeSheetValue_(merged[header]); });
  if (row) sheet.getRange(row, 1, 1, headers.length).setValues([values]);
  else sheet.appendRow(values);
  return merged;
}

function safeSheetValue_(value) {
  if (typeof value === 'string' && /^\s*=/.test(value)) return "'" + value;
  return value === undefined || value === null ? '' : value;
}

function deleteRecord_(sheetName, key) {
  const row = findRecordRow_(sheetName, key);
  if (!row) return false;
  sheetFor_(sheetName).deleteRow(row);
  return true;
}

function newId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function parseJson_(value, fallback) {
  try { return value ? JSON.parse(String(value)) : fallback; } catch (ignored) { return fallback; }
}

function asDate_(value) {
  if (value instanceof Date) return value;
  if (!value) return null;
  const parsed = new Date(value);
  return isFinite(parsed.getTime()) ? parsed : null;
}

function isFuture_(value) {
  const date = asDate_(value);
  return !date || date.getTime() > Date.now();
}

function logActivity_(actorId, scope, action, targetId, result, details) {
  try {
    appendRecord_('ActivityLogs', {
      log_id: newId_(),
      actor_id: String(actorId || ''),
      scope: String(scope || ''),
      action: String(action || ''),
      target_id: String(targetId || ''),
      result: String(result || 'ok'),
      created_at: new Date(),
      details_json: JSON.stringify(details || {})
    });
  } catch (error) {
    logError_('logActivity_', error, '');
  }
}

function userCacheKey_(userId) {
  return 'platform_user_seen_' + String(userId);
}

function ensureUser_(from) {
  if (!from || !from.id) return null;
  const id = String(from.id);
  const cache = CacheService.getScriptCache();
  const key = userCacheKey_(id);
  const cached = cache.get(key);
  if (cached) {
    const cachedUser = parseJson_(cached, null);
    if (cachedUser) return cachedUser;
  }

  const existing = findRecord_('Users', id);
  const now = new Date();
  const record = {
    telegram_id: id,
    username: from.username || '',
    first_name: from.first_name || '',
    last_name: from.last_name || '',
    status: existing && existing.status ? existing.status : 'active',
    created_at: existing && existing.created_at ? existing.created_at : now,
    last_seen_at: now,
    notes: existing && existing.notes ? existing.notes : ''
  };
  saveRecord_('Users', record);
  cache.put(key, JSON.stringify(record), PLATFORM_CACHE_TTL_);
  return record;
}

function getRecord_(sheetName, key) {
  try { return findRecord_(sheetName, key); } catch (error) { return null; }
}

function getRemixer_(userId) {
  return getRecord_('Remixers', String(userId));
}

function remixerPermissions_(remixer) {
  const permissions = parseJson_(remixer && remixer.permissions_json, []);
  return Array.isArray(permissions) ? permissions.filter(function (code) { return Boolean(PERMISSION_LABELS_[code]); }) : [];
}

function getPashaUserId_() {
  return String(getSetting_('PASHA_USER_ID') || '').trim();
}

function isPashaUser_(userId) {
  const pashaId = getPashaUserId_();
  return Boolean(pashaId) && String(userId) === pashaId && !isOwner_(userId);
}

function remixerIsActive_(remixer) {
  return Boolean(remixer)
    && isPashaUser_(remixer.telegram_id)
    && String(remixer.status || '').toLowerCase() === 'active'
    && isFuture_(remixer.expires_at);
}

function hasPermission_(userId, permissionCode) {
  if (isOwner_(userId)) return true;
  if (!isPashaUser_(userId)) return false;
  const remixer = getRemixer_(userId);
  if (!remixerIsActive_(remixer)) return false;
  // This bot has one dedicated Pasha account, not a general permission marketplace.
  return ['P1', 'P6', 'P8'].indexOf(String(permissionCode)) !== -1;
}

function requirePermission_(userId, permissionCode) {
  if (isOwner_(userId)) return true;
  if (!hasPermission_(userId, permissionCode)) throw new Error('این عملیات برای حساب شما مجاز نیست (' + permissionCode + ').');
  return true;
}

function canAccessChannel_(userId, channel) {
  if (!channel) return false;
  if (isOwner_(userId)) return true;
  if (!isPashaUser_(userId) || !hasPermission_(userId, 'P1')) return false;
  const ownerId = String(getOwnerId_() || '');
  const pashaId = getPashaUserId_();
  const settings = parseJson_(channel.settings_json, {});
  return String(channel.owner_id || '') === ownerId
    || String(channel.owner_id || '') === pashaId
    || settings.pasha_shared === true;
}

function ownsChannel_(userId, channel) {
  return Boolean(channel) && (isOwner_(userId) || String(channel.owner_id) === String(userId));
}

function canManageChannel_(userId, channel) {
  if (isOwner_(userId)) return Boolean(channel);
  return hasPermission_(userId, 'P2') && ownsChannel_(userId, channel);
}

function canManageMembershipChannel_(userId, channel) {
  if (!channel) return false;
  if (isOwner_(userId)) return true;
  if (!hasPermission_(userId, 'P8') || !canAccessChannel_(userId, channel)) return false;
  const channelOwnerId = String(channel.owner_id || '');
  return channelOwnerId === String(getOwnerId_() || '') || channelOwnerId === getPashaUserId_();
}

function canManageRemix_(userId, remix) {
  if (!remix) return false;
  if (isOwner_(userId)) return true;
  if (!hasPermission_(userId, 'P1')) return false;
  const channel = getRecord_('Channels', String(remix.channel_id || ''));
  if (!channel || String(channel.status || '') !== 'active' || !canAccessChannel_(userId, channel)) return false;
  const remixOwnerId = String(remix.owner_id || '');
  const ownerId = String(getOwnerId_() || '');
  const pashaId = getPashaUserId_();
  const channelOwnerId = String(channel.owner_id || '');
  return remixOwnerId === ownerId || remixOwnerId === pashaId
    || (!remixOwnerId && (channelOwnerId === ownerId || channelOwnerId === pashaId));
}

function listAccessibleChannels_(userId) {
  return listRecords_('Channels').filter(function (channel) {
    return String(channel.status) === 'active' && canAccessChannel_(userId, channel);
  });
}

function getCurrentSession_(userId) {
  const key = 'platform_session_' + String(userId);
  const cache = CacheService.getScriptCache();
  const cached = cache.get(key);
  if (cached === '__none__') return null;
  if (cached) {
    const session = parseJson_(cached, null);
    if (session && isFuture_(session.expires_at)) return session;
    cache.remove(key);
  }
  const sessionRecord = getRecord_('Sessions', String(userId));
  if (!sessionRecord || !sessionRecord.state) {
    cache.put(key, '__none__', 60);
    return null;
  }
  if (!isFuture_(sessionRecord.expires_at)) {
    clearSession_(userId);
    return null;
  }
  const session = {
    state: sessionRecord.state,
    step: sessionRecord.step,
    data: parseJson_(sessionRecord.data_json, {}),
    expires_at: sessionRecord.expires_at
  };
  cache.put(key, JSON.stringify(session), PLATFORM_CACHE_TTL_);
  return session;
}

function saveSession_(userId, state, step, data, hours) {
  const expiry = new Date(Date.now() + (hours || 12) * 60 * 60 * 1000);
  const previous = getCurrentSession_(userId);
  const sessionData = JSON.parse(JSON.stringify(data || {}));
  delete sessionData.__back;
  if (previous && previous.state) {
    const previousData = JSON.parse(JSON.stringify(previous.data || {}));
    delete previousData.__back;
    sessionData.__back = { state: previous.state, step: previous.step, data: previousData };
  }
  const session = { state: state, step: step, data: sessionData, expires_at: expiry.toISOString() };
  saveRecord_('Sessions', {
    telegram_id: String(userId), state: state, step: step,
    data_json: JSON.stringify(sessionData), updated_at: new Date(), expires_at: expiry
  });
  CacheService.getScriptCache().put('platform_session_' + String(userId), JSON.stringify(session), PLATFORM_CACHE_TTL_);
  return session;
}

function clearSession_(userId) {
  try {
    const existing = findRecord_('Sessions', String(userId));
    if (existing) saveRecord_('Sessions', {
      telegram_id: String(userId), state: '', step: '', data_json: '{}',
      updated_at: new Date(), expires_at: new Date(0)
    });
  } catch (ignored) {}
  CacheService.getScriptCache().put('platform_session_' + String(userId), '__none__', 60);
}

function vipSubscriptionOwnerId_(subscription) {
  if (subscription && subscription.owner_id) return String(subscription.owner_id);
  const plan = subscription && getRecord_('VIPPlans', String(subscription.plan_id));
  return String(plan && plan.owner_id || getOwnerId_() || '');
}

function getUserVipSubscription_(userId, ownerId) {
  const records = listRecords_('VIPSubscriptions');
  const planOwners = {};
  listRecords_('VIPPlans').forEach(function (plan) {
    planOwners[String(plan.plan_id)] = String(plan.owner_id || getOwnerId_() || '');
  });
  const now = Date.now();
  const active = records.filter(function (record) {
    const subscriptionOwner = String(record.owner_id || planOwners[String(record.plan_id)] || getOwnerId_() || '');
    const starts = asDate_(record.starts_at);
    const expires = asDate_(record.expires_at);
    return String(record.user_id) === String(userId)
      && String(record.status) === 'active'
      && (!ownerId || subscriptionOwner === String(ownerId))
      && (!starts || starts.getTime() <= now)
      && expires && expires.getTime() > now;
  });
  active.sort(function (a, b) { return asDate_(b.expires_at).getTime() - asDate_(a.expires_at).getTime(); });
  return active[0] || null;
}

function getLatestVipSubscription_(userId, ownerId) {
  const planOwners = {};
  listRecords_('VIPPlans').forEach(function (plan) {
    planOwners[String(plan.plan_id)] = String(plan.owner_id || getOwnerId_() || '');
  });
  const now = Date.now();
  const upcomingOrActive = listRecords_('VIPSubscriptions').filter(function (record) {
    const subscriptionOwner = String(record.owner_id || planOwners[String(record.plan_id)] || getOwnerId_() || '');
    const expires = asDate_(record.expires_at);
    return String(record.user_id) === String(userId)
      && String(record.status) === 'active'
      && (!ownerId || subscriptionOwner === String(ownerId))
      && expires && expires.getTime() > now;
  });
  upcomingOrActive.sort(function (a, b) { return asDate_(b.expires_at).getTime() - asDate_(a.expires_at).getTime(); });
  return upcomingOrActive[0] || null;
}

function userIsVip_(userId) {
  return Boolean(getUserVipSubscription_(userId));
}

function userIsVipForRemix_(userId, remix) {
  if (!remix) return false;
  const ownerId = String(remix.owner_id || '');
  if (ownerId && getUserVipSubscription_(userId, ownerId)) return true;
  const superOwnerId = String(getOwnerId_() || '');
  return Boolean(superOwnerId && ownerId !== superOwnerId && getUserVipSubscription_(userId, superOwnerId));
}

function tenantAudienceUserIds_(tenantId) {
  const ownerId = String(tenantId || '');
  const ids = {};
  if (ownerId && ownerId === String(getOwnerId_() || '')) {
    listRecords_('Users').forEach(function (user) { ids[String(user.telegram_id)] = true; });
    return ids;
  }
  const remixIds = {};
  listRecords_('Remixes').forEach(function (remix) {
    if (String(remix.owner_id) === ownerId) remixIds[String(remix.remix_id)] = true;
  });
  listRecords_('Downloads').forEach(function (download) {
    if (String(download.status) === 'sent' && remixIds[String(download.remix_id)]) ids[String(download.user_id)] = true;
  });
  return ids;
}

function userBelongsToTenantAudience_(userId, tenantId) {
  const audience = tenantAudienceUserIds_(tenantId);
  return audience[String(userId)] === true;
}

function supportScopesForUser_(userId) {
  const superOwnerId = String(getOwnerId_() || '');
  const scopes = [{ id: superOwnerId, label: '🛡 پشتیبانی عمومی' }];
  const remixById = {};
  const channelNames = {};
  listRecords_('Channels').forEach(function (channel) {
    channelNames[String(channel.channel_id)] = String(channel.display_name || channel.channel_id);
  });
  listRecords_('Remixes').forEach(function (remix) {
    remixById[String(remix.remix_id)] = remix;
  });
  const tenantNames = {};
  listRecords_('Downloads').forEach(function (download) {
    if (String(download.user_id) !== String(userId) || String(download.status) !== 'sent') return;
    const remix = remixById[String(download.remix_id)];
    if (!remix) return;
    const tenantId = String(remix.owner_id || '');
    if (!tenantId || tenantId === superOwnerId || tenantNames[tenantId]) return;
    tenantNames[tenantId] = channelNames[String(remix.channel_id)] || ('ریمیکسر ' + tenantId);
  });
  Object.keys(tenantNames).sort().slice(0, 20).forEach(function (tenantId) {
    scopes.push({ id: tenantId, label: '🎵 پشتیبانی: ' + tenantNames[tenantId] });
  });
  return scopes;
}

function adIsActive_(ad) {
  if (!ad || String(ad.status) !== 'active') return false;
  const now = Date.now();
  const starts = asDate_(ad.starts_at);
  const ends = asDate_(ad.ends_at);
  return (!starts || starts.getTime() <= now) && (!ends || ends.getTime() > now);
}

function normalizeChannelId_(value) {
  return String(value || '').trim();
}

function checkBotChannelAdmin_(chatId) {
  const chat = telegramRequest_('getChat', { chat_id: chatId });
  if (chat.type !== 'channel') throw new Error('شناسه واردشده مربوط به کانال نیست.');
  const bot = telegramRequest_('getMe', {});
  const member = telegramRequest_('getChatMember', { chat_id: chat.id, user_id: bot.id });
  if (member.status !== 'administrator' && member.status !== 'creator') throw new Error('ربات مدیر کانال نیست. ابتدا ربات را به‌عنوان ادمین کانال اضافه کنید.');
  if (member.can_post_messages === false) throw new Error('ربات مجوز ارسال پست در کانال را ندارد.');
  return { chat: chat, member: member };
}

function isMemberStatus_(member) {
  if (!member) return false;
  return member.status === 'creator' || member.status === 'administrator' || member.status === 'member'
    || (member.status === 'restricted' && member.is_member === true);
}
