/*
 * Telegram + Google Sheets starter for Google Apps Script.
 * Copy this file into the bound Apps Script project (for example, Code.gs).
 * Secrets are stored only in Script Properties, never in cells or logs.
 */
'use strict';

const CONFIG_ = Object.freeze({
  MENU_NAME: '🤖 ربات تلگرام',
  TELEGRAM_API: 'https://api.telegram.org',
  DEDUPE_TTL_SECONDS: 6 * 60 * 60,
  STALE_PROCESSING_MS: 5 * 60 * 1000,
  PROCESSED_UPDATE_RETENTION_HOURS: 24,
  ERROR_LOG_RETENTION_DAYS: 90,
  MAX_TELEGRAM_ATTEMPTS: 4,
  ALLOWED_UPDATES: [
    'message',
    'callback_query',
    'channel_post',
    'edited_channel_post',
    'my_chat_member'
  ]
});

const PROPERTY_KEYS_ = Object.freeze({
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  BOT_TOKEN: 'BOT_TOKEN',
  OWNER_ID: 'OWNER_ID',
  WEB_APP_URL: 'WEB_APP_URL',
  WEBHOOK_SECRET: 'WEBHOOK_SECRET'
});

const SCHEMAS_ = Object.freeze([
  { name: 'Settings', headers: ['key', 'value', 'updated_at'] },
  { name: 'ErrorLogs', headers: ['timestamp', 'source', 'message', 'update_id'] },
  { name: 'ProcessedUpdates', headers: ['update_id', 'received_at', 'status'] }
]);

const MANAGED_TRIGGER_NAMES_ = Object.freeze([
  'publishQueueJob',
  'broadcastJob',
  'notifWorkerJob',
  'maintenanceJob',
  'weeklyTriggerRepairJob'
]);

/** Adds the reusable setup/connection menu to the bound spreadsheet. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu(CONFIG_.MENU_NAME)
    .addItem('۱) ساخت دیتابیس', 'setupProject')
    .addItem('۲) ثبت توکن ربات', 'saveBotToken')
    .addItem('۳) ثبت شناسهٔ مالک', 'setOwnerId')
    .addSeparator()
    .addItem('🔎 بررسی توکن ربات', 'tokenStatus')
    .addItem('اتصال وب‌هوک', 'connectWebhook')
    .addItem('بررسی وب‌هوک', 'checkWebhook')
    .addItem('قطع وب‌هوک', 'disconnectWebhook')
    .addSeparator()
    .addItem('🔍 عیب‌یابی کامل', 'diagnoseAll')
    .addItem('نصب تریگرهای پس‌زمینه', 'installAllTriggers')
    .addItem('اجرای نظافت عمومی الان', 'runMaintenanceNow')
    .addToUi();
}

/** Creates the common tabs, headers, defaults, and stores the bound Sheet ID. */
function setupProject() {
  runMenuAction_('ساخت دیتابیس', function () {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) {
      throw new Error('این اسکریپت را از داخل Google Sheet و از مسیر Extensions → Apps Script باز کنید.');
    }

    PropertiesService.getScriptProperties().setProperty(
      PROPERTY_KEYS_.SPREADSHEET_ID,
      spreadsheet.getId()
    );
    ensureSchemas_(spreadsheet);
    ensureDefaultSetting_(spreadsheet, 'OWNER_ID', '');
    ensureDefaultSetting_(spreadsheet, 'DEFAULT_LANGUAGE', 'fa');

    // Use Spreadsheet.toast (not SpreadsheetApp.toast).
    uiToast_('✅ دیتابیس آماده شد؛ ساختار را می‌توانید هر زمان امن دوباره اجرا کنید.', 'راه‌اندازی');
  });
}

/** Validates the BotFather token with getMe, then saves it privately. */
function saveBotToken() {
  runMenuAction_('ثبت توکن ربات', function () {
    const token = promptText_('ثبت توکن ربات', 'توکن BotFather را وارد کنید. توکن در Script Properties ذخیره می‌شود و نمایش داده نخواهد شد.');
    if (token === null) return;
    if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
      throw new Error('فرمت توکن معتبر نیست. توکن کامل را از @BotFather کپی کنید.');
    }

    const bot = telegramRequest_('getMe', {}, token);
    PropertiesService.getScriptProperties().setProperty(PROPERTY_KEYS_.BOT_TOKEN, token);
    const identity = bot.username ? '@' + bot.username : bot.first_name;
    uiAlert_('توکن ثبت شد', '✅ توکن معتبر است و به‌صورت خصوصی ذخیره شد.\nربات: ' + identity);
  });
}

/** Sets the trusted owner from the spreadsheet UI only. */
function setOwnerId() {
  runMenuAction_('ثبت شناسه مالک', function () {
    const ownerId = promptText_('ثبت شناسهٔ مالک', 'شناسهٔ عددی تلگرام مالک را وارد کنید. این مقدار را از بات‌های نمایش شناسه بگیرید.');
    if (ownerId === null) return;
    if (!/^\d{1,20}$/.test(ownerId) || /^0+$/.test(ownerId)) {
      throw new Error('شناسهٔ مالک باید یک عدد مثبت باشد.');
    }

    PropertiesService.getScriptProperties().setProperty(PROPERTY_KEYS_.OWNER_ID, ownerId);
    const spreadsheet = getSpreadsheet_();
    ensureSchemas_(spreadsheet);
    upsertSetting_(spreadsheet, 'OWNER_ID', ownerId);
    uiAlert_('مالک ثبت شد', '✅ شناسهٔ مالک ذخیره شد. برای امنیت، شناسه در پیام تأیید نمایش داده نمی‌شود.');
  });
}

/** Checks the saved token without revealing it. */
function tokenStatus() {
  runMenuAction_('بررسی توکن ربات', function () {
    const token = PropertiesService.getScriptProperties().getProperty(PROPERTY_KEYS_.BOT_TOKEN);
    if (!token) {
      uiAlert_('وضعیت توکن', '❌ توکنی در Script Properties پیدا نشد. ابتدا «۲) ثبت توکن ربات» را اجرا کنید.');
      return;
    }
    const bot = telegramRequest_('getMe', {}, token);
    const identity = bot.username ? '@' + bot.username : bot.first_name;
    uiAlert_('وضعیت توکن', '✅ توکن معتبر است.\nربات: ' + identity + '\nمحل ذخیره: Script Properties (مخفی)');
  });
}

/** Registers the Apps Script /exec URL with Telegram. */
function connectWebhook() {
  runMenuAction_('اتصال وب‌هوک', function () {
    const enteredUrl = promptText_('اتصال وب‌هوک', 'URL وب‌اپ را وارد کنید؛ باید HTTPS باشد و به /exec ختم شود.');
    if (enteredUrl === null) return;
    const webAppUrl = validateWebAppUrl_(enteredUrl);
    const token = getBotToken_();
    const properties = PropertiesService.getScriptProperties();
    let secret = properties.getProperty(PROPERTY_KEYS_.WEBHOOK_SECRET);
    if (!secret) {
      secret = generateWebhookSecret_();
      properties.setProperty(PROPERTY_KEYS_.WEBHOOK_SECRET, secret);
    }

    const result = telegramRequest_('setWebhook', {
      url: webAppUrl + '?ws=' + encodeURIComponent(secret),
      secret_token: secret,
      drop_pending_updates: true,
      allowed_updates: CONFIG_.ALLOWED_UPDATES
    }, token);

    if (result !== true) throw new Error('تلگرام ثبت وب‌هوک را تأیید نکرد.');
    properties.setProperty(PROPERTY_KEYS_.WEB_APP_URL, webAppUrl);
    uiAlert_('وب‌هوک متصل شد', '✅ وب‌هوک ثبت شد و صف آپدیت‌های قدیمی پاک شد.\nبرای بررسی، «بررسی وب‌هوک» یا «عیب‌یابی کامل» را اجرا کنید.');
  });
}

/** Shows Telegram webhook status with the secret query parameter masked. */
function checkWebhook() {
  runMenuAction_('بررسی وب‌هوک', function () {
    const info = telegramRequest_('getWebhookInfo', {}, getBotToken_());
    const properties = PropertiesService.getScriptProperties();
    const secret = properties.getProperty(PROPERTY_KEYS_.WEBHOOK_SECRET) || '';
    const baseUrl = properties.getProperty(PROPERTY_KEYS_.WEB_APP_URL) || '';
    const expectedUrl = baseUrl && secret ? baseUrl + '?ws=' + encodeURIComponent(secret) : '';
    const actualUrl = String(info.url || '');
    const lines = [
      'URL: ' + maskWebhookUrl_(actualUrl),
      'مطابقت با تنظیمات: ' + (expectedUrl && actualUrl === expectedUrl ? '✅ بله' : '❌ خیر'),
      'در انتظار: ' + Number(info.pending_update_count || 0)
    ];
    if (info.last_error_message) {
      lines.push('آخرین خطای تلگرام: ' + redactText_(info.last_error_message));
    } else {
      lines.push('آخرین خطای تلگرام: ندارد');
    }
    if (info.last_error_date) {
      lines.push('زمان آخرین خطا: ' + new Date(Number(info.last_error_date) * 1000).toLocaleString());
    }
    uiAlert_('وضعیت وب‌هوک', lines.join('\n'));
  });
}

/** Deletes the webhook without asking Telegram to drop its pending updates. */
function disconnectWebhook() {
  runMenuAction_('قطع وب‌هوک', function () {
    const result = telegramRequest_('deleteWebhook', { drop_pending_updates: false }, getBotToken_());
    if (result !== true) throw new Error('تلگرام قطع وب‌هوک را تأیید نکرد.');
    uiAlert_('وب‌هوک قطع شد', '✅ وب‌هوک حذف شد؛ صف آپدیت‌های تلگرام عمداً پاک نشد.');
  });
}

/** Full setup/connection/trigger diagnostics. Values containing secrets are masked. */
function diagnoseAll() {
  runMenuAction_('عیب‌یابی کامل', function () {
    const lines = [];
    const properties = PropertiesService.getScriptProperties().getProperties();
    const hasSpreadsheetId = Boolean(properties[PROPERTY_KEYS_.SPREADSHEET_ID]);
    addDiagnostic_(lines, hasSpreadsheetId, 'شناسهٔ Sheet در Script Properties', hasSpreadsheetId ? 'ثبت شده' : 'ابتدا ساخت دیتابیس را اجرا کنید');
    addDiagnostic_(lines, Boolean(properties[PROPERTY_KEYS_.BOT_TOKEN]), 'توکن ربات', properties[PROPERTY_KEYS_.BOT_TOKEN] ? 'ذخیره شده (مخفی)' : 'ثبت نشده');
    addDiagnostic_(lines, Boolean(getOwnerId_()), 'شناسهٔ مالک', getOwnerId_() ? 'ثبت شده' : 'ثبت نشده');
    addDiagnostic_(lines, Boolean(properties[PROPERTY_KEYS_.WEB_APP_URL]), 'آدرس وب‌اپ', properties[PROPERTY_KEYS_.WEB_APP_URL] ? 'ثبت شده' : 'ثبت نشده');
    addDiagnostic_(lines, Boolean(properties[PROPERTY_KEYS_.WEBHOOK_SECRET]), 'رمز وب‌هوک', properties[PROPERTY_KEYS_.WEBHOOK_SECRET] ? 'ذخیره شده (مخفی)' : 'ساخته نشده');

    let spreadsheet = null;
    try {
      spreadsheet = getSpreadsheet_();
      addDiagnostic_(lines, true, 'دسترسی به Google Sheet', '✅ متصل');
      SCHEMAS_.forEach(function (schema) {
        const sheet = spreadsheet.getSheetByName(schema.name);
        const valid = Boolean(sheet) && schemaHeadersMatch_(sheet, schema.headers);
        addDiagnostic_(lines, valid, 'تب ' + schema.name, valid ? 'سرستون‌ها درست هستند' : 'تب یا سرستون‌ها نیاز به تعمیر دارند');
      });
    } catch (error) {
      addDiagnostic_(lines, false, 'دسترسی به Google Sheet', safeErrorMessage_(error));
    }

    const token = properties[PROPERTY_KEYS_.BOT_TOKEN];
    if (token) {
      try {
        const bot = telegramRequest_('getMe', {}, token);
        addDiagnostic_(lines, true, 'اعتبار توکن با getMe', bot.username ? '@' + bot.username : bot.first_name);
      } catch (error) {
        addDiagnostic_(lines, false, 'اعتبار توکن با getMe', safeErrorMessage_(error));
      }
    } else {
      addDiagnostic_(lines, false, 'اعتبار توکن با getMe', 'توکنی ثبت نشده است');
    }

    if (token) {
      try {
        const info = telegramRequest_('getWebhookInfo', {}, token);
        const secret = properties[PROPERTY_KEYS_.WEBHOOK_SECRET] || '';
        const baseUrl = properties[PROPERTY_KEYS_.WEB_APP_URL] || '';
        const expected = baseUrl && secret ? baseUrl + '?ws=' + encodeURIComponent(secret) : '';
        const webhookMatches = Boolean(expected) && String(info.url || '') === expected;
        addDiagnostic_(lines, webhookMatches, 'وب‌هوک روی تلگرام', webhookMatches ? maskWebhookUrl_(info.url) : 'URL ثبت‌شده با تنظیمات محلی مطابقت ندارد؛ مقدار نمایش‌داده‌شده: ' + maskWebhookUrl_(info.url));
        const pending = Number(info.pending_update_count || 0);
        lines.push((pending === 0 ? '✅' : '⚠️') + ' آپدیت‌های در انتظار — ' + pending);
        if (info.last_error_message) {
          lines.push('❌ آخرین خطای تلگرام — ' + redactText_(info.last_error_message));
        } else {
          lines.push('✅ آخرین خطای تلگرام — ندارد');
        }
      } catch (error) {
        addDiagnostic_(lines, false, 'وضعیت وب‌هوک از تلگرام', safeErrorMessage_(error));
      }
    } else {
      addDiagnostic_(lines, false, 'وضعیت وب‌هوک از تلگرام', 'بدون توکن قابل بررسی نیست');
    }

    try {
      const counts = triggerCounts_();
      MANAGED_TRIGGER_NAMES_.forEach(function (name) {
        const count = counts[name] || 0;
        addDiagnostic_(lines, count === 1, 'تریگر ' + name, count === 1 ? 'نصب است' : 'تعداد نصب‌شده: ' + count);
      });
    } catch (error) {
      addDiagnostic_(lines, false, 'بررسی تریگرها', safeErrorMessage_(error));
    }

    lines.push('');
    lines.push('۵ خطای اخیر:');
    const recentErrors = recentErrorRows_(5, spreadsheet);
    if (!recentErrors.length) {
      lines.push('هیچ خطایی ثبت نشده است.');
    } else {
      recentErrors.forEach(function (row) {
        lines.push('• ' + timeAgo_(row[0]) + ' — ' + redactText_(row[1] + ': ' + row[2]));
      });
    }

    const report = redactText_(lines.join('\n')).slice(0, 9000);
    Logger.log(report);
    uiAlert_('عیب‌یابی کامل', report);
  });
}

/** Removes/recreates all managed time triggers. */
function installAllTriggers() {
  runMenuAction_('نصب تریگرها', function () {
    ScriptApp.getProjectTriggers().forEach(function (trigger) {
      if (MANAGED_TRIGGER_NAMES_.indexOf(trigger.getHandlerFunction()) !== -1) {
        ScriptApp.deleteTrigger(trigger);
      }
    });
    createManagedTriggers_();
    uiAlert_('تریگرها نصب شدند', '✅ چهار تریگر کاری و یک تریگر هفتگیِ ترمیم نصب شدند.\nسه تابع صف تا زمان اضافه‌شدن منطق بات، عمداً خالی هستند.');
  });
}

/** Manual entry point for the generic maintenance task. */
function runMaintenanceNow() {
  runMenuAction_('نظافت عمومی', function () {
    maintenanceJob();
    uiAlert_('نظافت عمومی', '✅ نگهداری عمومی انجام شد.');
  });
}

/** Web app health response. This intentionally reveals no configuration values. */
function doGet() {
  return ContentService.createTextOutput('Telegram bot endpoint is ready.').setMimeType(ContentService.MimeType.TEXT);
}

/** Telegram webhook receiver. The ws query secret is checked before parsing the body. */
function doPost(e) {
  const properties = PropertiesService.getScriptProperties();
  const expectedSecret = properties.getProperty(PROPERTY_KEYS_.WEBHOOK_SECRET) || '';
  const suppliedSecret = e && e.parameter && e.parameter.ws ? String(e.parameter.ws) : '';
  if (!constantTimeEquals_(expectedSecret, suppliedSecret)) {
    logError_('doPost', 'Rejected webhook request: invalid secret.', '');
    return textResponse_('FORBIDDEN');
  }

  let update;
  try {
    const body = e && e.postData && e.postData.contents;
    if (!body) throw new Error('Empty request body.');
    update = JSON.parse(body);
  } catch (error) {
    logError_('doPost', error, '');
    return textResponse_('BAD_REQUEST');
  }

  if (!update || !Number.isSafeInteger(Number(update.update_id)) || Number(update.update_id) < 0) {
    logError_('doPost', 'Update is missing a valid update_id.', '');
    return textResponse_('BAD_REQUEST');
  }

  const updateId = String(update.update_id);
  let claim;
  try {
    claim = claimUpdate_(updateId);
  } catch (error) {
    logError_('doPost', error, updateId);
    return textResponse_('ERROR');
  }
  if (claim.duplicate) return textResponse_('OK');

  try {
    handleUpdate_(update);
    finishUpdate_(claim, 'processed');
    return textResponse_('OK');
  } catch (error) {
    finishUpdate_(claim, 'failed');
    logError_('handleUpdate_', error, updateId);
    return textResponse_('ERROR');
  }
}

/** Generic smoke-test handler. Replace/extend this when the bot's features are defined. */
function handleUpdate_(update) {
  const message = update.message || update.channel_post;
  if (message && message.chat && message.text) {
    const text = String(message.text).trim();
    const command = text.split(/\s+/)[0].split('@')[0].toLowerCase();
    if (command === '/start') {
      telegramRequest_('sendMessage', {
        chat_id: message.chat.id,
        text: 'سلام! ✅ اتصال ربات برقرار است.\nامکانات اختصاصی بات هنوز پیکربندی نشده‌اند.'
      });
    } else if (command === '/help') {
      telegramRequest_('sendMessage', {
        chat_id: message.chat.id,
        text: 'این یک اسکلت اولیهٔ بات است. برای اضافه‌کردن امکانات، بخش handleUpdate_ در code.js را تکمیل کنید.'
      });
    }
  }

  if (update.callback_query && update.callback_query.id) {
    telegramRequest_('answerCallbackQuery', {
      callback_query_id: update.callback_query.id,
      text: 'این بات هنوز منوی اختصاصی ندارد.'
    });
  }
}

/** Background job hooks; fill these in with the bot-specific queue logic. */
function publishQueueJob() {
  // TODO: app-specific scheduled publishing logic.
}

function broadcastJob() {
  // TODO: app-specific send/forward queue logic.
}

function notifWorkerJob() {
  // TODO: app-specific notification logic.
}

/** Generic maintenance: prune old update dedupe records and old error logs. */
function maintenanceJob() {
  try {
    pruneRowsBefore_(
      'ProcessedUpdates',
      2,
      Date.now() - CONFIG_.PROCESSED_UPDATE_RETENTION_HOURS * 60 * 60 * 1000
    );
    pruneRowsBefore_(
      'ErrorLogs',
      1,
      Date.now() - CONFIG_.ERROR_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000
    );
  } catch (error) {
    logError_('maintenanceJob', error, '');
    throw error;
  }
}

/** Weekly repair trigger; recreates missing managed triggers if this trigger still exists. */
function weeklyTriggerRepairJob() {
  const counts = triggerCounts_();
  MANAGED_TRIGGER_NAMES_.forEach(function (name) {
    if (!counts[name]) createOneManagedTrigger_(name);
  });
}

// -----------------------------------------------------------------------------
// Internal helpers
// -----------------------------------------------------------------------------

function ensureSchemas_(spreadsheet) {
  SCHEMAS_.forEach(function (schema) {
    let sheet = spreadsheet.getSheetByName(schema.name);
    if (!sheet) sheet = spreadsheet.insertSheet(schema.name);

    if (sheet.getMaxColumns() < schema.headers.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), schema.headers.length - sheet.getMaxColumns());
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
    } else if (!schemaHeadersMatch_(sheet, schema.headers)) {
      throw new Error('سرستون‌های تب ' + schema.name + ' با ساختار مورد انتظار متفاوت است؛ داده‌ها عمداً بازنویسی نشدند.');
    }

    sheet.setFrozenRows(1);
    sheet.setTabColor('#1f4e78');
    sheet.getRange(1, 1, 1, schema.headers.length)
      .setFontWeight('bold')
      .setFontColor('#ffffff')
      .setBackground('#1f4e78');
    sheet.autoResizeColumns(1, schema.headers.length);
  });
}

function schemaHeadersMatch_(sheet, expectedHeaders) {
  if (!sheet || sheet.getLastRow() < 1 || sheet.getMaxColumns() < expectedHeaders.length) return false;
  const actual = sheet.getRange(1, 1, 1, expectedHeaders.length).getDisplayValues()[0];
  return expectedHeaders.every(function (header, index) {
    return String(actual[index]).trim() === header;
  });
}

function ensureDefaultSetting_(spreadsheet, key, value) {
  const sheet = spreadsheet.getSheetByName('Settings');
  if (!sheet) throw new Error('تب Settings پیدا نشد.');
  const rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues() : [];
  const exists = rows.some(function (row) { return String(row[0]) === key; });
  if (!exists) sheet.appendRow([key, value, new Date()]);
}

function upsertSetting_(spreadsheet, key, value) {
  const sheet = spreadsheet.getSheetByName('Settings');
  if (!sheet) throw new Error('تب Settings پیدا نشد؛ ابتدا «ساخت دیتابیس» را اجرا کنید.');
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let index = 0; index < keys.length; index += 1) {
      if (String(keys[index][0]) === key) {
        sheet.getRange(index + 2, 2, 1, 2).setValues([[value, new Date()]]);
        return;
      }
    }
  }
  sheet.appendRow([key, value, new Date()]);
}

function getSetting_(key) {
  const spreadsheet = tryGetSpreadsheet_();
  if (!spreadsheet) return '';
  const sheet = spreadsheet.getSheetByName('Settings');
  if (!sheet || sheet.getLastRow() < 2) return '';
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (let index = 0; index < rows.length; index += 1) {
    if (String(rows[index][0]) === key) return String(rows[index][1] || '');
  }
  return '';
}

function getOwnerId_() {
  return PropertiesService.getScriptProperties().getProperty(PROPERTY_KEYS_.OWNER_ID) || getSetting_('OWNER_ID');
}

/** Use this helper for authorization checks in future bot-specific handlers. */
function isOwner_(telegramUserId) {
  const ownerId = getOwnerId_();
  return Boolean(ownerId) && String(telegramUserId) === String(ownerId);
}

function getSpreadsheet_() {
  const properties = PropertiesService.getScriptProperties();
  const id = properties.getProperty(PROPERTY_KEYS_.SPREADSHEET_ID);
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (error) {
      throw new Error('بازکردن Sheet ذخیره‌شده ناموفق بود؛ دسترسی و SPREADSHEET_ID را بررسی کنید.');
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    properties.setProperty(PROPERTY_KEYS_.SPREADSHEET_ID, active.getId());
    return active;
  }
  throw new Error('Sheet پیدا نشد؛ اسکریپت را از داخل همان Google Sheet بسازید و «ساخت دیتابیس» را اجرا کنید.');
}

function tryGetSpreadsheet_() {
  try {
    return getSpreadsheet_();
  } catch (error) {
    return null;
  }
}

function getBotToken_() {
  const token = PropertiesService.getScriptProperties().getProperty(PROPERTY_KEYS_.BOT_TOKEN);
  if (!token) throw new Error('توکن ربات ثبت نشده است؛ از منوی Sheet گزینهٔ «۲) ثبت توکن ربات» را اجرا کنید.');
  return token;
}

function promptText_(title, message) {
  const ui = SpreadsheetApp.getUi();
  const result = ui.prompt(title, message, ui.ButtonSet.OK_CANCEL);
  if (result.getSelectedButton() !== ui.Button.OK) return null;
  return String(result.getResponseText() || '').trim();
}

function runMenuAction_(source, action) {
  try {
    action();
  } catch (error) {
    logError_(source, error, '');
    uiAlert_('خطا', safeErrorMessage_(error));
  }
}

function uiAlert_(title, message) {
  SpreadsheetApp.getUi().alert(title, redactText_(message), SpreadsheetApp.getUi().ButtonSet.OK);
}

function uiToast_(message, title) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (spreadsheet) spreadsheet.toast(message, title || CONFIG_.MENU_NAME, 8);
  else uiAlert_(title || CONFIG_.MENU_NAME, message);
}

function validateWebAppUrl_(url) {
  const normalized = String(url || '').trim().replace(/\/$/, '');
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/?#]+\/exec$/.test(normalized)) {
    throw new Error('URL باید به شکل https://script.google.com/macros/s/…/exec باشد؛ لینک /dev یا URL دارای query قابل قبول نیست.');
  }
  return normalized;
}

function generateWebhookSecret_() {
  const seed = Utilities.getUuid() + ':' + Utilities.getUuid();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed);
  const hex = digest.map(function (byte) {
    return ('0' + ((byte + 256) % 256).toString(16)).slice(-2);
  }).join('');
  return hex.slice(0, 40);
}

function constantTimeEquals_(left, right) {
  const a = String(left || '');
  const b = String(right || '');
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }
  return difference === 0 && a.length > 0;
}

function textResponse_(text) {
  return ContentService.createTextOutput(String(text)).setMimeType(ContentService.MimeType.TEXT);
}

/** Claims update_id in a short lock and keeps a six-hour cache plus Sheet fallback. */
function claimUpdate_(updateId) {
  const key = 'telegram_update_' + updateId;
  const cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (cache.get(key)) return { duplicate: true, key: key, row: 0 };

    let rowNumber = 0;
    const spreadsheet = tryGetSpreadsheet_();
    const sheet = spreadsheet && spreadsheet.getSheetByName('ProcessedUpdates');
    if (sheet && sheet.getLastRow() > 1) {
      const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
        .createTextFinder(String(updateId))
        .matchEntireCell(true)
        .findNext();
      if (match) {
        rowNumber = match.getRow();
        const record = sheet.getRange(rowNumber, 2, 1, 2).getValues()[0];
        const receivedAt = record[0] instanceof Date ? record[0].getTime() : 0;
        const age = Date.now() - receivedAt;
        const status = String(record[1] || '');
        const retryStaleProcessing = status === 'processing' && age > CONFIG_.STALE_PROCESSING_MS;
        const retryFailed = status === 'failed';
        if (age >= 0 && age < CONFIG_.DEDUPE_TTL_SECONDS * 1000 && !retryFailed && !retryStaleProcessing) {
          cache.put(key, '1', CONFIG_.DEDUPE_TTL_SECONDS);
          return { duplicate: true, key: key, row: rowNumber };
        }
        sheet.getRange(rowNumber, 2, 1, 2).setValues([[new Date(), 'processing']]);
      } else {
        sheet.appendRow([String(updateId), new Date(), 'processing']);
        rowNumber = sheet.getLastRow();
      }
    }
    cache.put(key, '1', CONFIG_.DEDUPE_TTL_SECONDS);
    return { duplicate: false, key: key, row: rowNumber };
  } finally {
    lock.releaseLock();
  }
}

function finishUpdate_(claim, status) {
  const cache = CacheService.getScriptCache();
  if (claim.row) {
    try {
      const spreadsheet = tryGetSpreadsheet_();
      const sheet = spreadsheet && spreadsheet.getSheetByName('ProcessedUpdates');
      if (sheet && claim.row <= sheet.getLastRow()) {
        sheet.getRange(claim.row, 3).setValue(status);
      }
    } catch (error) {
      logError_('finishUpdate_', error, '');
    }
  }
  // Mark the row first so a retry can safely claim it after the cache entry is removed.
  if (status === 'failed') cache.remove(claim.key);
}

function telegramRequest_(method, payload, tokenOverride) {
  const token = tokenOverride || getBotToken_();
  const url = CONFIG_.TELEGRAM_API + '/bot' + token + '/' + method;
  let lastNetworkError = null;

  for (let attempt = 0; attempt < CONFIG_.MAX_TELEGRAM_ATTEMPTS; attempt += 1) {
    let response;
    try {
      response = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload || {}),
        muteHttpExceptions: true
      });
    } catch (error) {
      lastNetworkError = error;
      if (attempt + 1 < CONFIG_.MAX_TELEGRAM_ATTEMPTS) {
        Utilities.sleep(400 * Math.pow(2, attempt));
        continue;
      }
      throw new Error('اتصال به Telegram API ناموفق بود: ' + redactText_(error.message, [token]));
    }

    const statusCode = response.getResponseCode();
    const responseText = response.getContentText() || '';
    let data = null;
    try { data = JSON.parse(responseText); } catch (ignored) { data = null; }
    const apiErrorCode = data && Number(data.error_code || 0);
    const retryable = statusCode === 429 || statusCode >= 500 || apiErrorCode === 429 || apiErrorCode >= 500;

    if (retryable && attempt + 1 < CONFIG_.MAX_TELEGRAM_ATTEMPTS) {
      const retryAfter = data && data.parameters ? Number(data.parameters.retry_after || 0) : 0;
      const delayMs = retryAfter > 0
        ? Math.min(retryAfter * 1000, 10000)
        : 400 * Math.pow(2, attempt);
      Utilities.sleep(delayMs);
      continue;
    }

    if (statusCode < 200 || statusCode >= 300 || !data || data.ok !== true) {
      const description = data && data.description ? data.description : responseText.slice(0, 250);
      throw new Error('Telegram API ' + method + ' ناموفق بود (' + statusCode + '): ' + redactText_(description, [token]));
    }
    return data.result;
  }

  throw new Error('Telegram API در دسترس نیست: ' + redactText_(lastNetworkError ? lastNetworkError.message : 'retry limit reached', [token]));
}

function logError_(source, error, updateId) {
  try {
    const spreadsheet = tryGetSpreadsheet_();
    const sheet = spreadsheet && spreadsheet.getSheetByName('ErrorLogs');
    if (!sheet) return;
    sheet.appendRow([
      new Date(),
      String(source || 'unknown').slice(0, 100),
      safeErrorMessage_(error).slice(0, 1500),
      updateId ? String(updateId).slice(0, 40) : ''
    ]);
  } catch (ignored) {
    // Logging must never make webhook handling fail or expose a secret in a fallback log.
  }
}

function safeErrorMessage_(error) {
  const message = error && error.message ? error.message : String(error || 'Unknown error');
  return redactText_(message);
}

function redactText_(value, extraSecrets) {
  let text = String(value || '');
  const secrets = [];
  try {
    const properties = PropertiesService.getScriptProperties().getProperties();
    if (properties[PROPERTY_KEYS_.BOT_TOKEN]) secrets.push(properties[PROPERTY_KEYS_.BOT_TOKEN]);
    if (properties[PROPERTY_KEYS_.WEBHOOK_SECRET]) secrets.push(properties[PROPERTY_KEYS_.WEBHOOK_SECRET]);
  } catch (ignored) {}
  (extraSecrets || []).forEach(function (secret) { if (secret) secrets.push(String(secret)); });
  secrets.sort(function (a, b) { return b.length - a.length; }).forEach(function (secret) {
    text = text.split(secret).join('[redacted]');
  });
  text = text
    .replace(/\b\d{5,}:[A-Za-z0-9_-]{20,}\b/g, '[redacted-token]')
    .replace(/([?&]ws=)[^&#\s]*/gi, '$1[redacted]')
    .replace(/(secret_token\s*[=:]\s*)[A-Za-z0-9_-]{10,}/gi, '$1[redacted]');
  return text.slice(0, 2000);
}

function maskWebhookUrl_(url) {
  if (!url) return 'ثبت نشده';
  const value = String(url);
  const queryIndex = value.indexOf('?');
  if (queryIndex < 0) return value;
  return value.slice(0, queryIndex) + '?ws=[مخفی]';
}

function addDiagnostic_(lines, passed, label, detail) {
  lines.push((passed ? '✅ ' : '❌ ') + label + (detail ? ' — ' + redactText_(detail) : ''));
}

function recentErrorRows_(limit, spreadsheetOverride) {
  const spreadsheet = spreadsheetOverride || tryGetSpreadsheet_();
  const sheet = spreadsheet && spreadsheet.getSheetByName('ErrorLogs');
  if (!sheet || sheet.getLastRow() < 2) return [];
  const lastRow = sheet.getLastRow();
  const count = Math.min(limit, lastRow - 1);
  return sheet.getRange(lastRow - count + 1, 1, count, 4).getValues().reverse();
}

function timeAgo_(dateValue) {
  const time = dateValue instanceof Date ? dateValue.getTime() : new Date(dateValue).getTime();
  if (!isFinite(time)) return 'زمان نامشخص';
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return 'کمتر از یک دقیقه پیش';
  if (minutes < 60) return minutes + ' دقیقه پیش';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + ' ساعت پیش';
  return Math.floor(hours / 24) + ' روز پیش';
}

function triggerCounts_() {
  const counts = {};
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    const name = trigger.getHandlerFunction();
    if (MANAGED_TRIGGER_NAMES_.indexOf(name) !== -1) counts[name] = (counts[name] || 0) + 1;
  });
  return counts;
}

function createManagedTriggers_() {
  MANAGED_TRIGGER_NAMES_.forEach(createOneManagedTrigger_);
}

function createOneManagedTrigger_(handlerName) {
  let builder = ScriptApp.newTrigger(handlerName).timeBased();
  if (handlerName === 'publishQueueJob' || handlerName === 'broadcastJob') {
    builder.everyMinutes(1).create();
  } else if (handlerName === 'notifWorkerJob') {
    builder.everyMinutes(5).create();
  } else if (handlerName === 'maintenanceJob') {
    builder.atHour(4).everyDays(1).create();
  } else if (handlerName === 'weeklyTriggerRepairJob') {
    builder.onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).everyWeeks(1).create();
  }
}

function pruneRowsBefore_(sheetName, dateColumn, cutoffTime) {
  const spreadsheet = tryGetSpreadsheet_();
  const sheet = spreadsheet && spreadsheet.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return;
  const rowCount = sheet.getLastRow() - 1;
  const dates = sheet.getRange(2, dateColumn, rowCount, 1).getValues();
  const rowsToDelete = [];
  dates.forEach(function (row, index) {
    const value = row[0];
    const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
    if (isFinite(time) && time < cutoffTime) rowsToDelete.push(index + 2);
  });
  for (let index = rowsToDelete.length - 1; index >= 0; index -= 1) {
    sheet.deleteRow(rowsToDelete[index]);
  }
}
