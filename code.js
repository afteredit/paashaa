'use strict';

const CONFIG_ = Object.freeze({
  MENU_NAME: '🤖 ربات تلگرام',
  TELEGRAM_API: 'https://api.telegram.org',
  DEDUPE_TTL_SECONDS: 6 * 60 * 60,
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
  OWNER_ID_LOCKED: 'OWNER_ID_LOCKED',
  BACKUP_ADMIN_EMAIL: 'BACKUP_ADMIN_EMAIL',
  WEB_APP_URL: 'WEB_APP_URL',
  WEBHOOK_SECRET: 'WEBHOOK_SECRET'
});

const SCHEMAS_ = Object.freeze([
  { name: 'Settings', headers: ['key', 'value', 'updated_at'] },
  { name: 'ErrorLogs', headers: ['timestamp', 'source', 'message', 'update_id'] },
  { name: 'Users', headers: ['telegram_id', 'username', 'first_name', 'last_name', 'status', 'created_at', 'last_seen_at', 'notes'] },
  { name: 'Remixers', headers: ['telegram_id', 'display_name', 'title', 'plan', 'permissions_json', 'channel_ids_json', 'status', 'starts_at', 'expires_at', 'created_at', 'created_by'] },
  { name: 'Roles', headers: ['role_id', 'name', 'permissions_json', 'created_at', 'created_by'] },
  { name: 'Channels', headers: ['channel_id', 'owner_id', 'display_name', 'description', 'status', 'settings_json', 'created_at', 'updated_at'] },
  { name: 'Remixes', headers: ['remix_id', 'owner_id', 'channel_id', 'title', 'artist', 'remixer_name', 'description', 'hashtags', 'instagram_url', 'remixer_telegram', 'additional_links_json', 'cover_file_id', 'video_file_id', 'audio_file_id', 'audio_file_name', 'audio_duration', 'demo_file_id', 'demo_mode', 'ad_id', 'access_level', 'status', 'channel_message_id', 'created_at', 'published_at', 'downloads_total', 'video_url', 'published_media_type', 'demo_message_id', 'demo_media_type', 'audio_media_type', 'audio_post_mode', 'created_by', 'updated_at', 'updated_by', 'public_code'] },
  { name: 'DownloadRequests', headers: ['request_id', 'remix_id', 'user_id', 'channel_id', 'requested_at', 'status', 'source', 'reason'] },

  { name: 'Artists', headers: ['artist_id', 'owner_id', 'name', 'normalized_name', 'created_by', 'created_at', 'updated_at'] },
  { name: 'VIPPlans', headers: ['plan_id', 'name', 'price', 'currency', 'duration_days', 'features_json', 'active', 'created_at', 'owner_id'] },
  { name: 'VIPSubscriptions', headers: ['subscription_id', 'user_id', 'plan_id', 'starts_at', 'expires_at', 'status', 'created_by', 'payment_id', 'created_at', 'owner_id'] },
  { name: 'Payments', headers: ['payment_id', 'user_id', 'plan_id', 'amount', 'currency', 'provider', 'provider_reference', 'receipt_file_id', 'status', 'reviewed_by', 'created_at', 'updated_at', 'owner_id'] },
  { name: 'Ads', headers: ['ad_id', 'owner_id', 'title', 'text', 'media_type', 'media_file_id', 'target_url', 'button_text', 'starts_at', 'ends_at', 'target_group', 'placement', 'status', 'views', 'clicks', 'created_at'] },
  { name: 'Downloads', headers: ['download_id', 'user_id', 'remix_id', 'channel_id', 'requested_at', 'status', 'source'] },
  { name: 'Favorites', headers: ['favorite_id', 'user_id', 'remix_id', 'created_at'] },
  { name: 'MembershipChannels', headers: ['membership_id', 'owner_id', 'scope_type', 'scope_id', 'channel_id', 'label', 'invite_url', 'status', 'created_at', 'updated_at'] },
  { name: 'Sessions', headers: ['telegram_id', 'state', 'step', 'data_json', 'updated_at', 'expires_at'] },
  { name: 'BroadcastQueue', headers: ['job_id', 'owner_id', 'kind', 'text', 'file_id', 'channel_id', 'message_id', 'remix_id', 'target_group', 'status', 'cursor', 'success_count', 'failure_count', 'created_at', 'updated_at', 'created_by', 'demo_message_id'] },
  { name: 'PublishQueue', headers: ['job_id', 'remix_id', 'scheduled_at', 'status', 'created_at', 'created_by'] },
  { name: 'ActivityLogs', headers: ['log_id', 'actor_id', 'scope', 'action', 'target_id', 'result', 'created_at', 'details_json'] },
  { name: 'SupportTickets', headers: ['ticket_id', 'user_id', 'category', 'status', 'assigned_to', 'subject', 'created_at', 'updated_at', 'owner_id'] },
  { name: 'TicketMessages', headers: ['message_id', 'ticket_id', 'sender_id', 'text', 'file_id', 'created_at'] }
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
    .addItem('🗂 ایجاد نسخهٔ پشتیبان', 'backupSpreadsheetNow')
    .addToUi();
}

/** Creates the common tabs, headers, defaults, and stores the bound Sheet ID. */
function setupProject() {
  runMenuAction_('ساخت دیتابیس', function () {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) {
      throw new Error('این اسکریپت را از داخل Google Sheet و از مسیر Extensions → Apps Script باز کنید.');
    }

    const properties = PropertiesService.getScriptProperties();
    properties.setProperty(PROPERTY_KEYS_.SPREADSHEET_ID, spreadsheet.getId());
    if (!properties.getProperty(PROPERTY_KEYS_.BACKUP_ADMIN_EMAIL)) {
      const setupAdminEmail = activeGoogleEmail_();
      if (setupAdminEmail) properties.setProperty(PROPERTY_KEYS_.BACKUP_ADMIN_EMAIL, setupAdminEmail);
    }
    ensureSchemas_(spreadsheet);
    ensureDefaultSetting_(spreadsheet, 'OWNER_ID', '');
    ensureDefaultSetting_(spreadsheet, 'PASHA_USER_ID', '');
    ensureDefaultSetting_(spreadsheet, 'NEXT_REMIX_PUBLIC_CODE', '1');
    ensureDefaultSetting_(spreadsheet, 'DEFAULT_LANGUAGE', 'fa');
    ensureDefaultSetting_(spreadsheet, 'VIP_PAYMENT_INFO', 'برای پرداخت دستی، لطفاً با پشتیبانی تماس بگیرید.');
    ensureDefaultSetting_(spreadsheet, 'PUBLIC_CHANNELS_TEXT', '');
    ensureDefaultRoles_(spreadsheet);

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
    const properties = PropertiesService.getScriptProperties();
    const configuredOwner = properties.getProperty(PROPERTY_KEYS_.OWNER_ID) || '';
    const locked = properties.getProperty(PROPERTY_KEYS_.OWNER_ID_LOCKED) === 'true';
    const legacySheetOwner = getSetting_('OWNER_ID');
    if (configuredOwner) {
      if (!locked) properties.setProperty(PROPERTY_KEYS_.OWNER_ID_LOCKED, 'true');
      uiAlert_('مالک از قبل ثبت شده است', 'شناسهٔ مالک اصلی تغییرناپذیر است و دوباره تنظیم نمی‌شود.');
      return;
    }
    if (locked || legacySheetOwner) {
      uiAlert_('ثبت مالک قفل است', 'شناسهٔ مالک در تنظیمات قبلی وجود دارد اما Script Property مالک در دسترس نیست. برای جلوگیری از تغییر ناخواسته، ثبت مجدد انجام نشد؛ تنظیمات پروژه را فقط از مسیر مدیریتی مورداعتماد بازیابی کنید.');
      return;
    }

    const configuredAdminEmail = String(properties.getProperty(PROPERTY_KEYS_.BACKUP_ADMIN_EMAIL) || '').trim().toLowerCase();
    const activeAdminEmail = activeGoogleEmail_();
    if (!configuredAdminEmail || !activeAdminEmail || activeAdminEmail !== configuredAdminEmail) {
      throw new Error('ثبت مالک فقط از حساب Google ثبت‌شده هنگام اجرای اولیهٔ ساخت دیتابیس مجاز است. اگر property خالی است، مدیر مورداعتماد می‌تواند BACKUP_ADMIN_EMAIL را تنظیم کند؛ اگر Session ایمیل حساب جاری را نمی‌خواند، این مسیر عمداً fail-closed می‌ماند.');
    }

    const ownerId = promptText_('ثبت شناسهٔ مالک', 'شناسهٔ عددی تلگرام مالک را وارد کنید. این مقدار فقط یک‌بار ثبت و قفل می‌شود.');
    if (ownerId === null) return;
    if (!/^\d{1,20}$/.test(ownerId) || /^0+$/.test(ownerId) || !Number.isSafeInteger(Number(ownerId))) {
      throw new Error('شناسهٔ مالک باید یک عدد مثبت باشد.');
    }

    const setupLock = LockService.getScriptLock();
    if (!setupLock.tryLock(1000)) throw new Error('ثبت شناسهٔ مالک هم‌اکنون در حال انجام است؛ کمی بعد دوباره تلاش کنید.');
    let ownerRegistered = false;
    try {
      const currentOwner = properties.getProperty(PROPERTY_KEYS_.OWNER_ID) || '';
      const currentLocked = properties.getProperty(PROPERTY_KEYS_.OWNER_ID_LOCKED) === 'true';
      if (currentOwner) {
        if (!currentLocked) properties.setProperty(PROPERTY_KEYS_.OWNER_ID_LOCKED, 'true');
        uiAlert_('مالک از قبل ثبت شده است', 'شناسهٔ مالک اصلی تغییرناپذیر است و دوباره تنظیم نمی‌شود.');
        return;
      }
      if (currentLocked) {
        uiAlert_('ثبت مالک قفل است', 'ثبت مالک قبلاً قفل شده و مقدار قابل‌تغییر نیست.');
        return;
      }
      properties.setProperty(PROPERTY_KEYS_.OWNER_ID, ownerId);
      properties.setProperty(PROPERTY_KEYS_.OWNER_ID_LOCKED, 'true');
      ownerRegistered = true;
    } finally {
      setupLock.releaseLock();
    }
    if (!ownerRegistered) return;
    const spreadsheet = getSpreadsheet_();
    ensureSchemas_(spreadsheet);
    upsertSetting_(spreadsheet, 'OWNER_ID', ownerId);
    uiAlert_('مالک ثبت شد', '✅ شناسهٔ مالک ذخیره شد و تغییرناپذیر است. برای امنیت، شناسه در پیام تأیید نمایش داده نمی‌شود.');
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
    uiAlert_('تریگرها نصب شدند', '✅ چهار تریگر کاری و یک تریگر هفتگیِ ترمیم نصب شدند. انتشار زمان‌بندی‌شده، ارسال همگانی، و اعلان پایان اشتراک در صف‌های محدود اجرا می‌شوند.');
  });
}

/** Manual entry point for the generic maintenance task. */
function runMaintenanceNow() {
  runMenuAction_('نظافت عمومی', function () {
    maintenanceJob();
    uiAlert_('نظافت عمومی', '✅ نگهداری عمومی انجام شد.');
  });
}

/** Creates a private, manual copy of the bound spreadsheet as a backup. */
function backupSpreadsheetNow() {
  runMenuAction_('ایجاد نسخه پشتیبان', function () {
    const properties = PropertiesService.getScriptProperties();
    const allowedEmail = String(properties.getProperty(PROPERTY_KEYS_.BACKUP_ADMIN_EMAIL) || '').trim().toLowerCase();
    const activeEmail = activeGoogleEmail_();
    if (!allowedEmail || !activeEmail || activeEmail !== allowedEmail) {
      throw new Error('این نسخهٔ پشتیبان فقط برای حساب Google ثبت‌شده هنگام راه‌اندازی مجاز است. اگر property خالی است، مدیر مورداعتماد می‌تواند BACKUP_ADMIN_EMAIL را تنظیم کند؛ اگر Session ایمیل حساب جاری را نمی‌خواند، عملیات عمداً fail-closed می‌ماند.');
    }
    const spreadsheet = getSpreadsheet_();
    const source = DriveApp.getFileById(spreadsheet.getId());
    const timezone = Session.getScriptTimeZone() || 'Etc/UTC';
    const stamp = Utilities.formatDate(new Date(), timezone, 'yyyyMMdd_HHmmss');
    const copy = source.makeCopy(source.getName() + ' backup ' + stamp);
    logActivity_(getOwnerId_() || 'sheet_admin', 'maintenance', 'backup', copy.getId(), 'ok', { source_id: spreadsheet.getId() });
    uiAlert_('پشتیبان آماده شد', '✅ یک نسخه از Sheet ساخته شد:\n' + copy.getName() + '\n' + copy.getUrl() + '\n\nدسترسی‌های Drive فایل را بررسی کنید؛ این نسخه شامل داده‌های کاربران است.');
  });
}

/** Web app health response. This intentionally reveals no configuration values. */
function doGet() {
  return HtmlService.createHtmlOutput('Telegram bot endpoint is ready.');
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

/** Main router for private chats, channel updates, and supported inline callbacks. */
function handleUpdate_(update) {
  handlePlatformUpdate_(update);
}

/** Scheduled workers process bounded batches so a large queue does not time out. */
function publishQueueJob() {
  runPublishQueue_();
}

function broadcastJob() {
  runBroadcastQueue_();
}

function notifWorkerJob() {
  runNotificationWorker_();
}

/** Generic maintenance: prune old error logs. */
function maintenanceJob() {
  try {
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
      const existingCount = Math.max(0, sheet.getLastColumn());
      const existingHeaders = existingCount
        ? sheet.getRange(1, 1, 1, existingCount).getDisplayValues()[0].map(function (value) { return String(value).trim(); })
        : [];
      const isSafeAppend = existingCount <= schema.headers.length && existingHeaders.every(function (header, index) {
        return header === schema.headers[index];
      });
      if (!isSafeAppend) {
        throw new Error('سرستون‌های تب ' + schema.name + ' با ساختار مورد انتظار متفاوت است؛ داده‌ها عمداً بازنویسی نشدند.');
      }
      if (existingCount < schema.headers.length) {
        sheet.getRange(1, existingCount + 1, 1, schema.headers.length - existingCount)
          .setValues([schema.headers.slice(existingCount)]);
      }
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
        sheet.getRange(index + 2, 2, 1, 2).setValues([[safeSheetValue_(value), new Date()]]);
        return;
      }
    }
  }
  sheet.appendRow([key, safeSheetValue_(value), new Date()]);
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
  // Authorization trusts only Script Properties; the editable Settings sheet is informational.
  return PropertiesService.getScriptProperties().getProperty(PROPERTY_KEYS_.OWNER_ID) || '';
}

function activeGoogleEmail_() {
  try {
    const active = Session.getActiveUser().getEmail();
    const effective = Session.getEffectiveUser().getEmail();
    return String(active || effective || '').trim().toLowerCase();
  } catch (ignored) {
    return '';
  }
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
  // ContentService responses are served through a googleusercontent.com redirect (302),
  // which Telegram rejects for webhooks. HtmlService returns the webhook body directly.
  return HtmlService.createHtmlOutput(String(text));
}

/** Fast six-hour dedupe. No spreadsheet reads or writes happen on the happy path. */
function claimUpdate_(updateId) {
  const key = 'telegram_update_' + updateId;
  let cache = null;
  try {
    cache = CacheService.getScriptCache();
    if (cache.get(key)) return { duplicate: true, key: key, claimed: false, cache: cache };
  } catch (ignored) {
    // If the cache service is unavailable, still handle the message rather than dropping it.
    return { duplicate: false, key: key, claimed: false, cache: null };
  }

  let lock;
  let locked = false;
  try {
    lock = LockService.getScriptLock();
    locked = lock.tryLock(250);
  } catch (ignored) {
    return { duplicate: false, key: key, claimed: false, cache: null };
  }
  if (!locked) {
    // Prefer a quick response over waiting behind another webhook execution.
    let duplicate = false;
    try { duplicate = Boolean(cache.get(key)); } catch (ignored) {}
    return { duplicate: duplicate, key: key, claimed: false, cache: cache };
  }
  try {
    if (cache.get(key)) return { duplicate: true, key: key, claimed: false, cache: cache };
    // A short in-flight marker prevents concurrent duplicate deliveries. A successful
    // handler upgrades it to the full dedupe TTL; a failed one removes it.
    cache.put(key, 'processing', 120);
    return { duplicate: false, key: key, claimed: true, cache: cache };
  } catch (ignored) {
    return { duplicate: false, key: key, claimed: false, cache: null };
  } finally {
    lock.releaseLock();
  }
}

function finishUpdate_(claim, status) {
  if (!claim.claimed || !claim.cache) return;
  try {
    if (status === 'processed') {
      claim.cache.put(claim.key, 'processed', CONFIG_.DEDUPE_TTL_SECONDS);
    } else {
      claim.cache.remove(claim.key);
    }
  } catch (ignored) {
    // Cache failures should not prevent sending a webhook response.
  }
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


function ownerDashboard_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const users = listRecords_('Users');
  const remixers = listRecords_('Remixers');
  const channels = listRecords_('Channels');
  const remixes = listRecords_('Remixes');
  const downloads = listRecords_('Downloads');
  const payments = listRecords_('Payments');
  const queue = listRecords_('BroadcastQueue');
  const activeUsers = users.filter(function (row) { return row.status === 'active'; }).length;
  const activeRemixers = remixers.filter(function (row) { return remixerIsActive_(row); }).length;
  const activeChannels = channels.filter(function (row) { return row.status === 'active'; }).length;
  const published = remixes.filter(function (row) { return row.status === 'published'; }).length;
  const pendingPayments = payments.filter(function (row) { return row.status === 'pending'; }).length;
  const queuedCampaigns = queue.filter(function (row) { return row.status === 'queued' || row.status === 'processing'; }).length;
  const totalDownloads = downloads.filter(function (row) { return row.status === 'sent'; }).length;
  const text = [
    '📊 داشبورد مرکزی',
    'کاربران فعال: ' + activeUsers + ' / ' + users.length,
    'ریمیکسرهای فعال: ' + activeRemixers + ' / ' + remixers.length,
    'کانال‌های فعال: ' + activeChannels,
    'ریمیکس منتشرشده: ' + published,
    'دانلودهای ثبت‌شده: ' + totalDownloads,
    'پرداخت‌های در انتظار: ' + pendingPayments,
    'کمپین‌های در صف: ' + queuedCampaigns
  ].join('\n');
  sendPlatformText_(chatId, text, ownerKeyboard_());
}

function ownerRemixerMenu_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, '🧑‍🎤 مدیریت حساب اختصاصی Pasha', replyKeyboard_([
    ['🧑‍🎤 تنظیم Pasha', '📋 وضعیت Pasha'],
    ['⛔ غیرفعال‌سازی Pasha'],
    ['🏠 منوی اصلی']
  ]));
}

function startAddRemixer_(chatId, userId) {
  return startConfigurePasha_(chatId, userId);
}

function startConfigurePasha_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  saveSession_(userId, 'owner_configure_pasha', 'telegram_id', {});
  sendPlatformText_(chatId, 'آیدی عددی تلگرام Pasha را وارد کنید. Pasha باید پیش‌تر /start را در این ربات زده باشد؛ دسترسی این حساب به همین یک کانال‌/آرشیو مشترک محدود می‌شود.');
}

function showPashaStatus_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const pashaId = getPashaUserId_();
  const remixer = pashaId ? getRemixer_(pashaId) : null;
  const channels = pashaId ? listAccessibleChannels_(pashaId) : [];
  const text = pashaId && remixer
    ? 'حساب Pasha\nشناسه: ' + pashaId + '\nوضعیت: ' + (remixerIsActive_(remixer) ? 'فعال' : 'غیرفعال') + '\nکانال‌های مشترک: ' + channels.length + '\nدسترسی‌ها: مدیریت ریمیکس، آمار، عضویت اجباری'
    : 'حساب اختصاصی Pasha هنوز تنظیم نشده است.';
  return sendPlatformText_(chatId, text, ownerKeyboard_());
}

function listRemixers_(chatId, userId) {
  return showPashaStatus_(chatId, userId);
}

function startCreateRole_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  return sendPlatformText_(chatId, 'نقش‌های چندریماکسر در این ربات غیرفعال‌اند؛ فقط حساب اختصاصی Pasha قابل تنظیم است.', ownerKeyboard_());
}

function startPermissionEdit_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  return showPashaStatus_(chatId, userId);
}

function permissionKeyboard_(selected, includeSave) {
  const active = selected || [];
  const codes = Object.keys(PERMISSION_LABELS_);
  const rows = [];
  for (let index = 0; index < codes.length; index += 2) {
    rows.push(codes.slice(index, index + 2).map(function (code) {
      const mark = active.indexOf(code) !== -1 ? '✅ ' : '▫️ ';
      return mark + code + ' — ' + PERMISSION_LABELS_[code];
    }));
  }
  if (includeSave) rows.push(['💾 ذخیره دسترسی‌ها']);
  rows.push(['🏠 منوی اصلی', '❌ لغو عملیات']);
  return replyKeyboard_(rows);
}

function startDisableRemixer_(chatId, userId) {
  return startDisablePasha_(chatId, userId);
}

function startDisablePasha_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const pashaId = getPashaUserId_();
  const remixer = pashaId && getRemixer_(pashaId);
  if (!pashaId || !remixer || String(remixer.status) !== 'active') return sendPlatformText_(chatId, 'حساب فعال Pasha برای غیرفعال‌سازی وجود ندارد.', ownerKeyboard_());
  saveSession_(userId, 'owner_disable_pasha', 'confirm', { telegram_id: pashaId, display_name: remixer.display_name || 'Pasha' });
  return sendPlatformText_(chatId, 'دسترسی پنل Pasha (' + pashaId + ') غیرفعال شود؟ ریمیکس‌ها، کانال مشترک و سوابق حفظ می‌شوند.', replyKeyboard_([
    ['✅ تأیید غیرفعال‌سازی Pasha'], ['❌ لغو عملیات']
  ]));
}

function channelManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P2')) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, '📢 مدیریت کانال‌ها', replyKeyboard_([
    ['➕ افزودن کانال', '📋 کانال‌های متصل'],
    ['🗑 حذف کانال', '🏠 منوی اصلی']
  ]));
}

function listMyChannels_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P2')) return showAccessDenied_(chatId);
  const channels = listRecords_('Channels').filter(function (channel) {
    return canAccessChannel_(userId, channel);
  }).slice(-50).reverse();
  const text = channels.length ? channels.map(function (channel) {
    return '• ' + (channel.display_name || channel.channel_id) + ' — ' + channel.channel_id + ' — ' + channel.status;
  }).join('\n') : 'کانال متصلی پیدا نشد.';
  sendPlatformText_(chatId, text, isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function startRemoveChannel_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P2')) return showAccessDenied_(chatId);
  const channels = listRecords_('Channels').filter(function (channel) { return canManageChannel_(userId, channel) && channel.status === 'active'; });
  if (!channels.length) return sendPlatformText_(chatId, 'کانال فعالی برای قطع اتصال ندارید.');
  const choices = channels.map(function (channel) {
    return { id: String(channel.channel_id), label: '📢 ' + String(channel.channel_id) + ' — ' + String(channel.display_name || channel.channel_id) };
  });
  saveSession_(userId, 'remove_channel', 'channel', { choices: choices });
  sendPlatformText_(chatId, 'کانالی را برای غیرفعال‌سازی انتخاب کنید. پیام‌ها و سوابق قبلی پاک نمی‌شوند.', replyKeyboard_(choices.map(function (item) { return [item.label]; }).concat([['🏠 منوی اصلی', '❌ لغو عملیات']])));
}

function handleRemoveChannelInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P2')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'channel') {
    const choice = (data.choices || []).filter(function (item) { return item.label === text; })[0];
    if (!choice) return sendPlatformText_(message.chat.id, 'یکی از کانال‌های نمایش‌داده‌شده را انتخاب کنید.');
    const channel = getRecord_('Channels', choice.id);
    if (!channel || !canManageChannel_(actorId, channel)) return sendPlatformText_(message.chat.id, 'کانال پیدا نشد یا دسترسی تغییر کرده است.');
    data.channel_id = choice.id;
    data.channel_name = channel.display_name || choice.id;
    saveSession_(actorId, 'remove_channel', 'confirm', data);
    return sendPlatformText_(message.chat.id, 'اتصال کانال «' + data.channel_name + '» غیرفعال شود؟ سوابق حذف نمی‌شوند.', replyKeyboard_([
      ['✅ تأیید قطع اتصال'], ['❌ لغو عملیات']
    ]));
  }
  if (session.step === 'confirm') {
    if (text !== '✅ تأیید قطع اتصال') return sendPlatformText_(message.chat.id, 'برای ادامه «✅ تأیید قطع اتصال» را بزنید یا /cancel کنید.');
    const result = removeChannel_(message.chat.id, actorId, data.channel_id);
    clearSession_(actorId);
    return result;
  }
}

function remixManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, '🎵 مدیریت ریمیکس‌ها', replyKeyboard_([
    ['➕ آپلود ریمیکس جدید', '📋 ریمیکس‌های من'],
    ['📥 واردکردن با فوروارد'],
    ['🗑 حذف ریمیکس'],
    ['📅 زمان‌بندی انتشار'],
    ['🏠 منوی اصلی']
  ]));
}

function userManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P3')) return showAccessDenied_(chatId);
  if (!isOwner_(userId)) {
    return sendPlatformText_(chatId, '👥 فقط کاربران مرتبط با دانلودهای ریمیکس‌های خودتان نمایش داده می‌شوند.', replyKeyboard_([
      ['📋 کاربران دانلودکنندهٔ من'], ['🏠 منوی اصلی']
    ]));
  }
  sendPlatformText_(chatId, '👥 مدیریت کاربران', replyKeyboard_([
    ['⛔ مسدودسازی کاربر', '✅ رفع مسدودیت کاربر'],
    ['📋 آخرین کاربران', '🏠 منوی اصلی']
  ]));
}

function startSetUserStatus_(chatId, actorId, status) {
  if (!isOwner_(actorId)) return showAccessDenied_(chatId);
  if (status !== 'blocked' && status !== 'active') return sendPlatformText_(chatId, 'وضعیت درخواستی معتبر نیست.');
  saveSession_(actorId, 'set_user_status', 'telegram_id', { status: status });
  sendPlatformText_(chatId, 'آیدی عددی کاربر را وارد کنید. تغییر وضعیت فقط پس از تأیید انجام می‌شود.');
}

function listRecentUsers_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const users = listRecords_('Users').slice(-100).sort(function (a, b) {
    const aDate = asDate_(a.last_seen_at);
    const bDate = asDate_(b.last_seen_at);
    return (bDate ? bDate.getTime() : 0) - (aDate ? aDate.getTime() : 0);
  }).slice(0, 25);
  const text = users.length ? users.map(function (user) {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || 'بدون نام';
    return '• ' + name + ' — ' + user.telegram_id + ' — ' + user.status + ' — ' + timeAgo_(user.last_seen_at);
  }).join('\n') : 'کاربری ثبت نشده است.';
  sendPlatformText_(chatId, text, ownerKeyboard_());
}

function showRemixerUsers_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P3')) return showAccessDenied_(chatId);
  if (isOwner_(userId)) return listRecentUsers_(chatId, userId);
  const ownedRemixIds = {};
  listRecords_('Remixes').forEach(function (remix) {
    if (String(remix.owner_id) === String(userId)) ownedRemixIds[String(remix.remix_id)] = true;
  });
  const userIds = {};
  listRecords_('Downloads').forEach(function (download) {
    if (String(download.status) === 'sent' && ownedRemixIds[String(download.remix_id)]) userIds[String(download.user_id)] = true;
  });
  const rows = Object.keys(userIds).slice(0, 100).map(function (id) { return getRecord_('Users', id); }).filter(Boolean);
  const text = rows.length ? rows.map(function (user) {
    return '• ' + [user.first_name, user.last_name].filter(Boolean).join(' ') + ' — ' + user.telegram_id + ' — ' + user.status;
  }).join('\n') : 'هنوز کاربری از ریمیکس‌های شما دانلودی ثبت نکرده است.';
  sendPlatformText_(chatId, text, remixerKeyboard_(userId));
}

function showPlatformStats_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P6')) return showAccessDenied_(chatId);
  const isOwner = isOwner_(userId);
  const remixes = manageableRemixes_(userId);
  const remixIds = {};
  remixes.forEach(function (remix) { remixIds[String(remix.remix_id)] = true; });
  const downloads = listRecords_('Downloads').filter(function (download) {
    return remixIds[String(download.remix_id)] && download.status === 'sent';
  });
  let requests = [];
  try {
    requests = listRecords_('DownloadRequests').filter(function (request) { return remixIds[String(request.remix_id)]; });
  } catch (error) {
    logError_('showPlatformStats_download_requests', error, '');
  }
  const channels = listAccessibleChannels_(userId);
  const published = remixes.filter(function (remix) { return remix.status === 'published'; }).length;
  const text = [
    isOwner ? '📈 آمار آرشیو مشترک Remix Pasha' : '📈 آمار کانال‌ها و ریمیکس‌های مشترک',
    'کانال‌های فعال: ' + channels.length,
    'ریمیکس‌ها: ' + remixes.length + ' (منتشرشده: ' + published + ')',
    'درخواست‌های دانلود: ' + requests.length,
    'دانلودهای موفق: ' + downloads.length
  ].join('\n');
  sendPlatformText_(chatId, text, isOwner ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function showActivityLog_(chatId, userId) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const logs = listRecords_('ActivityLogs', 30).reverse();
  const text = logs.length ? logs.map(function (entry) {
    return '• ' + timeAgo_(entry.created_at) + ' — ' + entry.actor_id + ' — ' + entry.scope + '/' + entry.action + ' — ' + entry.target_id + ' — ' + entry.result;
  }).join('\n') : 'هنوز رویدادی ثبت نشده است.';
  sendPlatformText_(chatId, text, ownerKeyboard_());
}

function settingsMenu_(chatId, userId) {
  if (isOwner_(userId)) {
    return sendPlatformText_(chatId, '⚙️ تنظیمات سراسری و کانال', replyKeyboard_([
      ['✏️ پیام پرداخت VIP', '✏️ متن خوشامدگویی'],
      ['📢 کانال‌های عمومی', '✏️ ویرایش تنظیمات کانال'],
      ['📝 قالب انتشار', '🏠 منوی اصلی']
    ]));
  }
  if (!hasPermission_(userId, 'P10') && !hasPermission_(userId, 'P11')) return showAccessDenied_(chatId);
  const rows = [];
  if (hasPermission_(userId, 'P11')) rows.push(['✏️ ویرایش تنظیمات کانال']);
  if (hasPermission_(userId, 'P10')) rows.push(['📝 قالب انتشار']);
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(chatId, 'تنظیمات فقط برای کانال‌های متصل به حساب شما اعمال می‌شود.', replyKeyboard_(rows));
}

function startChannelSetting_(chatId, userId, kind) {
  const permission = kind === 'template' ? 'P10' : 'P11';
  if (!isOwner_(userId) && !hasPermission_(userId, permission)) return showAccessDenied_(chatId);
  const channels = listRecords_('Channels').filter(function (channel) {
    return channel.status === 'active' && ownsChannel_(userId, channel);
  });
  if (!channels.length) return sendPlatformText_(chatId, 'کانال فعالی برای تنظیم ندارید.');
  const choices = channels.map(function (channel) {
    return { id: String(channel.channel_id), label: '📢 ' + String(channel.channel_id) + ' — ' + String(channel.display_name || channel.channel_id) };
  });
  saveSession_(userId, 'channel_setting', 'channel', { kind: kind, choices: choices });
  sendPlatformText_(chatId, 'کانالی را انتخاب کنید.', replyKeyboard_(choices.map(function (item) { return [item.label]; }).concat([['🏠 منوی اصلی', '❌ لغو عملیات']])));
}

function handleChannelSettingInput_(message, session) {
  const userId = String(message.from.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  const permission = data.kind === 'template' ? 'P10' : 'P11';
  if (!isOwner_(userId) && !hasPermission_(userId, permission)) return showAccessDenied_(message.chat.id);
  if (session.step === 'channel') {
    const choice = (data.choices || []).filter(function (item) { return item.label === text; })[0];
    if (!choice) return sendPlatformText_(message.chat.id, 'یک کانال از فهرست را انتخاب کنید.');
    const channel = getRecord_('Channels', choice.id);
    if (!channel || !ownsChannel_(userId, channel) || channel.status !== 'active') return sendPlatformText_(message.chat.id, 'کانال فعال نیست یا مالکیت/دسترسی شما تغییر کرده است.');
    data.channel_id = String(channel.channel_id);
    const rows = data.kind === 'template' ? [
      ['📝 قالب کپشن', '🏷 هشتگ پیش‌فرض'], ['🏠 منوی اصلی', '❌ لغو عملیات']
    ] : [
      ['✍️ امضای کانال', '🏷 هشتگ پیش‌فرض'], ['🏠 منوی اصلی', '❌ لغو عملیات']
    ];
    saveSession_(userId, 'channel_setting', 'field', data);
    return sendPlatformText_(message.chat.id, 'کدام تنظیم را می‌خواهید تغییر دهید؟', replyKeyboard_(rows));
  }
  if (session.step === 'field') {
    const fields = {
      '📝 قالب کپشن': 'caption_template',
      '🏷 هشتگ پیش‌فرض': 'hashtags',
      '✍️ امضای کانال': 'signature'
    };
    if (!fields[text]) return sendPlatformText_(message.chat.id, 'یک فیلد از گزینه‌ها انتخاب کنید.');
    data.field = fields[text];
    saveSession_(userId, 'channel_setting', 'value', data);
    const current = getRecord_('Channels', data.channel_id);
    const settings = parseJson_(current && current.settings_json, {});
    const currentValue = settings[data.field] || '';
    return sendPlatformText_(message.chat.id, 'مقدار جدید را وارد کنید.' + (currentValue ? '\nمقدار فعلی: ' + currentValue : '') + '\nبرای خالی‌کردن مقدار فعلی /clear را بفرستید.');
  }
  if (session.step === 'value') {
    if (['signature', 'hashtags', 'caption_template'].indexOf(data.field) === -1) return showAccessDenied_(message.chat.id);
    const channel = getRecord_('Channels', data.channel_id);
    if (!channel || !ownsChannel_(userId, channel)) return sendPlatformText_(message.chat.id, 'کانال پیدا نشد یا مالکیت/دسترسی ندارید.');
    const settings = parseJson_(channel.settings_json, {});
    settings[data.field] = text === '/clear' ? '' : text;
    channel.settings_json = JSON.stringify(settings);
    channel.updated_at = new Date();
    saveRecord_('Channels', channel);
    logActivity_(userId, 'channel_settings', 'update', data.channel_id, 'ok', { field: data.field });
    clearSession_(userId);
    return sendPlatformText_(message.chat.id, '✅ تنظیم کانال ذخیره شد.', isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
  }
}

function startSettingsEdit_(chatId, userId, key, prompt) {
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const allowed = ['VIP_PAYMENT_INFO', 'BOT_WELCOME', 'PUBLIC_CHANNELS_TEXT'];
  if (allowed.indexOf(key) === -1) return sendPlatformText_(chatId, 'این تنظیم قابل ویرایش نیست.');
  saveSession_(userId, 'owner_setting', 'value', { setting_key: key });
  sendPlatformText_(chatId, prompt || 'مقدار جدید را وارد کنید.');
}

function supportMenu_(chatId, userId) {
  if (isOwner_(userId)) {
    return sendPlatformText_(chatId, '💬 مدیریت پشتیبانی', replyKeyboard_([
      ['📋 تیکت‌های باز', '✉️ پاسخ به تیکت'],
      ['🏠 منوی اصلی']
    ]));
  }
  if (hasPermission_(userId, 'P3')) {
    return sendPlatformText_(chatId, '💬 پشتیبانی و درخواست‌های مرتبط با دانلودهای شما', replyKeyboard_([
      ['🆕 ثبت درخواست پشتیبانی', '📋 درخواست‌های من'],
      ['📋 تیکت‌های باز', '✉️ پاسخ به تیکت'],
      ['🏠 منوی اصلی']
    ]));
  }
  sendPlatformText_(chatId, '💬 پشتیبانی', replyKeyboard_([
    ['🆕 ثبت درخواست پشتیبانی', '📋 درخواست‌های من'],
    ['🏠 منوی اصلی']
  ]));
}

function startSupportTicket_(chatId, userId) {
  const scopes = supportScopesForUser_(userId);
  const tenantScopes = scopes.filter(function (scope) { return scope.id && scope.id !== String(getOwnerId_() || ''); });
  if (!tenantScopes.length) {
    saveSession_(userId, 'support_ticket', 'category', { owner_id: String(getOwnerId_() || '') });
    return sendPlatformText_(chatId, 'دستهٔ درخواست پشتیبانی را وارد کنید (مثلاً پرداخت، دانلود یا گزارش مشکل).');
  }
  saveSession_(userId, 'support_ticket', 'scope', { scope_choices: scopes });
  sendPlatformText_(chatId, 'این درخواست مربوط به کدام حوزه است؟ درخواست‌های مرتبط با ریمیکسر فقط برای همان tenant قابل مشاهده‌اند.', replyKeyboard_(
    scopes.map(function (scope) { return [scope.label]; }).concat([['🏠 منوی اصلی', '❌ لغو عملیات']])
  ));
}

function listMySupportTickets_(chatId, userId) {
  const tickets = listRecords_('SupportTickets').filter(function (ticket) { return String(ticket.user_id) === String(userId); }).slice(-20).reverse();
  const text = tickets.length ? tickets.map(function (ticket) {
    return '• ' + ticket.ticket_id + ' — ' + ticket.subject + ' — ' + ticket.status + ' — ' + timeAgo_(ticket.updated_at || ticket.created_at);
  }).join('\n') : 'درخواستی ثبت نکرده‌اید.';
  sendPlatformText_(chatId, text, userKeyboard_(userId));
}


const TEHRAN_TIME_ZONE_ = 'Asia/Tehran';
const SCHEDULE_REMIX_PAGE_SIZE_ = 10;
const SCHEDULE_MINUTE_CHOICES_ = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const JALALI_MONTH_NAMES_ = Object.freeze([
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
]);
const GREGORIAN_MONTH_NAMES_ = Object.freeze([
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]);
const JALALI_BREAKS_ = Object.freeze([-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178]);

function padCalendarNumber_(value) {
  return String(value).padStart(2, '0');
}

function datePartsInTimeZone_(date, timeZone) {
  const value = asDate_(date);
  if (!value) return null;
  try {
    const formatted = Utilities.formatDate(value, timeZone || TEHRAN_TIME_ZONE_, 'yyyy-MM-dd-HH-mm');
    const match = String(formatted).match(/^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$/);
    if (match) return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]), hour: Number(match[4]), minute: Number(match[5]) };
  } catch (ignored) {}
  const shifted = new Date(value.getTime() + 210 * 60000);
  return {
    year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(), minute: shifted.getUTCMinutes()
  };
}

function timeZoneOffsetMinutes_(date, timeZone) {
  try {
    const value = String(Utilities.formatDate(asDate_(date), timeZone || TEHRAN_TIME_ZONE_, 'Z'));
    const match = value.match(/^([+-])(\d{2})(\d{2})$/);
    if (match) {
      const minutes = Number(match[2]) * 60 + Number(match[3]);
      return match[1] === '-' ? -minutes : minutes;
    }
  } catch (ignored) {}
  // Tehran has observed UTC+03:30 since the end of daylight saving in 2022.
  return 210;
}

function dateFromTimeZoneParts_(parts, timeZone) {
  const year = Number(parts && parts.year);
  const month = Number(parts && parts.month);
  const day = Number(parts && parts.day);
  const hour = Number(parts && parts.hour);
  const minute = Number(parts && parts.minute);
  if (!isFinite(year) || year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error('تاریخ یا ساعت انتخاب‌شده معتبر نیست.');
  }
  const wallClockUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const normalized = new Date(wallClockUtc);
  if (normalized.getUTCFullYear() !== year || normalized.getUTCMonth() + 1 !== month || normalized.getUTCDate() !== day) {
    throw new Error('روز انتخاب‌شده در این ماه وجود ندارد.');
  }
  let candidate = new Date(wallClockUtc - timeZoneOffsetMinutes_(new Date(wallClockUtc), timeZone) * 60000);
  candidate = new Date(wallClockUtc - timeZoneOffsetMinutes_(candidate, timeZone) * 60000);
  const actual = datePartsInTimeZone_(candidate, timeZone);
  if (!actual || actual.year !== year || actual.month !== month || actual.day !== day || actual.hour !== hour || actual.minute !== minute) {
    throw new Error('این زمان در منطقهٔ زمانی انتخاب‌شده معتبر نیست.');
  }
  return candidate;
}

function calendarDiv_(value, divisor) {
  return Math.trunc(Number(value) / Number(divisor));
}

function calendarMod_(value, divisor) {
  return Number(value) - calendarDiv_(value, divisor) * Number(divisor);
}

function jalaliCalendarInfo_(jy, withoutLeap) {
  const year = Number(jy);
  const breaks = JALALI_BREAKS_;
  const gy = year + 621;
  let leapJ = -14;
  let jp = breaks[0];
  let jm = 0;
  let jump = 0;
  let leap = 0;
  let n = 0;
  if (year < breaks[0] || year >= breaks[breaks.length - 1]) throw new Error('سال شمسی خارج از محدودهٔ تقویم است.');
  for (let index = 1; index < breaks.length; index += 1) {
    jm = breaks[index];
    jump = jm - jp;
    if (year < jm) break;
    leapJ += calendarDiv_(jump, 33) * 8 + calendarDiv_(calendarMod_(jump, 33), 4);
    jp = jm;
  }
  n = year - jp;
  leapJ += calendarDiv_(n, 33) * 8 + calendarDiv_(calendarMod_(n, 33) + 3, 4);
  if (calendarMod_(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = calendarDiv_(gy, 4) - calendarDiv_((calendarDiv_(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (withoutLeap) return { gy: gy, march: march };
  if (jump - n < 6) n = n - jump + calendarDiv_(jump + 4, 33) * 33;
  leap = calendarMod_(calendarMod_(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap: leap, gy: gy, march: march };
}

function gregorianDayNumber_(gy, gm, gd) {
  let days = calendarDiv_((Number(gy) + calendarDiv_(Number(gm) - 8, 6) + 100100) * 1461, 4)
    + calendarDiv_(153 * calendarMod_(Number(gm) + 9, 12) + 2, 5)
    + Number(gd) - 34840408;
  days -= calendarDiv_(calendarDiv_(Number(gy) + 100100 + calendarDiv_(Number(gm) - 8, 6), 100) * 3, 4);
  return days + 752;
}

function dayNumberToGregorian_(jdn) {
  let j = 4 * Number(jdn) + 139361631;
  j = j + calendarDiv_(calendarDiv_(4 * Number(jdn) + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = calendarDiv_(calendarMod_(j, 1461), 4) * 5 + 308;
  const day = calendarDiv_(calendarMod_(i, 153), 5) + 1;
  const month = calendarMod_(calendarDiv_(i, 153), 12) + 1;
  const year = calendarDiv_(j, 1461) - 100100 + calendarDiv_(8 - month, 6);
  return { year: year, month: month, day: day };
}

function jalaliDayNumber_(jy, jm, jd) {
  const calendar = jalaliCalendarInfo_(jy, true);
  return gregorianDayNumber_(calendar.gy, 3, calendar.march)
    + (Number(jm) - 1) * 31 - calendarDiv_(Number(jm), 7) * (Number(jm) - 7) + Number(jd) - 1;
}

function dayNumberToJalali_(jdn) {
  const gy = dayNumberToGregorian_(jdn).year;
  let jy = gy - 621;
  const calendar = jalaliCalendarInfo_(jy, false);
  const firstDay = gregorianDayNumber_(gy, 3, calendar.march);
  let offset = Number(jdn) - firstDay;
  if (offset >= 0) {
    if (offset <= 185) return { year: jy, month: 1 + calendarDiv_(offset, 31), day: calendarMod_(offset, 31) + 1 };
    offset -= 186;
  } else {
    jy -= 1;
    offset += 179;
    if (calendar.leap === 1) offset += 1;
  }
  return { year: jy, month: 7 + calendarDiv_(offset, 30), day: calendarMod_(offset, 30) + 1 };
}

function gregorianToJalali_(gy, gm, gd) {
  return dayNumberToJalali_(gregorianDayNumber_(gy, gm, gd));
}

function jalaliToGregorian_(jy, jm, jd) {
  const month = Number(jm);
  const day = Number(jd);
  if (month < 1 || month > 12) throw new Error('ماه شمسی معتبر نیست.');
  const monthLength = month <= 6 ? 31 : month <= 11 ? 30 : (jalaliCalendarInfo_(jy, false).leap === 0 ? 30 : 29);
  if (day < 1 || day > monthLength) throw new Error('روز انتخاب‌شده در این ماه شمسی وجود ندارد.');
  return dayNumberToGregorian_(jalaliDayNumber_(jy, month, day));
}

function daysInCalendarMonth_(calendarType, year, month) {
  const monthNumber = Number(month);
  if (calendarType === 'jalali') {
    if (monthNumber >= 1 && monthNumber <= 6) return 31;
    if (monthNumber >= 7 && monthNumber <= 11) return 30;
    if (monthNumber === 12) return jalaliCalendarInfo_(year, false).leap === 0 ? 30 : 29;
    return 0;
  }
  if (monthNumber < 1 || monthNumber > 12) return 0;
  return new Date(Date.UTC(Number(year), monthNumber, 0)).getUTCDate();
}

function calendarDateToGregorian_(calendarType, year, month, day) {
  if (calendarType === 'jalali') return jalaliToGregorian_(year, month, day);
  return { year: Number(year), month: Number(month), day: Number(day) };
}

function calendarYears_(calendarType) {
  const current = datePartsInTimeZone_(new Date(), TEHRAN_TIME_ZONE_);
  const base = calendarType === 'jalali'
    ? gregorianToJalali_(current.year, current.month, current.day).year
    : current.year;
  return [base, base + 1, base + 2, base + 3, base + 4];
}

function scheduleCalendarLabel_(type) {
  return type === 'jalali' ? 'شمسی' : 'میلادی';
}

function scheduleMonthLabel_(calendarType, month) {
  const name = calendarType === 'jalali' ? JALALI_MONTH_NAMES_[month - 1] : GREGORIAN_MONTH_NAMES_[month - 1];
  return padCalendarNumber_(month) + ' · ' + name;
}

function isCalendarDayBeforeToday_(calendarType, year, month, day) {
  const current = datePartsInTimeZone_(new Date(), TEHRAN_TIME_ZONE_);
  const currentCalendar = calendarType === 'jalali'
    ? gregorianToJalali_(current.year, current.month, current.day)
    : current;
  if (year !== currentCalendar.year) return year < currentCalendar.year;
  if (month !== currentCalendar.month) return month < currentCalendar.month;
  return day < currentCalendar.day;
}

function scheduleKeyboard_(session) {
  const data = session && session.data || {};
  const step = String(session && session.step || '');
  let rows = [];
  const withNavigation = function (values) {
    values.push(['🏠 منوی اصلی', '❌ لغو عملیات']);
    return replyKeyboard_(values);
  };
  if (step === 'remix') {
    rows = (data.remix_labels || []).map(function (label) { return [String(label)]; });
    const navigation = [];
    if (Number(data.page || 0) > 0) navigation.push('⬅️ صفحهٔ قبل');
    if (Number(data.page || 0) + 1 < Number(data.page_count || 0)) navigation.push('➡️ صفحهٔ بعد');
    if (navigation.length) rows.push(navigation);
    return withNavigation(rows);
  }
  if (step === 'calendar') return withNavigation([['🗓 میلادی', '🌙 شمسی']]);
  if (step === 'year') {
    rows = calendarYears_(data.calendar_type).map(function (year) { return ['سال ' + year]; });
    return withNavigation(rows);
  }
  if (step === 'month') {
    const selectableMonths = [];
    for (let month = 1; month <= 12; month += 1) {
      const lastDay = daysInCalendarMonth_(data.calendar_type, Number(data.year), month);
      if (lastDay && !isCalendarDayBeforeToday_(data.calendar_type, Number(data.year), month, lastDay)) selectableMonths.push(month);
    }
    for (let index = 0; index < selectableMonths.length; index += 3) {
      rows.push(selectableMonths.slice(index, index + 3).map(function (value) {
        return padCalendarNumber_(value) + ' · ' + (data.calendar_type === 'jalali' ? JALALI_MONTH_NAMES_[value - 1] : GREGORIAN_MONTH_NAMES_[value - 1]);
      }));
    }
    return withNavigation(rows);
  }
  if (step === 'day') {
    const days = daysInCalendarMonth_(data.calendar_type, data.year, data.month);
    for (let day = 1; day <= days; day += 7) {
      const row = [];
      for (let value = day; value <= Math.min(day + 6, days); value += 1) {
        if (!isCalendarDayBeforeToday_(data.calendar_type, Number(data.year), Number(data.month), value)) row.push(padCalendarNumber_(value));
      }
      if (row.length) rows.push(row);
    }
    return withNavigation(rows);
  }
  if (step === 'hour') {
    for (let hour = 0; hour < 24; hour += 4) {
      rows.push([hour, hour + 1, hour + 2, hour + 3].map(padCalendarNumber_));
    }
    return withNavigation(rows);
  }
  if (step === 'minute') {
    for (let index = 0; index < SCHEDULE_MINUTE_CHOICES_.length; index += 4) {
      rows.push(SCHEDULE_MINUTE_CHOICES_.slice(index, index + 4).map(padCalendarNumber_));
    }
    return withNavigation(rows);
  }
  if (step === 'confirm') return withNavigation([['✅ تأیید زمان‌بندی'], ['🔁 تغییر تاریخ']]);
  return withNavigation(rows);
}

function renderScheduleRemixList_(chatId, userId, page, notice) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const remixes = manageableRemixes_(userId).filter(function (remix) {
    return remix.status === 'draft' || remix.status === 'scheduled';
  });
  if (!remixes.length) return sendPlatformText_(chatId, notice || 'پیش‌نویس یا ریمیکس زمان‌بندی‌شده‌ای برای انتشار ندارید.', remixManagementKeyboard_(userId));
  const pageCount = Math.ceil(remixes.length / SCHEDULE_REMIX_PAGE_SIZE_);
  const currentPage = Math.min(Math.max(0, Number(page) || 0), pageCount - 1);
  const current = remixes.slice(currentPage * SCHEDULE_REMIX_PAGE_SIZE_, (currentPage + 1) * SCHEDULE_REMIX_PAGE_SIZE_);
  const labels = current.map(function (remix, index) {
    return '📅 ' + (index + 1) + '. ' + truncateText_(remix.title || remix.remix_id, 34) + ' — ' + remixStatusLabel_(remix.status);
  });
  saveSession_(userId, 'schedule_remix', 'remix', {
    page: currentPage, page_count: pageCount,
    remix_ids: current.map(function (remix) { return String(remix.remix_id); }),
    remix_labels: labels
  });
  return sendPlatformText_(chatId, (notice ? notice + '\n' : '') + 'ریمیکس را برای زمان‌بندی انتخاب کنید (' + (currentPage + 1) + '/' + pageCount + '):', scheduleKeyboard_({ step: 'remix', data: { page: currentPage, page_count: pageCount, remix_labels: labels } }));
}

function startScheduleCalendar_(chatId, userId, remix) {
  if (!remix || !canManageRemix_(userId, remix) || (remix.status !== 'draft' && remix.status !== 'scheduled')) {
    return sendPlatformText_(chatId, 'فقط پیش‌نویس یا ریمیکس زمان‌بندی‌شدهٔ قابل‌دسترسی را می‌توان زمان‌بندی کرد.');
  }
  const data = { remix_id: String(remix.remix_id) };
  saveSession_(userId, 'schedule_remix', 'calendar', data);
  return sendPlatformText_(chatId, 'نوع تقویم را انتخاب کنید؛ همهٔ ساعت‌ها بر اساس Asia/Tehran هستند.', scheduleKeyboard_({ step: 'calendar', data: data }));
}

function startScheduleRemix_(chatId, userId, remixId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  if (remixId) return startScheduleCalendar_(chatId, userId, getRecord_('Remixes', String(remixId)));
  return renderScheduleRemixList_(chatId, userId, 0, '');
}

function dateForScheduleSelection_(data) {
  const gregorian = calendarDateToGregorian_(data.calendar_type, Number(data.year), Number(data.month), Number(data.day));
  return dateFromTimeZoneParts_({
    year: gregorian.year, month: gregorian.month, day: gregorian.day,
    hour: Number(data.hour), minute: Number(data.minute)
  }, TEHRAN_TIME_ZONE_);
}

function scheduledPublishDateForRemix_(remixId) {
  const jobs = listRecords_('PublishQueue').filter(function (job) {
    return String(job.remix_id) === String(remixId) && job.status === 'queued' && asDate_(job.scheduled_at);
  }).sort(function (a, b) {
    return asDate_(a.scheduled_at).getTime() - asDate_(b.scheduled_at).getTime();
  });
  return jobs.length ? asDate_(jobs[jobs.length - 1].scheduled_at) : null;
}

function cancelScheduledPublishJobs_(remixId) {
  let cancelled = 0;
  listRecords_('PublishQueue').forEach(function (job) {
    if (String(job.remix_id) !== String(remixId) || job.status !== 'queued') return;
    job.status = 'cancelled';
    saveRecord_('PublishQueue', job);
    cancelled += 1;
  });
  return cancelled;
}

function scheduleRemixAt_(chatId, userId, remixId, scheduled) {
  const remix = getRecord_('Remixes', String(remixId));
  const date = asDate_(scheduled);
  if (!remix || !canManageRemix_(userId, remix) || (remix.status !== 'draft' && remix.status !== 'scheduled')) {
    return sendPlatformText_(chatId, 'پیش‌نویس قابل‌زمان‌بندی پیدا نشد یا دسترسی تغییر کرده است.');
  }
  if (!date || date.getTime() <= Date.now()) return sendPlatformText_(chatId, 'زمان انتخابی باید در آیندهٔ Asia/Tehran باشد.');
  cancelScheduledPublishJobs_(remix.remix_id);
  remix.status = 'scheduled';
  remix.updated_at = new Date();
  remix.updated_by = String(userId);
  saveRecord_('Remixes', remix);
  appendRecord_('PublishQueue', {
    job_id: newId_(), remix_id: String(remix.remix_id), scheduled_at: date,
    status: 'queued', created_at: new Date(), created_by: String(userId)
  });
  logActivity_(userId, 'remix', 'schedule', remix.remix_id, 'ok', {
    scheduled_at: date.toISOString(), time_zone: TEHRAN_TIME_ZONE_
  });
  clearSession_(userId);
  sendPlatformText_(chatId, '✅ زمان‌بندی انتشار ثبت شد: ' + tehranDateTimeLabel_(date) + ' (Asia/Tehran).');
  return showManagedRemixDetail_(chatId, userId, remix);
}

function handleScheduleRemixInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};

  if (session.step === 'remix') {
    if (text === '⬅️ صفحهٔ قبل') return renderScheduleRemixList_(chatId, userId, Number(data.page || 0) - 1, '');
    if (text === '➡️ صفحهٔ بعد') return renderScheduleRemixList_(chatId, userId, Number(data.page || 0) + 1, '');
    const match = text.match(/^📅\s*(\d+)\./);
    const remixId = match && (data.remix_ids || [])[Number(match[1]) - 1];
    const remix = remixId && getRecord_('Remixes', String(remixId));
    if (!remix || !canManageRemix_(userId, remix) || (remix.status !== 'draft' && remix.status !== 'scheduled')) {
      return renderScheduleRemixList_(chatId, userId, Number(data.page || 0), 'فهرست تغییر کرده؛ دوباره انتخاب کنید.');
    }
    return startScheduleCalendar_(chatId, userId, remix);
  }

  if (session.step === 'calendar') {
    if (text === '🗓 میلادی') data.calendar_type = 'gregorian';
    else if (text === '🌙 شمسی') data.calendar_type = 'jalali';
    else return sendPlatformText_(chatId, 'تقویم شمسی یا میلادی را با دکمه انتخاب کنید.', scheduleKeyboard_(session));
    saveSession_(userId, 'schedule_remix', 'year', data);
    return sendPlatformText_(chatId, 'سال را انتخاب کنید.', scheduleKeyboard_({ step: 'year', data: data }));
  }

  if (session.step === 'year') {
    const match = text.match(/^سال (\d{4})$/);
    const years = calendarYears_(data.calendar_type);
    if (!match || years.indexOf(Number(match[1])) === -1) return sendPlatformText_(chatId, 'سال را فقط از دکمه‌های نمایش‌داده‌شده انتخاب کنید.', scheduleKeyboard_(session));
    data.year = Number(match[1]);
    saveSession_(userId, 'schedule_remix', 'month', data);
    return sendPlatformText_(chatId, 'ماه را انتخاب کنید.', scheduleKeyboard_({ step: 'month', data: data }));
  }

  if (session.step === 'month') {
    const match = text.match(/^(\d{2}) · /);
    const month = match && Number(match[1]);
    if (!month || month < 1 || month > 12) return sendPlatformText_(chatId, 'ماه را فقط از دکمه‌ها انتخاب کنید.', scheduleKeyboard_(session));
    data.month = month;
    const monthDays = daysInCalendarMonth_(data.calendar_type, data.year, month);
    if (monthDays < 1 || isCalendarDayBeforeToday_(data.calendar_type, Number(data.year), month, monthDays)) return sendPlatformText_(chatId, 'این ماه گذشته است؛ یک ماه امروز یا آینده را انتخاب کنید.', scheduleKeyboard_(session));
    saveSession_(userId, 'schedule_remix', 'day', data);
    return sendPlatformText_(chatId, 'روز را با دکمه انتخاب کنید.', scheduleKeyboard_({ step: 'day', data: data }));
  }

  if (session.step === 'day') {
    const day = Number(text);
    const days = daysInCalendarMonth_(data.calendar_type, data.year, data.month);
    if (!/^\d{2}$/.test(text) || day < 1 || day > days || isCalendarDayBeforeToday_(data.calendar_type, data.year, data.month, day)) {
      return sendPlatformText_(chatId, 'روز معتبر و امروز یا آینده را از دکمه‌ها انتخاب کنید.', scheduleKeyboard_(session));
    }
    data.day = day;
    saveSession_(userId, 'schedule_remix', 'hour', data);
    return sendPlatformText_(chatId, 'ساعت را بر اساس زمان تهران انتخاب کنید.', scheduleKeyboard_({ step: 'hour', data: data }));
  }

  if (session.step === 'hour') {
    const hour = Number(text);
    if (!/^\d{2}$/.test(text) || hour < 0 || hour > 23) return sendPlatformText_(chatId, 'ساعت را فقط از دکمه‌های ۰۰ تا ۲۳ انتخاب کنید.', scheduleKeyboard_(session));
    data.hour = hour;
    saveSession_(userId, 'schedule_remix', 'minute', data);
    return sendPlatformText_(chatId, 'دقیقه را با فاصله‌های پنج‌دقیقه‌ای انتخاب کنید.', scheduleKeyboard_({ step: 'minute', data: data }));
  }

  if (session.step === 'minute') {
    const minute = Number(text);
    if (!/^\d{2}$/.test(text) || SCHEDULE_MINUTE_CHOICES_.indexOf(minute) === -1) return sendPlatformText_(chatId, 'دقیقه را از دکمه‌های نمایش‌داده‌شده انتخاب کنید.', scheduleKeyboard_(session));
    data.minute = minute;
    let date;
    try { date = dateForScheduleSelection_(data); }
    catch (error) { return sendPlatformText_(chatId, safeErrorMessage_(error), scheduleKeyboard_(session)); }
    if (date.getTime() <= Date.now()) {
      saveSession_(userId, 'schedule_remix', 'hour', data);
      return sendPlatformText_(chatId, 'زمان انتخاب‌شده گذشته است؛ یک ساعت آینده را انتخاب کنید.', scheduleKeyboard_({ step: 'hour', data: data }));
    }
    data.scheduled_at_iso = date.toISOString();
    saveSession_(userId, 'schedule_remix', 'confirm', data);
    return sendPlatformText_(chatId, 'زمان انتشار: ' + tehranDateTimeLabel_(date, data.calendar_type) + ' (' + scheduleCalendarLabel_(data.calendar_type) + ', Asia/Tehran).\nزمان‌بندی شود؟', scheduleKeyboard_({ step: 'confirm', data: data }));
  }

  if (session.step === 'confirm') {
    if (text === '🔁 تغییر تاریخ') {
      saveSession_(userId, 'schedule_remix', 'calendar', data);
      return sendPlatformText_(chatId, 'نوع تقویم را انتخاب کنید.', scheduleKeyboard_({ step: 'calendar', data: data }));
    }
    if (text !== '✅ تأیید زمان‌بندی') return sendPlatformText_(chatId, 'از دکمه‌های تأیید یا تغییر تاریخ استفاده کنید.', scheduleKeyboard_(session));
    const date = asDate_(data.scheduled_at_iso);
    if (!date || date.getTime() <= Date.now()) {
      saveSession_(userId, 'schedule_remix', 'hour', data);
      return sendPlatformText_(chatId, 'زمان انتخاب‌شده گذشته است؛ یک ساعت آینده را انتخاب کنید.', scheduleKeyboard_({ step: 'hour', data: data }));
    }
    return scheduleRemixAt_(chatId, userId, data.remix_id, date);
  }

  return sendPlatformText_(chatId, 'مرحلهٔ زمان‌بندی نامشخص است؛ دوباره از فهرست ریمیکس‌ها شروع کنید.');
}

function tehranDateTimeLabel_(date, calendarType) {
  const parts = datePartsInTimeZone_(date, TEHRAN_TIME_ZONE_);
  if (!parts) return 'نامشخص';
  const selected = calendarType === 'jalali'
    ? gregorianToJalali_(parts.year, parts.month, parts.day)
    : parts;
  return selected.year + '/' + padCalendarNumber_(selected.month) + '/' + padCalendarNumber_(selected.day)
    + ' ' + padCalendarNumber_(parts.hour) + ':' + padCalendarNumber_(parts.minute);
}


function handlePlatformCallback_(query) {
  const userId = String(query.from && query.from.id || '');
  const data = String(query.data || '');
  const chat = query.message && query.message.chat;
  const isPrivateChat = Boolean(chat && chat.type === 'private' && String(chat.id) === userId);
  const user = userId ? getRecord_('Users', userId) : null;
  const userInactive = !user || String(user.status || '') !== 'active';
  try {
    const answer = { callback_query_id: query.id };
    if (!isPrivateChat) {
      answer.text = 'این دکمه فقط در گفت‌وگوی خصوصی قابل استفاده است.';
      answer.show_alert = true;
    } else if (userInactive) {
      answer.text = 'حساب شما فعال نیست؛ برای ادامه /start را بفرستید.';
      answer.show_alert = true;
    }
    telegramRequest_('answerCallbackQuery', answer);
  } catch (ignored) {}
  if (!isPrivateChat || userInactive) return;

  try {
    if (data.indexOf('checkdl:') === 0) return verifyAndDeliverCallback_(query, data.slice('checkdl:'.length));
    if (data.indexOf('payok:') === 0) return reviewPayment_(data.slice('payok:'.length), userId, true);
    if (data.indexOf('paynoask:') === 0) {
      const paymentId = data.slice('paynoask:'.length);
      const payment = getRecord_('Payments', paymentId);
      if (!canReviewPayment_(payment, userId)) throw new Error('برای این پرداخت مجوز بررسی ندارید.');
      return sendInlineMessage_(chat.id, 'رد این درخواست پرداخت را تأیید می‌کنید؟', [
        [{ text: 'بله، رد شود', callback_data: 'payno:' + paymentId }],
        [{ text: 'بازگشت', callback_data: 'paycancel' }]
      ]);
    }
    if (data === 'paycancel') return;
    if (data.indexOf('payno:') === 0) return reviewPayment_(data.slice('payno:'.length), userId, false);
    sendPlatformText_(chat.id, 'این دکمه دیگر فعال نیست.');
  } catch (error) {
    logError_('handlePlatformCallback_', error, '');
    if (chat) sendPlatformText_(chat.id, 'عملیات ناموفق بود: ' + safeErrorMessage_(error));
  }
}

function handleBotMembershipUpdate_(update) {
  const chat = update.chat;
  const newMember = update.new_chat_member;
  if (!chat || !chat.id || !newMember) return;
  const record = getRecord_('Channels', String(chat.id));
  if (!record) return;
  const active = newMember.status === 'administrator' || newMember.status === 'creator';
  record.status = active && newMember.can_post_messages !== false ? 'active' : 'inactive';
  record.updated_at = new Date();
  saveRecord_('Channels', record);
  logActivity_('system', 'channel', active ? 'bot_access_changed' : 'bot_removed', String(chat.id), 'ok', { status: record.status });
}

function handleChannelUpdate_(channelPost) {
  // Posts published by this bot are queued directly from publishRemix_ to avoid loops.
  // External posts are ignored until an explicit channel-to-remix mapping exists.
}

function handleGroupMessage_(message) {
  // Operations and user data are limited to private chats; group messages are not stored.
}

function showAdRedirect_(chatId, userId, adId) {
  const ad = getRecord_('Ads', String(adId));
  if (!adIsActive_(ad)) return sendPlatformText_(chatId, 'این تبلیغ دیگر فعال نیست.', userKeyboard_(userId));
  trackAdClick_(ad.ad_id, userId);
  const buttons = /^https:\/\//i.test(String(ad.target_url || ''))
    ? [[{ text: ad.button_text || 'رفتن به مقصد', url: ad.target_url }]]
    : [];
  const body = [ad.title, ad.text].filter(Boolean).join('\n') || 'تبلیغ';
  if (buttons.length) return sendInlineMessage_(chatId, body, buttons);
  return sendPlatformText_(chatId, body, userKeyboard_(userId));
}

function trackAdClick_(adId, userId) {
  const ad = getRecord_('Ads', String(adId));
  if (!adIsActive_(ad)) return;
  ad.clicks = Number(ad.clicks || 0) + 1;
  saveRecord_('Ads', ad);
  logActivity_(userId, 'ad', 'click', adId, 'ok', {});
}


function adManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P4')) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, '📣 مدیریت تبلیغات', replyKeyboard_([
    ['➕ افزودن تبلیغ', '📋 تبلیغات من'],
    ['🏠 منوی اصلی']
  ]));
}

function startAddAd_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P4')) return showAccessDenied_(chatId);
  saveSession_(userId, 'ad_create', 'title', {});
  sendPlatformText_(chatId, 'عنوان تبلیغ را وارد کنید.');
}

function handleAdCreateInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P4')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'title') {
    if (!text) return sendPlatformText_(message.chat.id, 'عنوان تبلیغ خالی است.');
    data.title = text;
    saveSession_(actorId, 'ad_create', 'body', data);
    return sendPlatformText_(message.chat.id, 'متن تبلیغ را وارد کنید.');
  }
  if (session.step === 'body') {
    if (!text) return sendPlatformText_(message.chat.id, 'متن تبلیغ خالی است.');
    data.text = text;
    saveSession_(actorId, 'ad_create', 'url', data);
    return sendPlatformText_(message.chat.id, 'لینک مقصد را وارد کنید یا «⏭ رد کردن» بزنید.', sessionKeyboard_({ state: 'ad_create', step: 'url' }));
  }
  if (session.step === 'url') {
    if (text !== '⏭ رد کردن' && text && !/^https:\/\//i.test(text)) return sendPlatformText_(message.chat.id, 'لینک باید با https:// شروع شود.');
    data.target_url = text === '⏭ رد کردن' ? '' : text;
    saveSession_(actorId, 'ad_create', 'button', data);
    return sendPlatformText_(message.chat.id, 'متن دکمه را وارد کنید یا رد کنید.', sessionKeyboard_({ state: 'ad_create', step: 'button' }));
  }
  if (session.step === 'button') {
    data.button_text = text === '⏭ رد کردن' || !text ? 'اطلاعات بیشتر' : text;
    const ad = {
      ad_id: newId_(), owner_id: actorId, title: data.title, text: data.text,
      media_type: '', media_file_id: '', target_url: data.target_url || '',
      button_text: data.button_text, starts_at: new Date(), ends_at: '',
      target_group: 'all', placement: 'remix_caption', status: 'active',
      views: 0, clicks: 0, created_at: new Date()
    };
    appendRecord_('Ads', ad);
    logActivity_(actorId, 'ad', 'create', ad.ad_id, 'ok', { title: ad.title });
    clearSession_(actorId);
    return sendPlatformText_(message.chat.id, '✅ تبلیغ ساخته شد. شناسه: ' + ad.ad_id, isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}

function listAds_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P4')) return showAccessDenied_(chatId);
  const ads = listRecords_('Ads').filter(function (ad) {
    return isOwner_(userId) || String(ad.owner_id) === String(userId);
  });
  const text = ads.length ? ads.slice(-40).reverse().map(function (ad) {
    return '• ' + ad.title + ' — ' + ad.status + ' — نمایش: ' + Number(ad.views || 0) + ' — کلیک: ' + Number(ad.clicks || 0) + ' — ID: ' + ad.ad_id;
  }).join('\n') : 'تبلیغی ثبت نشده است.';
  sendPlatformText_(chatId, text, isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function vipManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P5')) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, '👑 مدیریت VIP', replyKeyboard_([
    ['➕ ساخت پلن VIP', '📋 پلن‌ها'],
    ['➕ فعال‌سازی دستی VIP'],
    ['🏠 منوی اصلی']
  ]));
}

function startAddVipPlan_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P5')) return showAccessDenied_(chatId);
  saveSession_(userId, 'vip_plan_create', 'name', {});
  sendPlatformText_(chatId, 'نام پلن را وارد کنید.');
}

function handleVipPlanInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P5')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'name') {
    if (!text || text.length > 100) return sendPlatformText_(message.chat.id, 'نام پلن را با حداکثر ۱۰۰ نویسه وارد کنید.');
    data.name = text;
    saveSession_(actorId, 'vip_plan_create', 'price', data);
    return sendPlatformText_(message.chat.id, 'قیمت را وارد کنید (برای پرداخت دستی، همان متن به کاربر نمایش داده می‌شود).');
  }
  if (session.step === 'price') {
    if (!text || text.length > 80) return sendPlatformText_(message.chat.id, 'قیمت یا توضیح قیمت را با حداکثر ۸۰ نویسه وارد کنید.');
    data.price = text;
    saveSession_(actorId, 'vip_plan_create', 'duration', data);
    return sendPlatformText_(message.chat.id, 'مدت پلن را بر حسب روز وارد کنید (۱ تا ۳۶۵۰).');
  }
  if (session.step === 'duration') {
    const days = Number(text);
    if (!isFinite(days) || Math.floor(days) !== days || days < 1 || days > 3650) return sendPlatformText_(message.chat.id, 'مدت باید عدد صحیحی بین ۱ تا ۳۶۵۰ روز باشد.');
    data.duration_days = days;
    saveSession_(actorId, 'vip_plan_create', 'features', data);
    return sendPlatformText_(message.chat.id, 'امکانات پلن را هرکدام در یک خط وارد کنید یا رد کنید.', sessionKeyboard_({ state: 'vip_plan_create', step: 'features' }));
  }
  if (session.step === 'features') {
    const features = text === '⏭ رد کردن' ? [] : text.split(/\n+/).map(function (value) { return value.trim(); }).filter(Boolean).slice(0, 20);
    const plan = {
      plan_id: newId_(), owner_id: actorId, name: data.name, price: data.price,
      currency: getSetting_('VIP_CURRENCY') || '', duration_days: Number(data.duration_days),
      features_json: JSON.stringify(features), active: true, created_at: new Date()
    };
    appendRecord_('VIPPlans', plan);
    logActivity_(actorId, 'vip_plan', 'create', plan.plan_id, 'ok', { name: plan.name });
    clearSession_(actorId);
    return sendPlatformText_(message.chat.id, '✅ پلن VIP ساخته شد. شناسه: ' + plan.plan_id, isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}

function listVipPlans_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P5')) return showAccessDenied_(chatId);
  const plans = listRecords_('VIPPlans').filter(function (plan) {
    return isOwner_(userId) || String(plan.owner_id || getOwnerId_()) === String(userId);
  });
  const text = plans.length ? plans.slice(-30).reverse().map(function (plan) {
    return '• ' + plan.name + ' — ' + plan.price + ' — ' + plan.duration_days + ' روز — ' + (plan.active ? 'فعال' : 'غیرفعال') + ' — ' + plan.plan_id;
  }).join('\n') : 'پلنی برای این حساب ثبت نشده است.';
  sendPlatformText_(chatId, text, isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function showVipPlans_(chatId, userId) {
  const activeSubscription = getUserVipSubscription_(userId);
  if (activeSubscription) {
    const plan = getRecord_('VIPPlans', String(activeSubscription.plan_id));
    const ownerId = vipSubscriptionOwnerId_(activeSubscription);
    return sendPlatformText_(chatId, '✅ اشتراک VIP فعال دارید.' + (plan ? '\nپلن: ' + plan.name : '') +
      '\nمحدوده: ' + (ownerId === String(getOwnerId_()) ? 'سراسری' : 'ریمیکسر') +
      '\nتاریخ انقضا: ' + asDate_(activeSubscription.expires_at).toLocaleDateString(), userKeyboard_(userId));
  }
  const plans = listRecords_('VIPPlans').filter(function (plan) { return Boolean(plan.active); });
  if (!plans.length) return sendPlatformText_(chatId, 'پلن فعالی برای خرید وجود ندارد. برای راهنمایی با پشتیبانی تماس بگیرید.', userKeyboard_(userId));
  const text = plans.slice(0, 20).map(function (plan) {
    const features = parseJson_(plan.features_json, []);
    return '👑 ' + plan.name + '\nقیمت: ' + plan.price + (plan.currency ? ' ' + plan.currency : '') +
      '\nمدت: ' + plan.duration_days + ' روز' +
      (features.length ? '\n' + features.map(function (feature) { return '• ' + feature; }).join('\n') : '');
  }).join('\n\n');
  const rows = plans.slice(0, 20).map(function (plan) { return ['انتخاب پلن: ' + plan.name]; });
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(chatId, text + '\n\nبرای ثبت درخواست، یک پلن را انتخاب کنید.', replyKeyboard_(rows));
  saveSession_(userId, 'vip_purchase', 'plan', { plans: plans.slice(0, 20).map(function (plan) { return { id: String(plan.plan_id), name: String(plan.name) }; }) });
}

function handleVipPurchaseInput_(message, session) {
  const userId = String(message.from.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'plan') {
    const choice = (data.plans || []).filter(function (plan) { return text === 'انتخاب پلن: ' + plan.name; })[0];
    if (!choice) return sendPlatformText_(message.chat.id, 'یکی از پلن‌های نمایش‌داده‌شده را انتخاب کنید.');
    const plan = getRecord_('VIPPlans', choice.id);
    if (!plan || !plan.active) return sendPlatformText_(message.chat.id, 'این پلن دیگر فعال نیست.');
    data.plan_id = String(plan.plan_id);
    const paymentInfo = getSetting_('VIP_PAYMENT_INFO') || 'برای پرداخت با پشتیبانی تماس بگیرید.';
    saveSession_(userId, 'vip_purchase', 'receipt', data);
    return sendPlatformText_(message.chat.id, 'روش پرداخت فعلاً دستی است.\n' + paymentInfo + '\n\nرسید را به‌صورت تصویر/فایل ارسال کنید یا کد پیگیری را متنی بفرستید.');
  }
  if (session.step === 'receipt') {
    const plan = getRecord_('VIPPlans', String(data.plan_id));
    if (!plan || !plan.active) return sendPlatformText_(message.chat.id, 'این پلن دیگر فعال نیست.');
    const photo = message.photo && message.photo.length ? message.photo[message.photo.length - 1].file_id : '';
    const document = message.document ? message.document.file_id : '';
    if (!photo && !document && !text) return sendPlatformText_(message.chat.id, 'تصویر/فایل رسید یا کد پیگیری را ارسال کنید.');
    const payment = {
      payment_id: newId_(), user_id: userId, plan_id: String(plan.plan_id),
      owner_id: String(plan.owner_id || getOwnerId_()),
      amount: plan.price, currency: plan.currency || '', provider: 'manual',
      provider_reference: photo ? 'photo' : (document ? 'document' : text),
      receipt_file_id: photo || document || '', status: 'pending',
      reviewed_by: '', created_at: new Date(), updated_at: new Date()
    };
    appendRecord_('Payments', payment);
    logActivity_(userId, 'payment', 'submit_manual', payment.payment_id, 'pending', { plan_id: plan.plan_id });
    clearSession_(userId);
    notifyOwnerPayment_(payment, plan);
    return sendPlatformText_(message.chat.id, '✅ درخواست پرداخت ثبت شد و پس از بررسی مدیر نتیجه اعلام می‌شود.', userKeyboard_(userId));
  }
}

function notifyOwnerPayment_(payment, plan) {
  const tenantOwner = String(payment.owner_id || plan.owner_id || getOwnerId_());
  const superOwner = String(getOwnerId_() || '');
  const recipients = {};
  if (tenantOwner) recipients[tenantOwner] = true;
  if (superOwner) recipients[superOwner] = true;
  Object.keys(recipients).forEach(function (recipientId) {
    try {
      sendInlineMessage_(Number(recipientId), 'درخواست VIP جدید\nکاربر: ' + payment.user_id + '\nپلن: ' + plan.name +
        '\nمبلغ: ' + payment.amount + ' ' + payment.currency + '\nشناسه: ' + payment.payment_id, [
        [{ text: '✅ تأیید پرداخت', callback_data: 'payok:' + payment.payment_id }],
        [{ text: '❌ رد پرداخت', callback_data: 'paynoask:' + payment.payment_id }]
      ]);
      if (payment.receipt_file_id) {
        const isPhoto = payment.provider_reference === 'photo';
        telegramRequest_(isPhoto ? 'sendPhoto' : 'sendDocument', {
          chat_id: Number(recipientId),
          [isPhoto ? 'photo' : 'document']: payment.receipt_file_id,
          caption: 'رسید ' + payment.payment_id
        });
      }
    } catch (error) {
      logError_('notifyOwnerPayment_', error, '');
    }
  });
}

function canReviewPayment_(payment, reviewerId) {
  if (!payment || payment.status !== 'pending') return false;
  const plan = getRecord_('VIPPlans', String(payment.plan_id));
  if (!plan) return false;
  const tenantId = String(payment.owner_id || plan.owner_id || getOwnerId_());
  if (String(plan.owner_id || getOwnerId_()) !== tenantId) return false;
  return isOwner_(reviewerId) || (tenantId === String(reviewerId) && hasPermission_(reviewerId, 'P5'));
}

function reviewPayment_(paymentId, reviewerId, approved) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1500)) throw new Error('پرداخت هم‌اکنون در حال بررسی است؛ لطفاً دوباره تلاش کنید.');
  let payment;
  let tenantId;
  try {
    payment = getRecord_('Payments', paymentId);
    if (!payment || payment.status !== 'pending') throw new Error('درخواست پرداخت پیدا نشد یا قبلاً بررسی شده است.');
    if (!canReviewPayment_(payment, reviewerId)) throw new Error('برای این پرداخت مجوز بررسی ندارید.');
    const plan = getRecord_('VIPPlans', String(payment.plan_id));
    if (!plan) throw new Error('پلن پرداخت پیدا نشد.');
    tenantId = String(payment.owner_id || plan.owner_id || getOwnerId_());
    // Write the idempotent subscription before changing payment status. If the
    // execution stops between these writes, retrying the same payment will not
    // extend the subscription twice.
    if (approved) activateVipSubscription_(payment.user_id, payment.plan_id, reviewerId, payment.payment_id, true);
    payment.status = approved ? 'approved' : 'rejected';
    payment.reviewed_by = String(reviewerId);
    payment.updated_at = new Date();
    saveRecord_('Payments', payment);
    logActivity_(reviewerId, 'payment', approved ? 'approve' : 'reject', paymentId, 'ok', { owner_id: tenantId });
  } finally {
    lock.releaseLock();
  }
  sendPlatformText_(Number(payment.user_id), approved ? '✅ پرداخت تأیید شد و VIP شما فعال شد.' : 'پرداخت تأیید نشد. برای پیگیری با پشتیبانی تماس بگیرید.', userKeyboard_(payment.user_id));
}

function activateVipSubscription_(userId, planId, actorId, paymentId, lockAlreadyHeld) {
  const lock = lockAlreadyHeld ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(1500)) throw new Error('اشتراک هم‌اکنون در حال به‌روزرسانی است؛ لطفاً دوباره تلاش کنید.');
  try {
    const plan = getRecord_('VIPPlans', planId);
    if (!plan) throw new Error('پلن VIP پیدا نشد.');
    const ownerId = String(plan.owner_id || getOwnerId_());
    const paymentKey = String(paymentId || '');
    if (paymentKey && paymentKey !== 'manual') {
      const prior = listRecords_('VIPSubscriptions').filter(function (item) {
        return String(item.payment_id) === paymentKey;
      })[0];
      if (prior) {
        if (String(prior.user_id) !== String(userId) || String(prior.plan_id) !== String(planId) ||
            String(prior.owner_id || ownerId) !== ownerId) {
          throw new Error('شناسهٔ پرداخت قبلاً برای اشتراک دیگری استفاده شده است.');
        }
        return prior;
      }
    }
    const existing = getLatestVipSubscription_(userId, ownerId);
    const start = existing ? asDate_(existing.expires_at) : new Date();
    const expiry = new Date(start.getTime() + Number(plan.duration_days) * 86400000);
    const subscription = {
      subscription_id: newId_(), user_id: String(userId), plan_id: String(planId),
      starts_at: start, expires_at: expiry, status: 'active',
      created_by: String(actorId), payment_id: paymentKey, created_at: new Date(),
      owner_id: ownerId
    };
    appendRecord_('VIPSubscriptions', subscription);
    return subscription;
  } finally {
    if (lock) lock.releaseLock();
  }
}

function startManualVip_(chatId, actorId) {
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P5')) return showAccessDenied_(chatId);
  saveSession_(actorId, 'manual_vip', 'user_id', {});
  sendPlatformText_(chatId, 'آیدی عددی کاربر را وارد کنید.');
}

function handleManualVipInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P5')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'user_id') {
    if (!/^\d{1,20}$/.test(text)) return sendPlatformText_(message.chat.id, 'آیدی عددی معتبر نیست.');
    if (!getRecord_('Users', text)) return sendPlatformText_(message.chat.id, 'کاربر باید قبلاً ربات را شروع کرده باشد.');
    if (!isOwner_(actorId) && !userBelongsToTenantAudience_(text, actorId)) return showAccessDenied_(message.chat.id);
    data.user_id = text;
    const plans = listRecords_('VIPPlans').filter(function (plan) {
      return Boolean(plan.active) && (isOwner_(actorId) || String(plan.owner_id || getOwnerId_()) === String(actorId));
    });
    if (!plans.length) return sendPlatformText_(message.chat.id, 'ابتدا پلن فعالی برای حساب خود ایجاد کنید.');
    data.plans = plans.map(function (plan) { return { id: String(plan.plan_id), name: String(plan.name) }; });
    saveSession_(actorId, 'manual_vip', 'plan', data);
    return sendPlatformText_(message.chat.id, 'پلن را انتخاب کنید.', replyKeyboard_(plans.map(function (plan) { return ['انتخاب پلن: ' + plan.name]; }).concat([['❌ لغو عملیات']])));
  }
  if (session.step === 'plan') {
    const selected = (data.plans || []).filter(function (plan) { return text === 'انتخاب پلن: ' + plan.name; })[0];
    if (!selected) return sendPlatformText_(message.chat.id, 'یکی از پلن‌ها را انتخاب کنید.');
    const plan = getRecord_('VIPPlans', selected.id);
    if (!plan || !plan.active || (!isOwner_(actorId) && String(plan.owner_id) !== actorId)) return showAccessDenied_(message.chat.id);
    if (!isOwner_(actorId) && !userBelongsToTenantAudience_(data.user_id, actorId)) return showAccessDenied_(message.chat.id);
    if (String(data.plan_id || '') !== String(selected.id)) {
      data.plan_id = String(selected.id);
      data.activation_id = '';
    }
    data.activation_id = data.activation_id || ('manual_' + newId_());
    saveSession_(actorId, 'manual_vip', 'plan', data);
    const subscription = activateVipSubscription_(data.user_id, selected.id, actorId, data.activation_id);
    logActivity_(actorId, 'vip', 'manual_activate', data.user_id, 'ok', { plan_id: selected.id });
    clearSession_(actorId);
    sendPlatformText_(Number(data.user_id), '✅ اشتراک VIP شما فعال شد و تا ' + asDate_(subscription.expires_at).toLocaleDateString() + ' اعتبار دارد.', userKeyboard_(data.user_id));
    return sendPlatformText_(message.chat.id, '✅ اشتراک VIP فعال شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}

function membershipManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P8')) return showAccessDenied_(chatId);
  return sendPlatformText_(chatId, '🛡 فهرست مشترک عضویت اجباری برای کانال‌های آرشیو', replyKeyboard_([
    ['➕ افزودن عضویت اجباری'],
    ['📋 فهرست عضویت اجباری', '✏️ ویرایش عضویت'],
    ['🗑 حذف عضویت'],
    ['🏠 منوی اصلی']
  ]));
}

function startAddMembershipChannel_(chatId, userId, scopeType) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P8')) return showAccessDenied_(chatId);
  if (scopeType === 'global') return sendPlatformText_(chatId, 'قانون عضویت در این ربات فقط برای کانال مشخص‌شده ثبت می‌شود تا فهرست سازنده و Pasha مشترک بماند.');
  const channels = listAccessibleChannels_(userId).filter(function (channel) {
    return channel.status === 'active' && canManageMembershipChannel_(userId, channel);
  });
  if (!channels.length) return sendPlatformText_(chatId, 'ابتدا سازنده باید یک کانال فعال را متصل کند.');
  const choices = channels.map(function (channel) {
    return { id: String(channel.channel_id), label: '📢 ' + String(channel.display_name || channel.channel_id) + ' — ' + String(channel.channel_id) };
  });
  saveSession_(userId, 'add_membership', 'channel_choice', { scope_type: 'channel', choices: choices });
  return sendPlatformText_(chatId, 'این قانون برای ریمیکس‌های کدام کانال فعال باشد؟', replyKeyboard_(choices.map(function (item) { return [item.label]; }).concat([['🏠 منوی اصلی', '❌ لغو عملیات']])));
}

function handleMembershipInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P8')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (data.scope_type === 'global') return showAccessDenied_(message.chat.id);

  if (session.step === 'channel_choice') {
    const choice = (data.choices || []).filter(function (item) { return item.label === text; })[0];
    const channel = choice && getRecord_('Channels', choice.id);
    if (!channel || channel.status !== 'active' || !canManageMembershipChannel_(actorId, channel)) {
      return sendPlatformText_(message.chat.id, 'یک کانال فعال از فهرست مشترک را انتخاب کنید.');
    }
    data.scope_type = 'channel';
    data.scope_id = String(channel.channel_id);
    saveSession_(actorId, 'add_membership', 'channel_id', data);
    return sendPlatformText_(message.chat.id, 'حالا شناسهٔ کانالی را وارد کنید که کاربران باید عضو آن شوند. ربات باید در آن کانال مدیر باشد.');
  }

  // Continue legacy in-flight setup sessions, but validate against the shared channel scope.
  if (session.step === 'scope_channel_id') {
    const channel = getRecord_('Channels', text);
    if (!channel || channel.status !== 'active' || !canManageMembershipChannel_(actorId, channel)) {
      return sendPlatformText_(message.chat.id, 'کانال مقصد پیدا نشد یا در آرشیو عضویت قابل‌مدیریت نیست.');
    }
    data.scope_type = 'channel';
    data.scope_id = String(channel.channel_id);
    saveSession_(actorId, 'add_membership', 'channel_id', data);
    return sendPlatformText_(message.chat.id, 'حالا شناسهٔ کانالی را وارد کنید که کاربران باید عضو آن شوند. ربات باید در آن کانال مدیر باشد.');
  }

  if (session.step === 'channel_id') {
    const targetChannel = getRecord_('Channels', String(data.scope_id || ''));
    if (data.scope_type !== 'channel' || !targetChannel || !canManageMembershipChannel_(actorId, targetChannel)) return showAccessDenied_(message.chat.id);
    try {
      const chat = telegramRequest_('getChat', { chat_id: text });
      if (chat.type !== 'channel') throw new Error('شناسه باید متعلق به کانال باشد.');
      const bot = telegramRequest_('getMe', {});
      const member = telegramRequest_('getChatMember', { chat_id: chat.id, user_id: bot.id });
      if (member.status !== 'administrator' && member.status !== 'creator') throw new Error('ربات باید برای بررسی عضویت، مدیر کانال باشد.');
      data.channel_id = String(chat.id);
      data.telegram_title = chat.title || '';
      saveSession_(actorId, 'add_membership', 'invite_url', data);
      return sendPlatformText_(message.chat.id, 'لینک عضویت عمومی یا دعوت خصوصی را وارد کنید. برای حذف دکمهٔ عضویت «⏭ رد کردن» را بزنید.', sessionKeyboard_({ state: 'add_membership', step: 'invite_url' }));
    } catch (error) {
      return sendPlatformText_(message.chat.id, 'بررسی کانال ناموفق بود: ' + safeErrorMessage_(error));
    }
  }

  if (session.step === 'invite_url') {
    if (text !== '⏭ رد کردن' && text && !/^https:\/\//i.test(text)) return sendPlatformText_(message.chat.id, 'لینک باید با https:// شروع شود یا رد کنید.');
    data.invite_url = text === '⏭ رد کردن' ? '' : text;
    saveSession_(actorId, 'add_membership', 'label', data);
    return sendPlatformText_(message.chat.id, 'نام نمایشی کانال را وارد کنید یا رد کنید.', sessionKeyboard_({ state: 'add_membership', step: 'label' }));
  }

  if (session.step === 'label') {
    const targetChannel = getRecord_('Channels', String(data.scope_id || ''));
    if (!targetChannel || targetChannel.status !== 'active' || !canManageMembershipChannel_(actorId, targetChannel)) return showAccessDenied_(message.chat.id);
    const ownerId = String(targetChannel.owner_id || getOwnerId_() || '');
    const record = {
      membership_id: newId_(), owner_id: ownerId,
      scope_type: 'channel', scope_id: String(targetChannel.channel_id),
      channel_id: String(data.channel_id), label: text === '⏭ رد کردن' || !text ? data.telegram_title : text,
      invite_url: data.invite_url || '', status: 'active', created_at: new Date(), updated_at: new Date()
    };
    appendRecord_('MembershipChannels', record);
    logActivity_(actorId, 'membership', 'add_channel', record.channel_id, 'ok', { scope_type: record.scope_type, scope_id: record.scope_id, shared_owner_id: ownerId });
    clearSession_(actorId);
    return sendPlatformText_(message.chat.id, '✅ کانال عضویت اجباری به فهرست مشترک اضافه شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}

function canManageMembership_(userId, item) {
  if (!item) return false;
  if (isOwner_(userId)) return true;
  if (!hasPermission_(userId, 'P8') || String(item.scope_type) !== 'channel') return false;
  const channel = getRecord_('Channels', String(item.scope_id || ''));
  return Boolean(channel && canManageMembershipChannel_(userId, channel));
}

function listMembershipChannels_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P8')) return showAccessDenied_(chatId);
  const rows = listRecords_('MembershipChannels').filter(function (item) {
    return canManageMembership_(userId, item);
  });
  const text = rows.length ? rows.map(function (item) {
    const scope = getRecord_('Channels', String(item.scope_id));
    return '• ' + (item.label || item.channel_id) + ' — برای: ' + (scope && scope.display_name || item.scope_id) +
      ' — ' + item.channel_id + ' — ' + item.status + ' — ' + item.membership_id;
  }).join('\n') : 'کانال عضویت اجباری مشترکی ثبت نشده است.';
  return sendPlatformText_(chatId, text, isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function startEditMembership_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P8')) return showAccessDenied_(chatId);
  const rows = listRecords_('MembershipChannels').filter(function (item) {
    return item.status === 'active' && canManageMembership_(userId, item);
  });
  if (!rows.length) return sendPlatformText_(chatId, 'قانون عضویت فعالی برای ویرایش وجود ندارد.');
  const choices = rows.map(function (item) {
    return { id: String(item.membership_id), label: '✏️ ' + String(item.label || item.channel_id) + ' — ' + String(item.membership_id) };
  });
  saveSession_(userId, 'edit_membership', 'choice', { choices: choices });
  return sendPlatformText_(chatId, 'قانون مشترکی را برای ویرایش انتخاب کنید.', replyKeyboard_(choices.map(function (item) { return [item.label]; }).concat([['🏠 منوی اصلی', '❌ لغو عملیات']])));
}

function handleEditMembershipInput_(message, session) {
  const actorId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P8')) return showAccessDenied_(chatId);
  const data = session.data || {};
  const text = String(message.text || '').trim();

  if (session.step === 'choice') {
    const choice = (data.choices || []).filter(function (item) { return item.label === text; })[0];
    const record = choice && getRecord_('MembershipChannels', choice.id);
    if (!record || record.status !== 'active' || !canManageMembership_(actorId, record)) return showAccessDenied_(chatId);
    data.membership_id = String(record.membership_id);
    saveSession_(actorId, 'edit_membership', 'field', data);
    return sendPlatformText_(chatId, 'کدام بخش قانون عضویت را می‌خواهید ویرایش کنید؟', replyKeyboard_([
      ['✏️ نام نمایشی', '🔗 لینک عضویت'], ['🏠 منوی اصلی', '❌ لغو عملیات']
    ]));
  }

  if (session.step === 'field') {
    const fields = { '✏️ نام نمایشی': 'label', '🔗 لینک عضویت': 'invite_url' };
    if (!fields[text]) return sendPlatformText_(chatId, 'یکی از دو فیلد را با دکمه انتخاب کنید.');
    data.field = fields[text];
    const record = getRecord_('MembershipChannels', data.membership_id);
    if (!record || !canManageMembership_(actorId, record)) return showAccessDenied_(chatId);
    saveSession_(actorId, 'edit_membership', 'value', data);
    const current = data.field === 'label' ? record.label : record.invite_url;
    const prompt = data.field === 'label'
      ? 'نام جدید را وارد کنید. مقدار فعلی: ' + (current || '—')
      : 'لینک HTTPS جدید را وارد کنید؛ برای حذف لینک /clear بفرستید. مقدار فعلی: ' + (current || '—');
    return sendPlatformText_(chatId, prompt);
  }

  if (session.step === 'value') {
    const record = getRecord_('MembershipChannels', data.membership_id);
    if (!record || !canManageMembership_(actorId, record)) return showAccessDenied_(chatId);
    if (data.field === 'label') {
      if (!text || text === '/clear') return sendPlatformText_(chatId, 'نام نمایشی نمی‌تواند خالی باشد.');
      record.label = text;
    } else if (data.field === 'invite_url') {
      if (text !== '/clear' && !/^https:\/\//i.test(text)) return sendPlatformText_(chatId, 'لینک باید با https:// شروع شود یا /clear بفرستید.');
      record.invite_url = text === '/clear' ? '' : text;
    } else {
      return showAccessDenied_(chatId);
    }
    record.updated_at = new Date();
    saveRecord_('MembershipChannels', record);
    logActivity_(actorId, 'membership', 'edit', record.membership_id, 'ok', { field: data.field });
    clearSession_(actorId);
    return sendPlatformText_(chatId, '✅ قانون عضویت مشترک به‌روزرسانی شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}

function startRemoveMembership_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P8')) return showAccessDenied_(chatId);
  const rows = listRecords_('MembershipChannels').filter(function (item) {
    return item.status === 'active' && canManageMembership_(userId, item);
  });
  if (!rows.length) return sendPlatformText_(chatId, 'قانون عضویت فعالی برای حذف وجود ندارد.');
  const choices = rows.map(function (item) {
    return { id: String(item.membership_id), label: '🛡 ' + String(item.label || item.channel_id) + ' — ' + item.membership_id };
  });
  saveSession_(userId, 'remove_membership', 'choice', { choices: choices });
  return sendPlatformText_(chatId, 'قانون عضویت مشترکی را برای حذف انتخاب کنید؛ تأیید نهایی نمایش داده می‌شود.', replyKeyboard_(choices.map(function (item) { return [item.label]; }).concat([['🏠 منوی اصلی', '❌ لغو عملیات']])));
}

function handleRemoveMembershipInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P8')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'choice') {
    const choice = (data.choices || []).filter(function (item) { return item.label === text; })[0];
    if (!choice) return sendPlatformText_(message.chat.id, 'یک قانون از فهرست انتخاب کنید.');
    const record = getRecord_('MembershipChannels', choice.id);
    if (!record || record.status !== 'active' || !canManageMembership_(actorId, record)) return showAccessDenied_(message.chat.id);
    data.membership_id = choice.id;
    data.label = record.label || record.channel_id;
    saveSession_(actorId, 'remove_membership', 'confirm', data);
    return sendPlatformText_(message.chat.id, 'قانون عضویت «' + data.label + '» حذف شود؟ به‌صورت امن غیرفعال خواهد شد و از این پس بررسی نمی‌شود.', replyKeyboard_([
      ['✅ تأیید حذف عضویت'], ['❌ لغو عملیات']
    ]));
  }
  if (session.step === 'confirm') {
    if (text !== '✅ تأیید حذف عضویت') return sendPlatformText_(message.chat.id, 'برای ادامه «✅ تأیید حذف عضویت» را بزنید یا /cancel کنید.');
    const record = getRecord_('MembershipChannels', data.membership_id);
    if (!record || record.status !== 'active' || !canManageMembership_(actorId, record)) return showAccessDenied_(message.chat.id);
    record.status = 'inactive';
    record.updated_at = new Date();
    saveRecord_('MembershipChannels', record);
    logActivity_(actorId, 'membership', 'deactivate', record.membership_id, 'ok', { channel_id: record.channel_id });
    clearSession_(actorId);
    return sendPlatformText_(message.chat.id, '✅ قانون عضویت از فهرست فعال حذف شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}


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


function handleSessionInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  try {
    switch (session.state) {
      case 'add_channel': return handleAddChannelInput_(message, session);
      case 'remove_channel': return handleRemoveChannelInput_(message, session);
      case 'channel_setting': return handleChannelSettingInput_(message, session);
      case 'upload_remix': return handleUploadSession_(message, session);
      case 'schedule_remix': return handleScheduleRemixInput_(message, session);
      case 'delete_remix': return handleDeleteRemixInput_(message, session);
      case 'manage_remixes': return handleManageRemixesInput_(message, session);
      case 'edit_remix': return handleEditRemixInput_(message, session);
      case 'import_remix': return handleRemixForwardImport_(message, session);
      case 'owner_configure_pasha': return handleConfigurePashaInput_(message, session);
      case 'owner_disable_pasha': return handleDisablePashaInput_(message, session);
      case 'owner_edit_permissions': return handlePermissionEditInput_(message, session);
      case 'owner_disable_remixer': return handleDisableRemixerInput_(message, session);
      case 'set_user_status': return handleSetUserStatusInput_(message, session);
      case 'owner_setting': return handleOwnerSettingInput_(message, session);
      case 'owner_create_role': return handleCreateRoleInput_(message, session);
      case 'search_remix': return handleSearchInput_(message, session);
      case 'artist_filter': return handleArtistFilterInput_(message, session);
      case 'ad_create': return handleAdCreateInput_(message, session);
      case 'add_membership': return handleMembershipInput_(message, session);
      case 'edit_membership': return handleEditMembershipInput_(message, session);
      case 'remove_membership': return handleRemoveMembershipInput_(message, session);
      case 'broadcast_create': return handleBroadcastInput_(message, session);
      case 'vip_purchase': return handleVipPurchaseInput_(message, session);
      case 'vip_plan_create': return handleVipPlanInput_(message, session);
      case 'manual_vip': return handleManualVipInput_(message, session);
      case 'support_ticket': return handleSupportTicketInput_(message, session);
      case 'support_reply': return handleSupportReplyInput_(message, session);
      case 'browse': return handleBrowseSelection_(message, session);
      case 'remix_detail': return handleRemixDetailInput_(message, session);
      default:
        clearSession_(userId);
        sendPlatformText_(chatId, 'وضعیت قبلی قابل ادامه نیست؛ منو دوباره باز شد.', mainKeyboard_(userId));
    }
  } catch (error) {
    logError_('handleSessionInput_', error, '');
    sendPlatformText_(chatId, 'خطا: ' + safeErrorMessage_(error) + '\nاطلاعات واردشده حفظ شد؛ می‌توانید دوباره تلاش کنید یا /cancel بفرستید.');
  }
}

function handleConfigurePashaInput_(message, session) {
  const ownerId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(ownerId)) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};

  if (session.step === 'telegram_id') {
    if (!/^\d{1,20}$/.test(text) || /^0+$/.test(text) || !Number.isSafeInteger(Number(text)) || text === ownerId) {
      return sendPlatformText_(chatId, 'آیدی Pasha باید یک شناسهٔ عددی معتبر و متفاوت از سازنده باشد.');
    }
    if (!getRecord_('Users', text)) return sendPlatformText_(chatId, 'این حساب هنوز ربات را شروع نکرده است؛ ابتدا از Pasha بخواهید /start را بزند.');
    data.telegram_id = text;
    const currentPashaId = getPashaUserId_();
    if (currentPashaId && currentPashaId !== text) {
      data.previous_pasha_id = currentPashaId;
      saveSession_(ownerId, 'owner_configure_pasha', 'confirm', data);
      return sendPlatformText_(chatId, 'حساب Pasha از ' + currentPashaId + ' به ' + text + ' تغییر کند؟ حساب قبلی دسترسی پنل را از دست می‌دهد؛ ریمیکس‌ها و کانال مشترک حفظ می‌شوند.', replyKeyboard_([
        ['✅ تأیید تغییر Pasha'], ['❌ لغو عملیات']
      ]));
    }
    return savePashaAccount_(chatId, ownerId, data.telegram_id);
  }

  if (session.step === 'confirm') {
    if (text !== '✅ تأیید تغییر Pasha') return sendPlatformText_(chatId, 'برای تغییر حساب، «✅ تأیید تغییر Pasha» را بزنید یا عملیات را لغو کنید.');
    if (String(data.previous_pasha_id || '') !== getPashaUserId_()) return sendPlatformText_(chatId, 'تنظیم Pasha هم‌زمان تغییر کرده است؛ دوباره از منوی مدیریت Pasha شروع کنید.');
    return savePashaAccount_(chatId, ownerId, data.telegram_id);
  }
}

function savePashaAccount_(chatId, ownerId, pashaId) {
  const id = String(pashaId || '');
  const previousPashaId = getPashaUserId_();
  if (!id || id === String(ownerId) || !getRecord_('Users', id)) return sendPlatformText_(chatId, 'حساب Pasha معتبر نیست یا هنوز ربات را شروع نکرده است.');

  if (previousPashaId && previousPashaId !== id) {
    const oldRemixer = getRemixer_(previousPashaId);
    if (oldRemixer) {
      oldRemixer.status = 'inactive';
      oldRemixer.permissions_json = '[]';
      saveRecord_('Remixers', oldRemixer);
      notifyUserPanelChanged_(previousPashaId, 'دسترسی پنل Pasha به حساب دیگری منتقل شد؛ ریمیکس‌ها و سوابق شما حفظ شده‌اند.');
    }
  }

  const previous = getRemixer_(id);
  const remixer = {
    telegram_id: id,
    display_name: 'Pasha',
    title: 'ریمیکسر اختصاصی',
    plan: 'dedicated',
    permissions_json: JSON.stringify(['P1', 'P6', 'P8']),
    channel_ids_json: previous && previous.channel_ids_json ? previous.channel_ids_json : '[]',
    status: 'active',
    starts_at: previous && previous.starts_at ? previous.starts_at : new Date(),
    expires_at: '',
    created_at: previous && previous.created_at ? previous.created_at : new Date(),
    created_by: String(ownerId)
  };
  saveRecord_('Remixers', remixer);
  upsertSetting_(getSpreadsheet_(), 'PASHA_USER_ID', id);
  logActivity_(ownerId, 'pasha', previous ? 'update' : 'configure', id, 'ok', { permissions: ['P1', 'P6', 'P8'] });
  clearSession_(ownerId);
  notifyUserPanelChanged_(id, '✅ پنل اختصاصی Pasha فعال شد. کانال‌های متصل‌شده توسط سازنده و آرشیو ریمیکس‌ها با او به‌اشتراک گذاشته شده‌اند.');
  return sendPlatformText_(chatId, '✅ دسترسی اختصاصی Pasha ذخیره شد. از این پس همان کانال و آرشیو مشترک در پنل او در دسترس است.', ownerKeyboard_());
}

function handleDisablePashaInput_(message, session) {
  const ownerId = String(message.from.id);
  if (!isOwner_(ownerId)) return showAccessDenied_(message.chat.id);
  if (session.step !== 'confirm') return sendPlatformText_(message.chat.id, 'مرحلهٔ غیرفعال‌سازی Pasha نامشخص است.');
  const text = String(message.text || '').trim();
  const data = session.data || {};
  if (text !== '✅ تأیید غیرفعال‌سازی Pasha') return sendPlatformText_(message.chat.id, 'برای ادامه «✅ تأیید غیرفعال‌سازی Pasha» را بزنید یا /cancel کنید.');
  if (String(data.telegram_id || '') !== getPashaUserId_()) return showAccessDenied_(message.chat.id);
  const remixer = getRemixer_(data.telegram_id);
  if (!remixer) return sendPlatformText_(message.chat.id, 'حساب Pasha دیگر پیدا نشد.');
  remixer.status = 'inactive';
  remixer.permissions_json = '[]';
  saveRecord_('Remixers', remixer);
  logActivity_(ownerId, 'pasha', 'deactivate', data.telegram_id, 'ok', {});
  clearSession_(ownerId);
  notifyUserPanelChanged_(data.telegram_id, 'دسترسی پنل Pasha غیرفعال شد؛ ریمیکس‌ها و کانال مشترک حفظ شده‌اند.');
  return sendPlatformText_(message.chat.id, '✅ دسترسی پنل Pasha غیرفعال شد؛ داده‌ها و آرشیو مشترک دست‌نخورده ماندند.', ownerKeyboard_());
}

function handleOwnerAddRemixerInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId)) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};

  if (session.step === 'telegram_id') {
    if (!/^\d{1,20}$/.test(text) || /^0+$/.test(text) || !Number.isSafeInteger(Number(text))) return sendPlatformText_(chatId, 'آیدی تلگرام باید عدد مثبت و معتبر باشد.');
    if (String(text) === String(getOwnerId_())) return sendPlatformText_(chatId, 'سازندهٔ اصلی را نمی‌توان به‌عنوان ریمیکسر عادی ثبت کرد.');
    data.telegram_id = text;
    return saveSession_(userId, 'owner_add_remixer', 'display_name', data) && sendPlatformText_(chatId, 'نام نمایشی ریمیکسر را بفرستید.');
  }
  if (session.step === 'display_name') {
    if (!text) return sendPlatformText_(chatId, 'نام نمایشی نمی‌تواند خالی باشد.');
    data.display_name = text;
    saveSession_(userId, 'owner_add_remixer', 'title', data);
    return sendPlatformText_(chatId, 'عنوان یا سمت را وارد کنید (مثلاً ریمیکسر).');
  }
  if (session.step === 'title') {
    data.title = text || 'ریمیکسر';
    saveSession_(userId, 'owner_add_remixer', 'expires_days', data);
    return sendPlatformText_(chatId, 'مدت دسترسی را بر حسب روز وارد کنید، یا «⏭ رد کردن» را برای دسترسی بدون تاریخ انقضا بزنید.', sessionKeyboard_({ state: 'owner_add_remixer', step: 'expires_days' }));
  }
  if (session.step === 'expires_days') {
    if (text !== '⏭ رد کردن') {
      const days = Number(text);
      if (!isFinite(days) || days < 1 || days > 3650) return sendPlatformText_(chatId, 'عدد بین ۱ تا ۳۶۵۰ روز وارد کنید یا رد کنید.');
      data.expires_at = new Date(Date.now() + days * 86400000);
    } else {
      data.expires_at = '';
    }
    const roles = listRecords_('Roles');
    const rows = roles.map(function (role) { return [role.name]; });
    rows.push(['✍️ دسترسی سفارشی'], ['❌ لغو عملیات']);
    saveSession_(userId, 'owner_add_remixer', 'role', data);
    return sendPlatformText_(chatId, 'نقش آماده انتخاب کنید یا دسترسی سفارشی بسازید.', replyKeyboard_(rows));
  }
  if (session.step === 'role') {
    const role = listRecords_('Roles').filter(function (item) { return item.name === text; })[0];
    if (role) {
      data.permissions = parseJson_(role.permissions_json, []);
      return saveNewRemixer_(chatId, userId, data);
    }
    if (text === '✍️ دسترسی سفارشی') {
      data.permissions = [];
      saveSession_(userId, 'owner_add_remixer', 'permissions', data);
      return sendPlatformText_(chatId, 'مجوزها را با دکمه‌ها روشن/خاموش کنید و در پایان «💾 ذخیره دسترسی‌ها» را بزنید.', permissionKeyboard_(data.permissions, true));
    }
    return sendPlatformText_(chatId, 'یک نقش از فهرست یا دسترسی سفارشی را انتخاب کنید.');
  }
  if (session.step === 'permissions') {
    if (text === '💾 ذخیره دسترسی‌ها') return saveNewRemixer_(chatId, userId, data);
    const code = permissionCodeFromButton_(text);
    if (!code) return sendPlatformText_(chatId, 'از دکمه‌های دسترسی استفاده کنید.');
    data.permissions = togglePermission_(data.permissions || [], code);
    saveSession_(userId, 'owner_add_remixer', 'permissions', data);
    return sendPlatformText_(chatId, 'دسترسی‌های انتخاب‌شده: ' + data.permissions.join(', '), permissionKeyboard_(data.permissions, true));
  }
}

function saveNewRemixer_(chatId, ownerId, data) {
  const telegramId = String(data.telegram_id);
  const previous = getRemixer_(telegramId);
  const remixer = {
    telegram_id: telegramId,
    display_name: data.display_name,
    title: data.title,
    plan: 'custom',
    permissions_json: JSON.stringify(data.permissions || []),
    channel_ids_json: previous && previous.channel_ids_json ? previous.channel_ids_json : '[]',
    status: 'active',
    starts_at: new Date(),
    expires_at: data.expires_at || '',
    created_at: previous && previous.created_at ? previous.created_at : new Date(),
    created_by: String(ownerId)
  };
  saveRecord_('Remixers', remixer);
  logActivity_(ownerId, 'remixer', previous ? 'update' : 'create', telegramId, 'ok', { permissions: remixer.permissions_json });
  clearSession_(ownerId);
  notifyUserPanelChanged_(telegramId, '✅ پنل ریمیکسر شما فعال شد. دسترسی‌های این حساب: ' + (remixerPermissions_(remixer).join(', ') || 'بدون مجوز مدیریتی'));
  sendPlatformText_(chatId, '✅ ریمیکسر ' + remixer.display_name + ' فعال شد. دسترسی‌ها: ' + remixerPermissions_(remixer).join(', '), ownerKeyboard_());
}

function handlePermissionEditInput_(message, session) {
  const ownerId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(ownerId)) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};
  if (session.step === 'telegram_id') {
    const remixer = getRemixer_(text);
    if (!remixer) return sendPlatformText_(chatId, 'ریمیکسر ثبت‌شده‌ای با این آیدی پیدا نشد.');
    data.telegram_id = String(text);
    data.permissions = remixerPermissions_(remixer);
    saveSession_(ownerId, 'owner_edit_permissions', 'permissions', data);
    return sendPlatformText_(chatId, 'دسترسی‌های ' + remixer.display_name + ' را انتخاب کنید؛ P12 دسترسی کامل ریمیکسر است.', permissionKeyboard_(data.permissions, true));
  }
  if (session.step === 'permissions') {
    if (text === '💾 ذخیره دسترسی‌ها') {
      const remixer = getRemixer_(data.telegram_id);
      if (!remixer) return sendPlatformText_(chatId, 'ریمیکسر دیگر پیدا نشد.');
      remixer.permissions_json = JSON.stringify(data.permissions || []);
      saveRecord_('Remixers', remixer);
      logActivity_(ownerId, 'permissions', 'change', data.telegram_id, 'ok', { permissions: data.permissions });
      clearSession_(ownerId);
      notifyUserPanelChanged_(data.telegram_id, '✅ دسترسی‌های پنل ریمیکسر شما به‌روزرسانی شد.');
      return sendPlatformText_(chatId, '✅ دسترسی‌ها ذخیره شدند.', ownerKeyboard_());
    }
    const code = permissionCodeFromButton_(text);
    if (!code) return sendPlatformText_(chatId, 'از دکمه‌های دسترسی استفاده کنید.');
    data.permissions = togglePermission_(data.permissions || [], code);
    saveSession_(ownerId, 'owner_edit_permissions', 'permissions', data);
    return sendPlatformText_(chatId, 'انتخاب فعلی: ' + data.permissions.join(', '), permissionKeyboard_(data.permissions, true));
  }
}

function permissionCodeFromButton_(text) {
  const match = String(text || '').match(/\b(P(?:1[0-2]|[1-9]))\b/);
  return match ? match[1] : '';
}

function togglePermission_(current, code) {
  let selected = (current || []).filter(function (item) { return item !== 'P12'; });
  if (code === 'P12') return current && current.indexOf('P12') !== -1 ? [] : ['P12'];
  if (selected.indexOf(code) !== -1) selected = selected.filter(function (item) { return item !== code; });
  else selected.push(code);
  return selected.sort();
}

function handleDisableRemixerInput_(message, session) {
  const ownerId = String(message.from.id);
  if (!isOwner_(ownerId)) return showAccessDenied_(message.chat.id);
  const text = String(message.text || '').trim();
  const data = session.data || {};
  if (session.step === 'telegram_id') {
    if (!/^\d{1,20}$/.test(text) || text === String(getOwnerId_())) return sendPlatformText_(message.chat.id, 'آیدی عددی ریمیکسر معتبر نیست.');
    const remixer = getRemixer_(text);
    if (!remixer) return sendPlatformText_(message.chat.id, 'ریمیکسر پیدا نشد. آیدی عددی را بررسی کنید.');
    data.telegram_id = text;
    data.display_name = remixer.display_name || text;
    saveSession_(ownerId, 'owner_disable_remixer', 'confirm', data);
    return sendPlatformText_(message.chat.id, 'ریمیکسر «' + data.display_name + '» غیرفعال شود؟ دسترسی و مجوزهایش برداشته می‌شود، اما سوابق و کانال‌ها حذف نخواهند شد.', replyKeyboard_([
      ['✅ تأیید غیرفعال‌سازی'], ['❌ لغو عملیات']
    ]));
  }
  if (session.step === 'confirm') {
    if (text !== '✅ تأیید غیرفعال‌سازی') return sendPlatformText_(message.chat.id, 'برای ادامه «✅ تأیید غیرفعال‌سازی» را بزنید یا /cancel کنید.');
    const remixer = getRemixer_(data.telegram_id);
    if (!remixer) return sendPlatformText_(message.chat.id, 'ریمیکسر دیگر پیدا نشد.');
    remixer.status = 'inactive';
    remixer.permissions_json = '[]';
    saveRecord_('Remixers', remixer);
    logActivity_(ownerId, 'remixer', 'deactivate', data.telegram_id, 'ok', {});
    clearSession_(ownerId);
    notifyUserPanelChanged_(data.telegram_id, 'دسترسی پنل ریمیکسر شما غیرفعال شد؛ پنل کاربران همچنان در دسترس است.');
    return sendPlatformText_(message.chat.id, 'دسترسی ریمیکسر غیرفعال شد؛ کانال‌ها و سوابق محتوا حفظ شدند.', ownerKeyboard_());
  }
}

function handleSetUserStatusInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId)) return showAccessDenied_(message.chat.id);
  const text = String(message.text || '').trim();
  const data = session.data || {};
  if (session.step === 'telegram_id') {
    if (!/^\d{1,20}$/.test(text) || text === String(getOwnerId_())) return sendPlatformText_(message.chat.id, 'آیدی عددی کاربر معتبر نیست یا به مالک اشاره می‌کند.');
    const user = getRecord_('Users', text);
    if (!user) return sendPlatformText_(message.chat.id, 'کاربر در ربات ثبت نشده است.');
    data.telegram_id = text;
    data.display_name = [user.first_name, user.last_name].filter(Boolean).join(' ') || text;
    saveSession_(actorId, 'set_user_status', 'confirm', data);
    const action = data.status === 'blocked' ? 'مسدود' : 'فعال';
    return sendPlatformText_(message.chat.id, 'وضعیت کاربر «' + data.display_name + '» به «' + action + '» تغییر کند؟', replyKeyboard_([
      ['✅ تأیید تغییر وضعیت'], ['❌ لغو عملیات']
    ]));
  }
  if (session.step === 'confirm') {
    if (text !== '✅ تأیید تغییر وضعیت') return sendPlatformText_(message.chat.id, 'برای ادامه «✅ تأیید تغییر وضعیت» را بزنید یا /cancel کنید.');
    if (String(data.telegram_id) === String(getOwnerId_())) return showAccessDenied_(message.chat.id);
    const user = getRecord_('Users', data.telegram_id);
    if (!user) return sendPlatformText_(message.chat.id, 'کاربر دیگر در سامانه پیدا نشد.');
    user.status = data.status;
    saveRecord_('Users', user);
    CacheService.getScriptCache().remove(userCacheKey_(data.telegram_id));
    logActivity_(actorId, 'user', data.status === 'blocked' ? 'block' : 'unblock', data.telegram_id, 'ok', {});
    clearSession_(actorId);
    return sendPlatformText_(message.chat.id, 'وضعیت کاربر به ' + user.status + ' تغییر کرد.', ownerKeyboard_());
  }
}

function handleOwnerSettingInput_(message, session) {
  const ownerId = String(message.from.id);
  if (!isOwner_(ownerId)) return showAccessDenied_(message.chat.id);
  const key = session.data && session.data.setting_key;
  const allowed = ['VIP_PAYMENT_INFO', 'BOT_WELCOME', 'PUBLIC_CHANNELS_TEXT'];
  if (allowed.indexOf(key) === -1) return showAccessDenied_(message.chat.id);
  const value = String(message.text || '').trim();
  if (value.length > 3500) return sendPlatformText_(message.chat.id, 'متن تنظیمات بیش از حد طولانی است؛ حداکثر ۳۵۰۰ نویسه بفرستید.');
  upsertSetting_(getSpreadsheet_(), key, value);
  logActivity_(ownerId, 'settings', 'update', key, 'ok', {});
  clearSession_(ownerId);
  sendPlatformText_(message.chat.id, '✅ تنظیم ذخیره شد.', ownerKeyboard_());
}

function handleCreateRoleInput_(message, session) {
  const ownerId = String(message.from.id);
  if (!isOwner_(ownerId)) return showAccessDenied_(message.chat.id);
  const data = session.data || { permissions: [] };
  const text = String(message.text || '').trim();
  if (session.step === 'name') {
    if (!text) return sendPlatformText_(message.chat.id, 'نام نقش خالی است.');
    data.name = text;
    saveSession_(ownerId, 'owner_create_role', 'permissions', data);
    return sendPlatformText_(message.chat.id, 'مجوزهای نقش را انتخاب و ذخیره کنید.', permissionKeyboard_(data.permissions, true));
  }
  if (session.step === 'permissions') {
    if (text === '💾 ذخیره دسترسی‌ها') {
      const roleId = 'role_' + newId_();
      appendRecord_('Roles', {
        role_id: roleId,
        name: data.name,
        permissions_json: JSON.stringify(data.permissions || []),
        created_at: new Date(),
        created_by: ownerId
      });
      logActivity_(ownerId, 'role', 'create', roleId, 'ok', { name: data.name, permissions: data.permissions });
      clearSession_(ownerId);
      return sendPlatformText_(message.chat.id, '✅ نقش «' + data.name + '» ساخته شد.', ownerKeyboard_());
    }
    const code = permissionCodeFromButton_(text);
    if (!code) return sendPlatformText_(message.chat.id, 'از دکمه‌های دسترسی استفاده کنید.');
    data.permissions = togglePermission_(data.permissions || [], code);
    saveSession_(ownerId, 'owner_create_role', 'permissions', data);
    return sendPlatformText_(message.chat.id, 'انتخاب فعلی: ' + data.permissions.join(', '), permissionKeyboard_(data.permissions, true));
  }
}

function handleSearchInput_(message, session) {
  const userId = String(message.from.id);
  const query = String(message.text || '').trim().toLowerCase();
  if (query.length < 2) return sendPlatformText_(message.chat.id, 'برای جست‌وجو حداقل دو نویسه وارد کنید.');
  const results = listRecords_('Remixes').filter(function (remix) {
    if (remix.status !== 'published') return false;
    const artistTags = parseArtistNames_(remix.artist).map(artistHashtag_).join(' ');
    const haystack = [remix.title, remix.artist, artistTags, remix.remixer_name, remix.hashtags].join(' ').toLowerCase();
    return haystack.indexOf(query) !== -1;
  }).slice(0, 12);
  if (!results.length) {
    clearSession_(userId);
    return sendPlatformText_(message.chat.id, 'نتیجه‌ای پیدا نشد.', userKeyboard_(userId));
  }
  saveSession_(userId, 'browse', 'select', { remix_ids: results.map(function (r) { return String(r.remix_id); }) });
  const rows = results.map(function (r, index) { return ['🎵 ' + (index + 1) + '. ' + truncateText_(r.title, 32)]; });
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(message.chat.id, 'نتایج جست‌وجو:', replyKeyboard_(rows));
}

function startSearch_(chatId, userId) {
  saveSession_(userId, 'search_remix', 'query', {});
  sendPlatformText_(chatId, 'نام موزیک، آرتیست، ریمیکسر یا هشتگ را وارد کنید.');
}

function showMyDownloads_(chatId, userId) {
  const rows = listRecords_('Downloads').filter(function (item) { return String(item.user_id) === String(userId); }).slice(-20).reverse();
  if (!rows.length) return sendPlatformText_(chatId, 'هنوز دانلودی ثبت نشده است.', userKeyboard_(userId));
  const lines = rows.map(function (item) {
    const remix = getRecord_('Remixes', String(item.remix_id));
    return '• ' + (remix ? remix.title : item.remix_id) + ' — ' + timeAgo_(item.requested_at);
  });
  sendPlatformText_(chatId, lines.join('\n'), userKeyboard_(userId));
}

function showMyAccount_(chatId, userId) {
  const user = getRecord_('Users', String(userId));
  const vip = getUserVipSubscription_(userId);
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : '';
  sendPlatformText_(chatId, [
    '👤 حساب کاربری',
    'نام: ' + (name || 'ثبت نشده'),
    'شناسه: ' + userId,
    'وضعیت: ' + (user ? user.status : 'فعال'),
    vip ? 'VIP تا: ' + asDate_(vip.expires_at).toLocaleDateString() : 'وضعیت VIP: عادی'
  ].join('\n'), userKeyboard_(userId));
}

function showPublicChannels_(chatId, userId) {
  const text = getSetting_('PUBLIC_CHANNELS_TEXT');
  sendPlatformText_(chatId, text || 'کانال عمومی هنوز تنظیم نشده است.', userKeyboard_(userId));
}

function skipSessionStep_(message, userId) {
  const session = getCurrentSession_(userId);
  if (!session) return showMainMenu_(message.chat.id, userId, false);
  if (session.state === 'upload_remix') return handleUploadSession_(message, session);
  if (session.state === 'add_channel') return handleAddChannelInput_(message, session);
  sendPlatformText_(message.chat.id, 'در این مرحله امکان رد کردن نیست.');
}

function confirmSessionAction_(chatId, userId) {
  const session = getCurrentSession_(userId);
  if (!session) return showMainMenu_(chatId, userId, false);
  if (session.state === 'upload_remix' && session.step === 'confirm') return publishRemix_(chatId, userId, session.data.remix_id);
  sendPlatformText_(chatId, 'عملیاتی برای تأیید وجود ندارد.');
}

function editCurrentSession_(chatId, userId) {
  const session = getCurrentSession_(userId);
  if (session && session.state === 'upload_remix') {
    const data = session.data || {};
    return sendPlatformText_(chatId, 'برای ویرایش نام موزیک را دوباره وارد کنید.');
  }
  sendPlatformText_(chatId, 'عملیاتی برای ویرایش وجود ندارد.');
}


const BROADCAST_BATCH_SIZE_ = 100;
const BROADCAST_CHECKPOINT_INTERVAL_ = 10;
const BROADCAST_MAX_RUNTIME_MS_ = 4 * 60 * 1000;
const BROADCAST_SLEEP_MS_ = 100;

function enqueueForwardJob_(createdBy, ownerId, channelId, messageId, remixId, demoMessageId) {
  appendRecord_('BroadcastQueue', {
    job_id: newId_(), owner_id: String(ownerId), created_by: String(createdBy), kind: 'forward',
    text: '', file_id: '', channel_id: String(channelId),
    message_id: String(messageId), remix_id: String(remixId),
    target_group: 'all', status: 'queued', cursor: 0,
    success_count: 0, failure_count: 0,
    created_at: new Date(), updated_at: new Date(), demo_message_id: String(demoMessageId || '')
  });
}

function startBroadcast_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P7')) return showAccessDenied_(chatId);
  saveSession_(userId, 'broadcast_create', 'content', {});
  sendPlatformText_(chatId, 'متن پیام یا یک فایل تصویری/ویدیویی/صوتی را برای کمپین بفرستید. فقط کاربران فعال ربات در محدودهٔ دسترسی شما مخاطب هستند.');
}

function handleBroadcastInput_(message, session) {
  const ownerId = String(message.from.id);
  if (!isOwner_(ownerId) && !hasPermission_(ownerId, 'P7')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || message.caption || '').trim();
  if (session.step === 'content') {
    const media = message.photo && message.photo.length ? { kind: 'photo', id: message.photo[message.photo.length - 1].file_id } :
      (message.video ? { kind: 'video', id: message.video.file_id } :
      (message.audio ? { kind: 'audio', id: message.audio.file_id } :
      (message.document ? { kind: 'document', id: message.document.file_id } : null)));
    if (!text && !media) return sendPlatformText_(message.chat.id, 'متن یا فایل قابل ارسال لازم است.');
    if (text.length > (media ? 900 : 4000)) return sendPlatformText_(message.chat.id, 'متن پیام بیش از حد طولانی است.');
    data.text = text;
    data.kind = media ? media.kind : 'text';
    data.file_id = media ? media.id : '';
    saveSession_(ownerId, 'broadcast_create', 'target', data);
    return sendPlatformText_(message.chat.id, 'مخاطبان را انتخاب کنید.', replyKeyboard_([
      ['همهٔ کاربران', 'فقط VIP'],
      ['کاربران رایگان', '🏠 منوی اصلی']
    ]));
  }
  if (session.step === 'target') {
    const groups = { 'همهٔ کاربران': 'all', 'فقط VIP': 'vip', 'کاربران رایگان': 'free' };
    if (!groups[text]) return sendPlatformText_(message.chat.id, 'یک گروه از گزینه‌ها انتخاب کنید.');
    data.target_group = groups[text];
    saveSession_(ownerId, 'broadcast_create', 'confirm', data);
    const contentPreview = data.text || (data.kind === 'photo' ? '[تصویر]' : data.kind === 'video' ? '[ویدیو]' : data.kind === 'audio' ? '[صوت]' : '[فایل]');
    return sendPlatformText_(message.chat.id, 'پیش‌نمایش پیام:\n\n' + contentPreview + '\n\nگروه: ' + text + '\nارسال در صف قرار بگیرد؟', replyKeyboard_([
      ['✅ ساخت کمپین'], ['❌ لغو عملیات']
    ]));
  }
  if (session.step === 'confirm') {
    if (text !== '✅ ساخت کمپین') return sendPlatformText_(message.chat.id, 'برای ساخت کمپین «✅ ساخت کمپین» را بزنید یا /cancel کنید.');
    const job = {
      job_id: newId_(), owner_id: ownerId, created_by: ownerId,
      kind: data.kind || 'text', text: data.text || '',
      file_id: data.file_id || '', channel_id: '', message_id: '', remix_id: '',
      target_group: data.target_group, status: 'queued', cursor: 0,
      success_count: 0, failure_count: 0,
      created_at: new Date(), updated_at: new Date()
    };
    appendRecord_('BroadcastQueue', job);
    logActivity_(ownerId, 'broadcast', 'queue', job.job_id, 'ok', { target_group: job.target_group, kind: job.kind });
    clearSession_(ownerId);
    return sendPlatformText_(message.chat.id, '✅ کمپین در صف قرار گرفت. ارسال مرحله‌ای انجام می‌شود و وضعیت از «📋 وضعیت پیام‌ها» قابل مشاهده است.', isOwner_(ownerId) ? ownerKeyboard_() : remixerKeyboard_(ownerId));
  }
}

function forwardChannelMessageTo_(job, chatId, messageId, markup) {
  const forwarded = telegramRequest_('forwardMessage', {
    chat_id: chatId,
    from_chat_id: job.channel_id,
    message_id: Number(messageId)
  });
  if (!markup || !Array.isArray(markup.inline_keyboard) || !markup.inline_keyboard.length) return forwarded;
  if (!forwarded || !forwarded.message_id) throw new Error('فوروارد پیام برای افزودن دکمه شناسهٔ پیام برنگرداند.');

  try {
    telegramRequest_('editMessageReplyMarkup', {
      chat_id: chatId,
      message_id: Number(forwarded.message_id),
      reply_markup: markup
    });
  } catch (ignored) {
    // forwardMessage cannot accept reply_markup. Try editing the bot-sent forward;
    // if Telegram rejects that, keep the genuine forward and reply with a button.
    telegramRequest_('sendMessage', {
      chat_id: chatId,
      text: '⬇️ دریافت موزیک کامل',
      reply_parameters: { message_id: Number(forwarded.message_id) },
      reply_markup: markup
    });
  }
  return forwarded;
}

function broadcastMessageTo_(job, chatId, forwardMarkup) {
  if (job.kind === 'forward') {
    const demoId = String(job.demo_message_id || '');
    if (demoId && demoId !== String(job.message_id)) {
      forwardChannelMessageTo_(job, chatId, job.message_id, null);
      return forwardChannelMessageTo_(job, chatId, demoId, forwardMarkup);
    }
    return forwardChannelMessageTo_(job, chatId, job.message_id, forwardMarkup);
  }
  const payload = { chat_id: chatId };
  if (job.text) payload.caption = job.text;
  if (job.kind === 'photo') payload.photo = job.file_id;
  else if (job.kind === 'video') payload.video = job.file_id;
  else if (job.kind === 'audio') payload.audio = job.file_id;
  else if (job.kind === 'document') payload.document = job.file_id;
  else {
    payload.text = job.text;
    delete payload.caption;
    return telegramRequest_('sendMessage', payload);
  }
  const method = job.kind === 'photo' ? 'sendPhoto' : job.kind === 'video' ? 'sendVideo' : job.kind === 'audio' ? 'sendAudio' : 'sendDocument';
  return telegramRequest_(method, payload);
}

function runBroadcastQueue_() {
  // UserLock serializes workers without blocking the webhook's short ScriptLock claim.
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    const jobs = listRecords_('BroadcastQueue').filter(function (job) {
      return job.status === 'queued' || job.status === 'processing';
    });
    if (!jobs.length) return;
    const users = listRecords_('Users'); // append-only row order keeps the cursor stable between runs.
    const job = jobs[0];
    const jobOwnerId = String(job.owner_id || '');
    const createdBy = String(job.created_by || job.owner_id || '');
    const forwardRemix = job.kind === 'forward' ? getRecord_('Remixes', String(job.remix_id)) : null;
    const creatorAuthorized = job.kind === 'forward'
      ? Boolean(forwardRemix && String(forwardRemix.owner_id) === jobOwnerId && canManageRemix_(createdBy, forwardRemix))
      : Boolean(isOwner_(createdBy) && jobOwnerId === String(getOwnerId_()));
    if (!creatorAuthorized) {
      job.status = 'failed';
      job.updated_at = new Date();
      saveRecord_('BroadcastQueue', job);
      logActivity_('system', 'broadcast', 'permission_expired', job.job_id, 'failed', {
        owner_id: jobOwnerId, created_by: createdBy, kind: job.kind
      });
      return;
    }
    const audience = tenantAudienceUserIds_(String(job.owner_id));
    const activeVipIds = job.target_group === 'all' ? {} : activeVipUserIds_(String(job.owner_id));
    let forwardMarkup = null;
    if (job.kind === 'forward') {
      const remix = getRecord_('Remixes', String(job.remix_id));
      const bot = telegramRequest_('getMe', {});
      const validForward = remix && remix.status === 'published'
        && String(remix.owner_id) === jobOwnerId
        && String(remix.channel_id) === String(job.channel_id)
        && String(remix.channel_message_id) === String(job.message_id)
        && (!job.demo_message_id || String(remix.demo_message_id || '') === String(job.demo_message_id));
      if (!validForward || !bot.username) {
        job.status = 'failed';
        job.updated_at = new Date();
        saveRecord_('BroadcastQueue', job);
        logActivity_(job.owner_id, 'broadcast', 'invalid_forward_job', job.job_id, 'failed', {});
        return;
      }
      forwardMarkup = { inline_keyboard: remixInlineKeyboard_(remix, bot.username) };
    }
    const savedCursor = Number(job.cursor || 0);
    let cursor = isFinite(savedCursor) ? Math.max(0, Math.floor(savedCursor)) : 0;
    const stop = Math.min(users.length, cursor + BROADCAST_BATCH_SIZE_);
    const workerStartedAt = Date.now();
    let checkpointCursor = cursor;
    job.status = 'processing';
    for (; cursor < stop; cursor += 1) {
      if (Date.now() - workerStartedAt >= BROADCAST_MAX_RUNTIME_MS_) break;
      const user = users[cursor];
      const recipientId = String(user.telegram_id);
      const eligible = user.status === 'active' && audience[recipientId] &&
        (job.target_group !== 'vip' || activeVipIds[recipientId] === true) &&
        (job.target_group !== 'free' || activeVipIds[recipientId] !== true);
      if (eligible) {
        try {
          broadcastMessageTo_(job, Number(recipientId), forwardMarkup);
          job.success_count = Number(job.success_count || 0) + 1;
        } catch (error) {
          job.failure_count = Number(job.failure_count || 0) + 1;
          const errorText = safeErrorMessage_(error).toLowerCase();
          if (errorText.indexOf('bot was blocked') !== -1 || errorText.indexOf('user is deactivated') !== -1) {
            const record = getRecord_('Users', recipientId);
            if (record) {
              record.status = 'blocked';
              saveRecord_('Users', record);
              CacheService.getScriptCache().remove(userCacheKey_(recipientId));
              logActivity_('system', 'user', 'blocked_after_delivery_error', recipientId, 'ok', { job_id: job.job_id });
            }
          }
        }
        Utilities.sleep(BROADCAST_SLEEP_MS_);
      }
      if (cursor + 1 - checkpointCursor >= BROADCAST_CHECKPOINT_INTERVAL_) {
        // Telegram sends cannot be made exactly-once. Periodic checkpoints bound a
        // hard-crash retry window while avoiding one Sheets write per recipient.
        job.cursor = cursor + 1;
        job.updated_at = new Date();
        saveRecord_('BroadcastQueue', job);
        checkpointCursor = cursor + 1;
      }
    }
    job.cursor = cursor;
    job.updated_at = new Date();
    if (cursor >= users.length) job.status = 'completed';
    saveRecord_('BroadcastQueue', job);
    if (job.status === 'completed') {
      logActivity_(job.owner_id, 'broadcast', 'complete', job.job_id, 'ok', {
        success: job.success_count, failure: job.failure_count
      });
    }
  } finally {
    lock.releaseLock();
  }
}

function activeVipUserIds_(tenantId) {
  const now = Date.now();
  const tenant = String(tenantId || getOwnerId_() || '');
  const superOwner = String(getOwnerId_() || '');
  const includeAllTenants = tenant === superOwner;
  const active = {};
  const planOwners = {};
  listRecords_('VIPPlans').forEach(function (plan) {
    planOwners[String(plan.plan_id)] = String(plan.owner_id || superOwner);
  });
  listRecords_('VIPSubscriptions').forEach(function (subscription) {
    const starts = asDate_(subscription.starts_at);
    const expires = asDate_(subscription.expires_at);
    const subscriptionOwner = String(subscription.owner_id || planOwners[String(subscription.plan_id)] || superOwner);
    const inScope = includeAllTenants || subscriptionOwner === tenant || subscriptionOwner === superOwner;
    if (inScope && subscription.status === 'active' && (!starts || starts.getTime() <= now) && expires && expires.getTime() > now) {
      active[String(subscription.user_id)] = true;
    }
  });
  return active;
}

function runPublishQueue_() {
  // Keep long Telegram publishes out of the ScriptLock used for webhook dedupe.
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    const due = listRecords_('PublishQueue').filter(function (job) {
      const scheduled = asDate_(job.scheduled_at);
      return job.status === 'queued' && scheduled && scheduled.getTime() <= Date.now();
    }).slice(0, 2);
    due.forEach(function (job) {
      const remix = getRecord_('Remixes', String(job.remix_id));
      if (!remix || remix.status !== 'scheduled') {
        job.status = 'cancelled';
        saveRecord_('PublishQueue', job);
        return;
      }
      const ownerId = String(remix.owner_id);
      const createdBy = String(job.created_by || ownerId);
      if (!canManageRemix_(createdBy, remix)) {
        job.status = 'failed';
        saveRecord_('PublishQueue', job);
        logActivity_('system', 'publish_queue', 'permission_expired', job.job_id, 'failed', {
          owner_id: ownerId, created_by: createdBy
        });
        return;
      }
      publishRemix_(Number(createdBy), createdBy, remix.remix_id);
      const current = getRecord_('Remixes', String(remix.remix_id));
      job.status = current && current.status === 'published' ? 'completed' : 'failed';
      saveRecord_('PublishQueue', job);
      if (job.status === 'failed') logActivity_('system', 'publish_queue', 'publish_failed', job.job_id, 'failed', { remix_id: remix.remix_id });
    });
  } finally {
    lock.releaseLock();
  }
}

function runNotificationWorker_() {
  const now = Date.now();
  listRecords_('VIPSubscriptions').forEach(function (subscription) {
    if (subscription.status !== 'active') return;
    const expires = asDate_(subscription.expires_at);
    if (expires && expires.getTime() <= now) {
      subscription.status = 'expired';
      saveRecord_('VIPSubscriptions', subscription);
      try { sendPlatformText_(Number(subscription.user_id), 'اشتراک VIP شما به پایان رسیده است.', userKeyboard_(subscription.user_id)); } catch (error) { logError_('vip_expiry_notice', error, ''); }
      logActivity_('system', 'vip', 'expire', subscription.subscription_id, 'ok', {});
    }
  });

  listRecords_('Remixers').forEach(function (remixer) {
    if (remixer.status !== 'active') return;
    const expires = asDate_(remixer.expires_at);
    if (expires && expires.getTime() <= now) {
      remixer.status = 'inactive';
      remixer.permissions_json = '[]';
      saveRecord_('Remixers', remixer);
      logActivity_('system', 'remixer', 'expire', remixer.telegram_id, 'ok', {});
    }
  });
}

function showBroadcastStatus_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P7')) return showAccessDenied_(chatId);
  const jobs = listRecords_('BroadcastQueue').filter(function (job) {
    return isOwner_(userId) || String(job.owner_id) === String(userId);
  }).slice(-20).reverse();
  const text = jobs.length ? jobs.map(function (job) {
    return '• ' + job.job_id + ' — ' + job.status + ' — موفق: ' + job.success_count + ' — ناموفق: ' + job.failure_count;
  }).join('\n') : 'کمپینی ثبت نشده است.';
  sendPlatformText_(chatId, text, isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}


const MAX_ARTISTS_PER_REMIX_ = 8;
const MAX_ARTIST_NAME_LENGTH_ = 60;
const MAX_ADDITIONAL_POST_LINKS_ = 8;
const MAX_ARTIST_SUGGESTIONS_ = 20;
const PUBLIC_ARTIST_PAGE_SIZE_ = 20;
const DELETE_REMIX_PAGE_SIZE_ = 10;

function normalizeArtistName_(name) {
  return String(name || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function parseArtistNames_(value) {
  const input = Array.isArray(value) ? value : String(value || '').replace(/\r/g, '').split('\n');
  const names = [];
  const seen = Object.create(null);
  input.forEach(function (item) {
    const name = String(item || '').trim().replace(/\s+/g, ' ');
    const key = normalizeArtistName_(name);
    if (!name || !key || seen[key]) return;
    seen[key] = true;
    names.push(name);
  });
  return names;
}

function artistHashtag_(name) {
  const safe = String(name || '').normalize('NFKC').trim().replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_]/gu, '').replace(/_+/g, '_').replace(/^_+|_+$/g, '')
    .slice(0, MAX_ARTIST_NAME_LENGTH_);
  return safe ? '#' + safe : '';
}

function rememberArtistNames_(ownerId, actorId, values) {
  const tenantId = String(ownerId || '');
  if (!tenantId) return;
  let rows;
  try {
    rows = listRecords_('Artists');
  } catch (error) {
    logError_('rememberArtistNames_', error, '');
    return;
  }
  const byName = Object.create(null);
  rows.filter(function (row) { return String(row.owner_id) === tenantId; }).forEach(function (row) {
    byName[normalizeArtistName_(row.normalized_name || row.name)] = row;
  });
  parseArtistNames_(values).forEach(function (name) {
    const key = normalizeArtistName_(name);
    const existing = byName[key];
    if (existing) {
      existing.updated_at = new Date();
      saveRecord_('Artists', existing);
      return;
    }
    const artist = {
      artist_id: newId_(), owner_id: tenantId, name: name, normalized_name: key,
      created_by: String(actorId || ''), created_at: new Date(), updated_at: new Date()
    };
    appendRecord_('Artists', artist);
    byName[key] = artist;
  });
}

function knownArtistNames_(ownerId, actorId) {
  const tenantId = String(ownerId || actorId || '');
  const seen = Object.create(null);
  const names = [];
  const add = function (name) {
    const normalized = normalizeArtistName_(name);
    if (!name || !normalized || seen[normalized]) return;
    seen[normalized] = true;
    names.push(String(name));
  };
  try {
    listRecords_('Artists').filter(function (row) {
      return String(row.owner_id) === tenantId;
    }).sort(function (a, b) {
      const aTime = asDate_(a.updated_at || a.created_at);
      const bTime = asDate_(b.updated_at || b.created_at);
      return (bTime ? bTime.getTime() : 0) - (aTime ? aTime.getTime() : 0);
    }).forEach(function (row) { add(row.name); });
  } catch (ignored) {
    // Older spreadsheets without the Artists tab can still recover suggestions from Remixes.
  }
  listRecords_('Remixes').filter(function (remix) {
    return String(remix.owner_id) === tenantId && remix.status !== 'deleted';
  }).slice().reverse().forEach(function (remix) {
    parseArtistNames_(remix.artist).forEach(add);
  });
  return names.slice(0, MAX_ARTIST_SUGGESTIONS_);
}

function artistSelectionKeyboard_(data) {
  const choices = data && data.artist_choices || [];
  const selected = Object.create(null);
  parseArtistNames_(data && data.artist_selected || []).forEach(function (name) {
    selected[normalizeArtistName_(name)] = true;
  });
  const rows = choices.slice(0, MAX_ARTIST_SUGGESTIONS_).map(function (name, index) {
    const mark = selected[normalizeArtistName_(name)] ? '✅ ' : '▫️ ';
    return [mark + (index + 1) + '. ' + truncateText_(name, 42)];
  });
  rows.push(['✍️ افزودن دستی']);
  rows.push(['🧹 پاک‌کردن انتخاب‌ها', '✅ ادامه']);
  rows.push(['❌ لغو عملیات']);
  return replyKeyboard_(rows);
}

function promptArtistSelection_(chatId, userId, data, notice) {
  const known = knownArtistNames_(String(data.owner_id || userId), userId);
  data.artist_choices = parseArtistNames_(known.concat(data.artist_choices || [])).slice(0, MAX_ARTIST_SUGGESTIONS_);
  data.artist_selected = parseArtistNames_(data.artist_selected || data.artist || '');
  saveSession_(userId, 'upload_remix', 'artist', data);
  const prompt = notice || 'نام هر آرتیست را در یک خط جداگانه وارد کنید؛ می‌توانید از فهرست قبلی انتخاب کنید و با «✍️ افزودن دستی» نام‌های جدید را هم اضافه کنید.';
  sendPlatformText_(chatId, prompt, artistSelectionKeyboard_(data));
}

function artistSelectionError_(names) {
  if (!names || !names.length) return 'حداقل یک آرتیست انتخاب یا وارد کنید.';
  if (names.length > MAX_ARTISTS_PER_REMIX_) return 'حداکثر ' + MAX_ARTISTS_PER_REMIX_ + ' آرتیست برای هر ریمیکس مجاز است.';
  if (names.some(function (name) { return name.length > MAX_ARTIST_NAME_LENGTH_; })) {
    return 'نام هر آرتیست حداکثر ' + MAX_ARTIST_NAME_LENGTH_ + ' نویسه باشد.';
  }
  return '';
}

function appendUploadArtists_(chatId, userId, data, additions) {
  const selected = parseArtistNames_((data.artist_selected || []).concat(additions || []));
  const error = artistSelectionError_(selected);
  if (error) return sendPlatformText_(chatId, error, artistSelectionKeyboard_(data));
  data.artist_selected = selected;
  rememberArtistNames_(data.owner_id || userId, userId, additions);
  const recent = knownArtistNames_(String(data.owner_id || userId), userId);
  data.artist_choices = parseArtistNames_(recent.concat(data.artist_choices || [])).slice(0, MAX_ARTIST_SUGGESTIONS_);
  saveSession_(userId, 'upload_remix', 'artist', data);
  return sendPlatformText_(chatId, '✅ آرتیست‌ها به انتخاب اضافه شدند:\n' + selected.join('\n') + '\n\nبرای ادامه «✅ ادامه» را بزنید یا مورد دیگری انتخاب/وارد کنید.', artistSelectionKeyboard_(data));
}

function isSafeHttpsUrl_(value) {
  const url = String(value || '').trim();
  return /^https:\/\/[^\s<>]+$/i.test(url);
}

function linkHostLabel_(url) {
  const host = String(url || '').replace(/^https:\/\/(?:www\.)?/i, '').split(/[/?#]/)[0].toLowerCase();
  if (!host) return 'لینک';
  if (host === 'youtu.be' || host === 'youtube.com' || /\.youtube\.com$/.test(host)) return 'YouTube';
  if (host === 'soundcloud.com' || /\.soundcloud\.com$/.test(host)) return 'SoundCloud';
  if (host === 'instagram.com' || /\.instagram\.com$/.test(host)) return 'Instagram';
  if (host === 'spotify.com' || /\.spotify\.com$/.test(host)) return 'Spotify';
  return host;
}

function parsePostLinkInput_(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
  if (lines.length > MAX_ADDITIONAL_POST_LINKS_) return null;
  const links = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const separator = line.indexOf('|');
    const label = separator >= 0 ? line.slice(0, separator).trim() : '';
    const url = (separator >= 0 ? line.slice(separator + 1) : line).trim();
    if (!isSafeHttpsUrl_(url)) return null;
    links.push({ label: truncateText_(label || linkHostLabel_(url), 32), url: url });
  }
  return links;
}

function normalizePostLink_(value, fallbackLabel) {
  if (value && typeof value === 'object') {
    return isSafeHttpsUrl_(value.url) ? { label: truncateText_(value.label || fallbackLabel || linkHostLabel_(value.url), 32), url: String(value.url).trim() } : null;
  }
  const parsed = parsePostLinkInput_(value);
  return parsed && parsed.length ? { label: truncateText_(parsed[0].label || fallbackLabel || linkHostLabel_(parsed[0].url), 32), url: parsed[0].url } : null;
}

function normalizeTelegramProfileLink_(value) {
  const text = String(value || '').trim();
  const handle = text.match(/^@([A-Za-z0-9_]{5,32})$/);
  if (handle) return { label: 'Telegram', url: 'https://t.me/' + handle[1] };
  const link = text.match(/^https:\/\/t\.me\/([A-Za-z0-9_]{5,32})\/?$/i);
  return link ? { label: 'Telegram', url: 'https://t.me/' + link[1] } : null;
}

function startAddChannel_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P2')) return showAccessDenied_(chatId);
  saveSession_(userId, 'add_channel', 'channel_id', {});
  sendPlatformText_(chatId, 'شناسهٔ عددی کانال یا username عمومی مثل @my_channel را بفرستید. ربات باید از قبل مدیر کانال و مجاز به ارسال پیام باشد.', sessionKeyboard_({ state: 'add_channel', step: 'channel_id' }));
}

function handleAddChannelInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P2')) return showAccessDenied_(chatId);
  const data = session.data || {};
  const value = String(message.text || '').trim();
  if (session.step === 'channel_id') {
    if (!value) return sendPlatformText_(chatId, 'شناسه یا username کانال را به‌صورت متن بفرستید.');
    try {
      const result = checkBotChannelAdmin_(value);
      data.channel_id = String(result.chat.id);
      data.telegram_title = result.chat.title || '';
      data.username = result.chat.username || '';
      saveSession_(userId, 'add_channel', 'display_name', data);
      return sendPlatformText_(chatId, '✅ دسترسی ارسال بررسی شد. نام نمایشی دلخواه برای این کانال را بفرستید یا «⏭ رد کردن» بزنید.', sessionKeyboard_({ state: 'add_channel', step: 'display_name' }));
    } catch (error) {
      return sendPlatformText_(chatId, 'اتصال ناموفق بود: ' + safeErrorMessage_(error) + '\nمطمئن شوید ربات مدیر کانال است و مجوز ارسال پیام دارد.');
    }
  }
  if (session.step === 'display_name') {
    data.display_name = value === '⏭ رد کردن' || !value ? data.telegram_title : value;
    saveSession_(userId, 'add_channel', 'description', data);
    return sendPlatformText_(chatId, 'توضیح کانال را بفرستید یا رد کنید.', sessionKeyboard_({ state: 'add_channel', step: 'description' }));
  }
  if (session.step === 'confirm_pasha_share') {
    if (!isOwner_(userId)) return showAccessDenied_(chatId);
    if (value === '❌ لغو عملیات') {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'اشتراک کانال لغو شد.', ownerKeyboard_());
    }
    if (value !== '✅ اشتراک با آرشیو Pasha') {
      return sendPlatformText_(chatId, 'برای تأیید اشتراک کانال با آرشیو Pasha دکمهٔ تأیید را بزنید یا لغو کنید.', replyKeyboard_([
        ['✅ اشتراک با آرشیو Pasha'], ['❌ لغو عملیات']
      ]));
    }
    const pashaId = getPashaUserId_();
    const pasha = pashaId ? getRemixer_(pashaId) : null;
    if (!pasha || !remixerIsActive_(pasha)) {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'حساب Pasha فعال نیست؛ ابتدا آن را در تنظیمات Pasha فعال کنید و سپس کانال را به اشتراک بگذارید.', ownerKeyboard_());
    }
    const existingChannel = getRecord_('Channels', String(data.channel_id));
    const expectedOwnerId = String(data.existing_owner_id || '');
    if (!existingChannel || !expectedOwnerId || String(existingChannel.owner_id || '') !== expectedOwnerId
        || expectedOwnerId === String(getOwnerId_()) || expectedOwnerId === pashaId) {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'مالکیت کانال از زمان بررسی تغییر کرده است؛ اتصال را دوباره آغاز کنید.', ownerKeyboard_());
    }
    const settings = parseJson_(existingChannel.settings_json, {});
    settings.pasha_shared = true;
    if (data.username) settings.username = data.username;
    existingChannel.settings_json = JSON.stringify(settings);
    existingChannel.status = 'active';
    existingChannel.updated_at = new Date();
    saveRecord_('Channels', existingChannel);
    logActivity_(userId, 'channel', 'share_with_pasha', existingChannel.channel_id, 'ok', { previous_owner_id: expectedOwnerId });
    clearSession_(userId);
    return sendPlatformText_(chatId,
      '✅ کانال «' + (existingChannel.display_name || existingChannel.channel_id) + '» به آرشیو Pasha هم اضافه شد. مالکیت اصلی حفظ شد و ریمیکس‌های قبلی حساب دیگر برای Pasha نمایش داده نمی‌شوند.',
      ownerKeyboard_()
    );
  }
  if (session.step === 'description') {
    data.description = value === '⏭ رد کردن' ? '' : value;
    const existingChannel = getRecord_('Channels', String(data.channel_id));
    const existingOwnerId = String(existingChannel && existingChannel.owner_id || '');
    const canOwnerAdoptPashaChannel = isOwner_(userId) && existingChannel && existingOwnerId === getPashaUserId_();
    const canOwnerAdoptUnownedChannel = isOwner_(userId) && existingChannel && !existingOwnerId;
    if (existingChannel && existingOwnerId !== userId && !canOwnerAdoptPashaChannel && !canOwnerAdoptUnownedChannel) {
      if (isOwner_(userId)) {
        const pashaId = getPashaUserId_();
        const pasha = pashaId ? getRemixer_(pashaId) : null;
        if (!pasha || !remixerIsActive_(pasha)) {
          clearSession_(userId);
          return sendPlatformText_(chatId, 'این کانال به حساب دیگری متصل است و حساب Pasha فعال نیست. ابتدا Pasha را فعال کنید تا کانال را با حفظ مالکیت به آرشیو مشترک اضافه کنید.');
        }
        data.existing_owner_id = existingOwnerId;
        saveSession_(userId, 'add_channel', 'confirm_pasha_share', data);
        return sendPlatformText_(chatId,
          'این کانال به حساب دیگری متصل است. اگر تأیید کنید، مالکیت کانال و ریمیکس‌های فعلی حساب دیگر حفظ می‌شود؛ Pasha فقط می‌تواند ریمیکس‌های آرشیو مشترک را در این کانال منتشر و مدیریت کند. قوانین عضویت فعلی کانال نیز برای دانلودها باقی می‌مانند. ادامه می‌دهید؟',
          replyKeyboard_([
            ['✅ اشتراک با آرشیو Pasha'], ['❌ لغو عملیات']
          ])
        );
      }
      clearSession_(userId);
      return sendPlatformText_(chatId, 'این کانال قبلاً به حساب دیگری متصل شده است. فقط سازنده می‌تواند آن را با تأیید و بدون انتقال مالکیت به آرشیو مشترک Pasha اضافه کند.');
    }
    const oldSettings = parseJson_(existingChannel && existingChannel.settings_json, {});
    const channel = Object.assign({}, existingChannel || {}, {
      channel_id: String(data.channel_id),
      owner_id: isOwner_(userId) ? String(getOwnerId_()) : String(existingChannel && existingChannel.owner_id || userId),
      display_name: data.display_name || data.telegram_title || data.channel_id,
      description: data.description || '',
      status: 'active',
      settings_json: JSON.stringify(Object.assign({}, oldSettings, { username: data.username || oldSettings.username || '' })),
      created_at: existingChannel && existingChannel.created_at ? existingChannel.created_at : new Date(),
      updated_at: new Date()
    });
    saveRecord_('Channels', channel);
    if (!isOwner_(userId)) {
      const remixer = getRemixer_(userId);
      const ids = parseJson_(remixer && remixer.channel_ids_json, []);
      if (Array.isArray(ids) && ids.indexOf(String(channel.channel_id)) === -1) {
        ids.push(String(channel.channel_id));
        saveRecord_('Remixers', Object.assign({}, remixer, { channel_ids_json: JSON.stringify(ids) }));
      }
    }
    logActivity_(userId, 'channel', 'connect', channel.channel_id, 'ok', { display_name: channel.display_name });
    clearSession_(userId);
    return sendPlatformText_(chatId, '✅ کانال «' + channel.display_name + '» متصل شد.', isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
  }
}

function removeChannel_(chatId, userId, channelId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P2')) return showAccessDenied_(chatId);
  const channel = getRecord_('Channels', normalizeChannelId_(channelId));
  if (!channel || !canManageChannel_(userId, channel)) return sendPlatformText_(chatId, 'کانال پیدا نشد یا دسترسی ندارید.');
  channel.status = 'inactive';
  channel.updated_at = new Date();
  saveRecord_('Channels', channel);
  logActivity_(userId, 'channel', 'disconnect', channel.channel_id, 'ok', {});
  sendPlatformText_(chatId, 'اتصال کانال غیرفعال شد. سوابق انتشار حذف نشدند.', isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function startRemixUpload_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const channels = listAccessibleChannels_(userId);
  if (!channels.length) {
    const prompt = isPashaUser_(userId)
      ? 'هنوز کانال مشترکی برای ریمیکس در دسترس نیست. از سازنده بخواهید کانال را متصل کند؛ اگر کانال قبلاً زیر حساب دیگری ثبت شده، سازنده می‌تواند آن را با تأیید به آرشیو Pasha هم اضافه کند.'
      : 'ابتدا باید کانال متصل داشته باشید. از مسیر «مدیریت کانال‌ها ← افزودن کانال» کانال را متصل کنید یا از سازنده بخواهید آن را در آرشیو مشترک قرار دهد.';
    return sendPlatformText_(chatId, prompt, remixerKeyboard_(userId));
  }
  const data = { owner_id: String(getOwnerId_() || userId), channel_id: '' };
  if (channels.length === 1) {
    data.channel_id = String(channels[0].channel_id);
    saveSession_(userId, 'upload_remix', 'title', data);
    return sendPlatformText_(chatId, 'کانال مقصد: ' + channels[0].display_name + '\nنام موزیک را وارد کنید.', sessionKeyboard_({ state: 'upload_remix', step: 'title' }));
  }
  data.channel_choices = channels.map(function (channel) {
    return { id: String(channel.channel_id), label: '📢 ' + String(channel.channel_id) + ' — ' + String(channel.display_name || channel.channel_id) };
  });
  saveSession_(userId, 'upload_remix', 'channel', data);
  const rows = data.channel_choices.map(function (item) { return [item.label]; });
  rows.push(['🏠 منوی اصلی', '❌ لغو عملیات']);
  sendPlatformText_(chatId, 'ابتدا کانال مقصد را انتخاب کنید.', replyKeyboard_(rows));
}

function handleUploadSession_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  const step = session.step;

  if (step === 'channel') {
    const choice = (data.channel_choices || []).filter(function (item) { return item.label === text; })[0];
    if (!choice) return sendPlatformText_(chatId, 'یکی از کانال‌های نمایش‌داده‌شده را انتخاب کنید.');
    data.channel_id = choice.id;
    return advanceUpload_(chatId, userId, 'title', data, 'نام موزیک را وارد کنید.');
  }
  if (step === 'title') {
    if (!text) return sendPlatformText_(chatId, 'نام موزیک نمی‌تواند خالی باشد.');
    data.title = text;
    data.artist_choices = [];
    data.artist_selected = [];
    return promptArtistSelection_(chatId, userId, data);
  }
  if (step === 'artist') {
    if (text === '✍️ افزودن دستی') {
      return advanceUpload_(chatId, userId, 'artist_manual', data, 'نام هر آرتیست را در یک خط جداگانه بفرستید؛ می‌توانید چند اسم را با هم وارد کنید.', sessionKeyboard_({ state: 'upload_remix', step: 'artist_manual' }));
    }
    if (text === '🧹 پاک‌کردن انتخاب‌ها') {
      data.artist_selected = [];
      saveSession_(userId, 'upload_remix', 'artist', data);
      return sendPlatformText_(chatId, 'انتخاب‌ها پاک شد. آرتیست‌های قبلی را انتخاب کنید یا نام‌ها را دستی وارد کنید.', artistSelectionKeyboard_(data));
    }
    if (text === '✅ ادامه') {
      const selected = parseArtistNames_(data.artist_selected || []);
      const error = artistSelectionError_(selected);
      if (error) return sendPlatformText_(chatId, error, artistSelectionKeyboard_(data));
      data.artist = selected.join('\n');
      rememberArtistNames_(data.owner_id || userId, userId, selected);
      const remixer = getRemixer_(userId);
      data.remixer_name = remixer && remixer.display_name ? remixer.display_name : '';
      return advanceUpload_(chatId, userId, 'remixer_name', data,
        'نام ریمیکسر را وارد کنید' + (data.remixer_name ? ' یا «⏭ رد کردن» برای استفاده از «' + data.remixer_name + '».' : '.'));
    }
    const marker = text.indexOf('. ');
    if (marker > 0 && (text.indexOf('✅ ') === 0 || text.indexOf('▫️ ') === 0)) {
      const number = Number(text.slice(text.indexOf(' ') + 1, marker));
      const choices = data.artist_choices || [];
      const artist = choices[number - 1];
      if (!artist) return sendPlatformText_(chatId, 'این گزینه در فهرست نیست؛ دوباره یکی از آرتیست‌ها را انتخاب کنید.', artistSelectionKeyboard_(data));
      const selected = parseArtistNames_(data.artist_selected || []);
      const selectedIndex = selected.map(normalizeArtistName_).indexOf(normalizeArtistName_(artist));
      if (selectedIndex >= 0) selected.splice(selectedIndex, 1);
      else selected.push(artist);
      const error = artistSelectionError_(selected);
      if (error) return sendPlatformText_(chatId, error, artistSelectionKeyboard_(data));
      data.artist_selected = selected;
      saveSession_(userId, 'upload_remix', 'artist', data);
      return sendPlatformText_(chatId, 'آرتیست‌های انتخاب‌شده:\n' + (selected.join('\n') || '—') + '\n\nبرای تکمیل نام دستی اضافه کنید یا «✅ ادامه» را بزنید.', artistSelectionKeyboard_(data));
    }
    const manualNames = parseArtistNames_(message.text || '');
    if (!manualNames.length) return sendPlatformText_(chatId, 'آرتیست‌ها را هرکدام در یک خط وارد کنید یا از دکمه‌های فهرست انتخاب کنید.', artistSelectionKeyboard_(data));
    return appendUploadArtists_(chatId, userId, data, manualNames);
  }
  if (step === 'artist_manual') {
    if (text === '⏭ رد کردن') return promptArtistSelection_(chatId, userId, data, 'انتخاب را کامل کنید یا نام‌های بیشتری دستی وارد کنید.');
    const manualNames = parseArtistNames_(message.text || '');
    if (!manualNames.length) return sendPlatformText_(chatId, 'نام هر آرتیست را در یک خط جداگانه بفرستید.');
    return appendUploadArtists_(chatId, userId, data, manualNames);
  }
  if (step === 'remixer_name') {
    if (!text && !data.remixer_name) return sendPlatformText_(chatId, 'نام ریمیکسر را وارد کنید یا «⏭ رد کردن» را بزنید.');
    if (text && text !== '⏭ رد کردن') data.remixer_name = truncateText_(text, 80);
    return advanceUpload_(chatId, userId, 'description', data, 'توضیحات موزیک (اختیاری) را بفرستید یا رد کنید.');
  }
  if (step === 'description') {
    data.description = text === '⏭ رد کردن' ? '' : text;
    return advanceUpload_(chatId, userId, 'hashtags', data, 'هشتگ‌ها را وارد کنید یا رد کنید.');
  }
  if (step === 'hashtags') {
    data.hashtags = text === '⏭ رد کردن' ? '' : text;
    return advanceUpload_(chatId, userId, 'instagram_url', data, 'لینک اینستاگرام را بفرستید یا رد کنید.');
  }
  if (step === 'instagram_url') {
    if (text === '⏭ رد کردن') data.instagram_url = '';
    else if (!isSafeHttpsUrl_(text)) return sendPlatformText_(chatId, 'لینک اینستاگرام باید با https:// شروع شود یا «⏭ رد کردن» را بزنید.');
    else data.instagram_url = text;
    return advanceUpload_(chatId, userId, 'remixer_telegram', data, 'آیدی @username یا لینک HTTPS تلگرام ریمیکسر را بفرستید یا رد کنید.');
  }
  if (step === 'remixer_telegram') {
    if (text === '⏭ رد کردن') data.remixer_telegram = '';
    else if (!normalizeTelegramProfileLink_(text)) return sendPlatformText_(chatId, 'آیدی را به شکل @username یا لینک https://t.me/username بفرستید، یا رد کنید.');
    else data.remixer_telegram = text;
    return advanceUpload_(chatId, userId, 'additional_links', data, 'تا ۸ لینک اضافی را هرکدام در یک خط بفرستید؛ مثلاً «YouTube | https://youtube.com/…» یا «SoundCloud | https://soundcloud.com/…».');
  }
  if (step === 'additional_links') {
    if (text === '⏭ رد کردن') data.additional_links = [];
    else {
      const links = parsePostLinkInput_(message.text || '');
      if (!links || !links.length) return sendPlatformText_(chatId, 'حداکثر ۸ لینک HTTPS معتبر بفرستید؛ هر خط به‌شکل «نام لینک | https://example.com» باشد.');
      data.additional_links = links;
    }
    return advanceUpload_(chatId, userId, 'cover', data, 'کاور را به‌شکل عکس یا ویدیو بفرستید، یا «بدون کاور» را انتخاب کنید.');
  }
  if (step === 'cover') {
    if (message.photo && message.photo.length) {
      data.cover_file_id = message.photo[message.photo.length - 1].file_id;
      data.video_file_id = '';
    } else if (message.video) {
      data.video_file_id = message.video.file_id;
      data.cover_file_id = '';
    } else if (text === 'بدون کاور' || text === '⏭ رد کردن') {
      data.cover_file_id = '';
      data.video_file_id = '';
    } else {
      return sendPlatformText_(chatId, 'لطفاً عکس، ویدیو، یا «بدون کاور» بفرستید.');
    }
    return advanceUpload_(chatId, userId, 'video', data, 'اگر لینک ویدیوی مکمل دارید با https:// بفرستید؛ اگر عکس/ویدیو را در مرحلهٔ کاور فرستادید، «⏭ رد کردن» را بزنید.');
  }
  if (step === 'video') {
    if (message.video) data.video_file_id = message.video.file_id;
    else if (text !== '⏭ رد کردن' && text) {
      if (!isSafeHttpsUrl_(text)) return sendPlatformText_(chatId, 'لینک ویدیو باید با https:// شروع شود، یا «⏭ رد کردن» را بزنید.');
      data.video_url = text;
    }
    return advanceUpload_(chatId, userId, 'audio', data, 'فایل کامل موزیک را به‌صورت Audio یا فایل صوتی ارسال کنید.');
  }
  if (step === 'audio') {
    const audio = message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null);
    if (!audio) return sendPlatformText_(chatId, 'فایل صوتی معتبر لازم است.');
    data.audio_file_id = audio.file_id;
    data.audio_file_name = audio.file_name || audio.title || '';
    data.audio_duration = audio.duration || '';
    data.audio_media_type = message.audio ? 'audio' : 'document';
    data.audio_post_mode = '';
    if (!isOwner_(userId) && !hasPermission_(userId, 'P9')) {
      data.demo_mode = 'none';
      return advanceUpload_(chatId, userId, 'ad_id', data, 'شناسهٔ تبلیغ فعال را وارد کنید یا رد کنید.');
    }
    return advanceUpload_(chatId, userId, 'demo_mode', data, 'برای دمو کدام روش را انتخاب می‌کنید؟', replyKeyboard_([
      ['🎧 دمو دستی', '🚫 بدون دمو'],
      ['⚙️ ساخت دمو خودکار'],
      ['❌ لغو عملیات']
    ]));
  }
  if (step === 'demo_mode') {
    if (!isOwner_(userId) && !hasPermission_(userId, 'P9')) return showAccessDenied_(chatId);
    if (text === '⚙️ ساخت دمو خودکار') {
      return sendPlatformText_(chatId, 'ساخت خودکار دمو از روی فایل به سرویس پردازش صوتی مانند Cloud Run و FFmpeg نیاز دارد و در Apps Script به‌تنهایی قابل اجرا نیست. فعلاً دمو را دستی بفرستید یا «بدون دمو» را انتخاب کنید.', replyKeyboard_([
        ['🎧 دمو دستی', '🚫 بدون دمو'], ['❌ لغو عملیات']
      ]));
    }
    if (text === '🎧 دمو دستی') {
      data.demo_mode = 'manual';
      return advanceUpload_(chatId, userId, 'demo_file', data, 'فایل دمو را ارسال کنید.');
    }
    if (text === '🚫 بدون دمو') {
      data.demo_mode = 'none';
      return advanceUpload_(chatId, userId, 'ad_id', data, 'شناسهٔ تبلیغ فعال را وارد کنید یا رد کنید.');
    }
    return sendPlatformText_(chatId, 'یکی از روش‌های دمو را انتخاب کنید.');
  }
  if (step === 'demo_file') {
    if (!isOwner_(userId) && !hasPermission_(userId, 'P9')) return showAccessDenied_(chatId);
    const voice = message.voice || null;
    const audio = message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null);
    const demo = voice || audio;
    if (!demo) return sendPlatformText_(chatId, 'دمو را به‌صورت فایل Audio، فایل صوتی، یا Voice تلگرام بفرستید.');
    data.demo_file_id = demo.file_id;
    data.demo_media_type = voice ? 'voice' : 'audio';
    data.demo_duration = demo.duration || '';
    return advanceUpload_(chatId, userId, 'ad_id', data, 'شناسهٔ تبلیغ فعال موردنظر را وارد کنید یا رد کنید.');
  }
  if (step === 'ad_id') {
    if (!isOwner_(userId) && !hasPermission_(userId, 'P4')) {
      data.ad_id = '';
      return advanceUpload_(chatId, userId, 'access_level', data, 'دسترسی این موزیک را انتخاب کنید.', replyKeyboard_(
        hasPermission_(userId, 'P5') ? [['🆓 رایگان', '👑 فقط VIP'], ['🏠 منوی اصلی', '❌ لغو عملیات']] : [['🆓 رایگان'], ['🏠 منوی اصلی', '❌ لغو عملیات']]
      ));
    }
    if (text && text !== '⏭ رد کردن') {
      const ad = getRecord_('Ads', text);
      if (!ad || ad.status !== 'active' || (!isOwner_(userId) && String(ad.owner_id) !== userId)) {
        return sendPlatformText_(chatId, 'تبلیغ فعال و قابل‌دسترسی پیدا نشد. شناسه را اصلاح یا رد کنید.');
      }
      data.ad_id = text;
    }
    return advanceUpload_(chatId, userId, 'access_level', data, 'دسترسی این موزیک را انتخاب کنید.', replyKeyboard_(
      hasPermission_(userId, 'P5') ? [['🆓 رایگان', '👑 فقط VIP'], ['🏠 منوی اصلی', '❌ لغو عملیات']] : [['🆓 رایگان'], ['🏠 منوی اصلی', '❌ لغو عملیات']]
    ));
  }
  if (step === 'access_level') {
    if (text !== '🆓 رایگان' && text !== '👑 فقط VIP') return sendPlatformText_(chatId, 'رایگان یا فقط VIP را انتخاب کنید.');
    if (text === '👑 فقط VIP' && !isOwner_(userId) && !hasPermission_(userId, 'P5')) return showAccessDenied_(chatId);
    data.access_level = text === '👑 فقط VIP' ? 'vip' : 'free';
    const record = saveRemixDraft_(userId, data);
    data.remix_id = record.remix_id;
    return showRemixPreview_(chatId, userId, data);
  }
  if (step === 'confirm') {
    if (text === '✅ تأیید و انتشار') return publishRemix_(chatId, userId, data.remix_id);
    if (text === '✏️ ویرایش') {
      saveSession_(userId, 'upload_remix', 'title', data);
      return sendPlatformText_(chatId, 'نام موزیک جدید را وارد کنید.');
    }
    if (text === '❌ لغو آپلود') {
      clearSession_(userId);
      const record = getRecord_('Remixes', data.remix_id);
      if (record) { record.status = 'draft'; saveRecord_('Remixes', record); }
      return sendPlatformText_(chatId, 'آپلود لغو شد؛ پیش‌نویس برای ادامه در مدیریت ریمیکس‌ها نگه داشته شد.', remixerKeyboard_(userId));
    }
    return sendPlatformText_(chatId, 'یکی از گزینه‌های پیش‌نمایش را انتخاب کنید.');
  }
  return sendPlatformText_(chatId, 'مرحلهٔ آپلود نامشخص است. /cancel را بفرستید و دوباره شروع کنید.');
}

function advanceUpload_(chatId, userId, step, data, prompt, keyboard) {
  saveSession_(userId, 'upload_remix', step, data);
  sendPlatformText_(chatId, prompt, keyboard || sessionKeyboard_({ state: 'upload_remix', step: step }));
}

function isAudioDocument_(document) {
  const mime = String(document.mime_type || '').toLowerCase();
  const name = String(document.file_name || '').toLowerCase();
  return mime.indexOf('audio/') === 0 || /\.(mp3|m4a|aac|ogg|oga|wav|flac)$/i.test(name);
}

function allocateRemixPublicCode_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('تخصیص کد ریمیکس موقتاً مشغول است؛ دوباره تلاش کنید.');
  try {
    let highestExisting = 0;
    listRecords_('Remixes').forEach(function (remix) {
      const code = Number(String(remix.public_code || '').trim());
      if (Number.isSafeInteger(code) && code > highestExisting) highestExisting = code;
    });
    const configuredNext = Number(getSetting_('NEXT_REMIX_PUBLIC_CODE'));
    const nextCode = Math.max(Number.isSafeInteger(configuredNext) && configuredNext > 0 ? configuredNext : 1, highestExisting + 1);
    upsertSetting_(getSpreadsheet_(), 'NEXT_REMIX_PUBLIC_CODE', String(nextCode + 1));
    return String(nextCode);
  } finally {
    lock.releaseLock();
  }
}

function ensureRemixPublicCode_(remix) {
  if (!remix) return '';
  const existingCode = String(remix.public_code || '').trim();
  if (existingCode) return existingCode;
  remix.public_code = allocateRemixPublicCode_();
  saveRecord_('Remixes', remix);
  return String(remix.public_code);
}

function saveRemixDraft_(userId, data) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) throw new Error('مجوز ساخت ریمیکس را ندارید.');
  const existing = data.remix_id ? getRecord_('Remixes', String(data.remix_id)) : null;
  if (data.remix_id && (!existing || !canManageRemix_(userId, existing) || existing.status !== 'draft')) {
    throw new Error('پیش‌نویس قابل‌ویرایش پیدا نشد یا دسترسی آن با این حساب مطابقت ندارد.');
  }
  const channel = getRecord_('Channels', String(data.channel_id));
  if (!channel || channel.status !== 'active' || !canAccessChannel_(userId, channel)) throw new Error('کانال مقصد دیگر در دسترس نیست.');
  const remixOwnerId = existing && existing.owner_id
    ? String(existing.owner_id)
    : String(isPashaUser_(userId) ? (getOwnerId_() || userId) : (channel.owner_id || getOwnerId_() || userId));
  const now = new Date();
  const remix = {
    remix_id: data.remix_id || newId_(),
    public_code: String(existing && existing.public_code || allocateRemixPublicCode_()),
    owner_id: remixOwnerId,
    channel_id: String(data.channel_id),
    title: data.title || '',
    artist: parseArtistNames_(data.artist || '').join('\n'),
    remixer_name: data.remixer_name || '',
    description: data.description || '',
    hashtags: data.hashtags || '',
    instagram_url: data.instagram_url || '',
    remixer_telegram: data.remixer_telegram || '',
    additional_links_json: JSON.stringify(data.additional_links || []),
    cover_file_id: data.cover_file_id || '',
    video_file_id: data.video_file_id || '',
    video_url: data.video_url || '',
    audio_file_id: data.audio_file_id || '',
    audio_file_name: data.audio_file_name || '',
    audio_duration: data.audio_duration || '',
    audio_media_type: data.audio_file_id ? (data.audio_media_type === 'document' ? 'document' : 'audio') : '',
    audio_post_mode: data.audio_file_id && data.audio_post_mode === 'channel_post' ? 'channel_post' : '',
    demo_file_id: data.demo_file_id || '',
    demo_mode: data.demo_mode || 'none',
    ad_id: data.ad_id || '',
    access_level: data.access_level || 'free',
    status: 'draft',
    channel_message_id: '',
    demo_message_id: '',
    demo_media_type: data.demo_file_id ? (data.demo_media_type === 'voice' ? 'voice' : 'audio') : '',
    published_media_type: '',
    created_at: existing && existing.created_at ? existing.created_at : now,
    published_at: existing && existing.published_at ? existing.published_at : '',
    downloads_total: Number(existing && existing.downloads_total || 0),
    created_by: existing && existing.created_by ? existing.created_by : String(userId),
    updated_at: now,
    updated_by: String(userId)
  };
  saveRecord_('Remixes', remix);
  rememberArtistNames_(remix.owner_id, userId, parseArtistNames_(remix.artist));
  logActivity_(userId, 'remix', 'draft_created', remix.remix_id, 'ok', { channel_id: remix.channel_id });
  return remix;
}

function showRemixPreview_(chatId, userId, data) {
  const remix = getRecord_('Remixes', String(data && data.remix_id || '')) || data || {};
  const caption = formatRemixCaption_(remix);
  const mediaStatus = data.cover_file_id ? '🖼 کاور عکس: آماده' : data.video_file_id ? '🎬 کاور ویدیویی: آماده' : '🖼 کاور: ندارد';
  const demoStatus = data.demo_mode === 'manual'
    ? '🎧 دمو: آماده (' + (data.demo_media_type === 'voice' ? 'Voice' : 'Audio') + ')'
    : '🎧 دمو: ندارد';
  const accessStatus = data.access_level === 'vip' ? '👑 دسترسی: VIP' : '🆓 دسترسی: رایگان';
  saveSession_(userId, 'upload_remix', 'confirm', data);
  return sendPlatformText_(chatId,
    'پیش‌نمایش انتشار\n\n' + caption + '\n\n' + [mediaStatus, demoStatus, accessStatus].join('\n') +
      '\n\nبرای انتشار تأیید کنید یا لغو کنید.',
    replyKeyboard_([
      ['✅ تأیید و انتشار'],
      ['✏️ ویرایش', '❌ لغو آپلود']
    ]),
    { parse_mode: 'HTML' }
  );
}

function escapeHtml_(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;').replace(/'/g, '&#39;');
}

function captionVisibleText_(html) {
  return String(html || '').replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function remixChannelUsername_(channel) {
  const settings = parseJson_(channel && channel.settings_json, {});
  const value = String(settings.username || channel && channel.username || '').trim().replace(/^@/, '');
  return /^[A-Za-z0-9_]{5,32}$/.test(value) ? value : '';
}

function artistHashtagSearchUrl_(hashtag) {
  const tag = String(hashtag || '').replace(/^#/, '');
  return 'https://search.eitaa.com/?url=tg://search_hashtag?hashtag=' + encodeURIComponent(tag);
}

function formatDemoCaption_(remix) {
  const channel = getRecord_('Channels', String(remix.channel_id));
  const username = remixChannelUsername_(channel);
  return escapeHtml_(truncateText_(remix.title || '', 120)) + ' - Remix\nChannel : @' + escapeHtml_(username);
}

function remixByAttribution_(remix) {
  const profile = normalizeTelegramProfileLink_(remix && remix.remixer_telegram);
  const username = profile ? profile.url.match(/^https:\/\/t\.me\/([A-Za-z0-9_]{5,32})\/?$/i)[1] : '';
  const remixerName = String(remix && remix.remixer_name || '').replace(/\s+/g, ' ').trim();
  const displayName = truncateText_(remixerName || (username ? '@' + username : '—'), 80);
  const visibleName = escapeHtml_(displayName);
  return {
    html: profile
      ? '<a href="' + escapeHtml_(profile.url) + '">' + visibleName + '</a>'
      : visibleName,
    text: displayName
  };
}

function formatRemixCaption_(remix) {
  const artists = parseArtistNames_(remix.artist || '').slice(0, MAX_ARTISTS_PER_REMIX_);
  const attribution = remixByAttribution_(remix);
  const publicCode = String(remix.public_code || remix.remix_id || '—');
  const links = [];
  const seenLinks = Object.create(null);
  const addLink = function (item) {
    const link = normalizePostLink_(item, '');
    if (!link) return;
    const key = String(link.url).toLowerCase();
    if (seenLinks[key]) return;
    seenLinks[key] = true;
    links.push(link);
  };

  if (isSafeHttpsUrl_(remix.instagram_url)) addLink({ label: 'Instagram', url: String(remix.instagram_url).trim() });
  if (isSafeHttpsUrl_(remix.video_url)) {
    const hostLabel = linkHostLabel_(remix.video_url);
    const knownService = ['YouTube', 'SoundCloud', 'Instagram', 'Spotify'].indexOf(hostLabel) !== -1;
    addLink({ label: knownService ? hostLabel : 'Video', url: String(remix.video_url).trim() });
  }
  parseJson_(remix.additional_links_json, []).forEach(addLink);

  const buildCaption = function (compact, tight) {
    const titleLimit = tight ? 60 : compact ? 80 : 120;
    const artistLimit = tight ? 18 : compact ? 32 : MAX_ARTIST_NAME_LENGTH_ + 1;
    const linkLabelLimit = tight ? 16 : compact ? 24 : 32;
    const title = truncateText_(remix.title || 'Untitled remix', titleLimit);
    const artistRows = artists.map(function (artist) {
      const hashtag = artistHashtag_(artist);
      const display = truncateText_(hashtag || artist, artistLimit);
      return {
        html: hashtag
          ? '<a href="' + escapeHtml_(artistHashtagSearchUrl_(hashtag)) + '">' + escapeHtml_(display) + '</a>'
          : escapeHtml_(display),
        text: display
      };
    });
    const linkRows = links.map(function (link) {
      const serviceLabel = linkHostLabel_(link.url);
      const isKnownService = ['YouTube', 'SoundCloud', 'Instagram', 'Spotify'].indexOf(serviceLabel) !== -1;
      const label = truncateText_(isKnownService ? serviceLabel : link.label || serviceLabel, linkLabelLimit);
      return {
        html: '🎼 <a href="' + escapeHtml_(link.url) + '"><b>' + escapeHtml_(label) + '</b></a>',
        text: '🎼 ' + label
      };
    });
    const identityRows = [
      {
        html: '🎼 <b>Remix:</b> <b>' + escapeHtml_(title) + '</b>',
        text: '🎼 Remix: ' + title
      },
      {
        html: '🎧 <b>Remix by:</b> ' + attribution.html,
        text: '🎧 Remix by: ' + attribution.text
      },
      {
        html: '📥 <b>Code:</b> <code>' + escapeHtml_(publicCode) + '</code>',
        text: '📥 Code: ' + publicCode
      },
      {
        html: '🎤 <b>Artist:</b> ' + (artistRows.map(function (row) { return row.html; }).join(' &amp; ') || '—'),
        text: '🎤 Artist: ' + (artistRows.map(function (row) { return row.text; }).join(' & ') || '—')
      }
    ];
    const identityHtml = '<blockquote>' + identityRows.map(function (row) { return row.html; }).join('\n') + '</blockquote>';
    const identityText = identityRows.map(function (row) { return row.text; }).join('\n');
    const linksHtml = linkRows.length
      ? '\n\n<blockquote>' + linkRows.map(function (row) { return row.html; }).join('\n') + '</blockquote>'
      : '';
    const linksText = linkRows.length ? '\n\n' + linkRows.map(function (row) { return row.text; }).join('\n') : '';
    return { html: identityHtml + linksHtml, text: identityText + linksText };
  };

  let caption = buildCaption(false, false);
  if (caption.text.length > 950) caption = buildCaption(true, false);
  if (caption.text.length > 950) caption = buildCaption(true, true);
  return caption.html;
}

function remixInlineKeyboard_(remix, botUsername) {
  const rows = [];
  if (remix && remix.audio_file_id) {
    rows.push([{
      text: '⬇️ دریافت موزیک کامل',
      url: 'https://t.me/' + botUsername + '?start=dl_' + encodeURIComponent(String(remix.remix_id))
    }]);
  }
  const ad = remix.ad_id ? getRecord_('Ads', String(remix.ad_id)) : null;
  if (adIsActive_(ad) && ad.target_url && /^https:\/\//i.test(String(ad.target_url))) {
    rows.push([{
      text: ad.button_text || ad.title || 'تبلیغ',
      url: 'https://t.me/' + botUsername + '?start=ad_' + encodeURIComponent(String(ad.ad_id))
    }]);
  }
  return rows;
}

function truncateText_(text, limit) {
  const value = String(text || '');
  if (value.length <= limit) return value;
  return value.slice(0, Math.max(0, limit - 1)) + '…';
}

function publishRemix_(chatId, actorId, remixId, options) {
  const publishOptions = options || {};
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status === 'deleted') return sendPlatformText_(chatId, 'ریمیکس پیدا نشد.');
  if (!canManageRemix_(actorId, remix) || (!isOwner_(actorId) && !hasPermission_(actorId, 'P1'))) return showAccessDenied_(chatId);
  if (remix.status !== 'draft' && remix.status !== 'scheduled') {
    return sendPlatformText_(chatId, 'این ریمیکس قبلاً منتشر شده یا در وضعیت قابل‌انتشار نیست. برای جلوگیری از انتشار تکراری، عملیات متوقف شد.');
  }
  ensureRemixPublicCode_(remix);
  const channel = getRecord_('Channels', String(remix.channel_id));
  if (!channel || channel.status !== 'active' || !canAccessChannel_(actorId, channel)) return sendPlatformText_(chatId, 'کانال مقصد در دسترس نیست یا غیرفعال است.');
  try {
    checkBotChannelAdmin_(channel.channel_id);
    const bot = telegramRequest_('getMe', {});
    if (!bot.username) throw new Error('برای ساخت لینک دانلود، ربات باید username داشته باشد.');
    const inlineButtons = remixInlineKeyboard_(remix, bot.username);
    const markup = inlineButtons.length ? { inline_keyboard: inlineButtons } : null;
    const ad = remix.ad_id ? getRecord_('Ads', remix.ad_id) : null;
    const caption = formatRemixCaption_(remix);
    const hasCoverMedia = Boolean(remix.video_file_id || remix.cover_file_id);
    const separateDemo = Boolean(remix.demo_file_id && hasCoverMedia);
    const mainMarkup = separateDemo ? null : markup;
    let posted;
    let mediaType = '';
    if (remix.video_file_id) {
      const payload = { chat_id: channel.channel_id, video: remix.video_file_id, caption: caption, parse_mode: 'HTML' };
      if (mainMarkup) payload.reply_markup = mainMarkup;
      posted = telegramRequest_('sendVideo', payload);
      mediaType = 'video';
    } else if (remix.cover_file_id) {
      const payload = { chat_id: channel.channel_id, photo: remix.cover_file_id, caption: caption, parse_mode: 'HTML' };
      if (mainMarkup) payload.reply_markup = mainMarkup;
      posted = telegramRequest_('sendPhoto', payload);
      mediaType = 'photo';
    } else if (remix.demo_file_id) {
      const voiceDemo = String(remix.demo_media_type || 'audio') === 'voice';
      const payload = { chat_id: channel.channel_id, caption: caption, parse_mode: 'HTML' };
      payload[voiceDemo ? 'voice' : 'audio'] = remix.demo_file_id;
      if (markup) payload.reply_markup = markup;
      posted = telegramRequest_(voiceDemo ? 'sendVoice' : 'sendAudio', payload);
      mediaType = voiceDemo ? 'voice' : 'audio';
    } else if ((publishOptions.importedAudioAsPost || remix.audio_post_mode === 'channel_post') && remix.audio_file_id) {
      const audioIsDocument = String(remix.audio_media_type || 'audio') === 'document';
      const payload = { chat_id: channel.channel_id, caption: caption, parse_mode: 'HTML' };
      payload[audioIsDocument ? 'document' : 'audio'] = remix.audio_file_id;
      if (mainMarkup) payload.reply_markup = mainMarkup;
      posted = telegramRequest_(audioIsDocument ? 'sendDocument' : 'sendAudio', payload);
      mediaType = audioIsDocument ? 'document' : 'audio';
    } else {
      const payload = { chat_id: channel.channel_id, text: caption, parse_mode: 'HTML' };
      if (mainMarkup) payload.reply_markup = mainMarkup;
      posted = telegramRequest_('sendMessage', payload);
      mediaType = 'text';
    }

    remix.status = 'published';
    remix.channel_message_id = String(posted.message_id);
    remix.published_at = new Date();
    remix.published_media_type = mediaType;
    if (remix.demo_file_id && !separateDemo) remix.demo_message_id = String(posted.message_id);
    saveRecord_('Remixes', remix);
    if (adIsActive_(ad)) {
      ad.views = Number(ad.views || 0) + 1;
      saveRecord_('Ads', ad);
    }

    if (separateDemo) {
      try {
        const voiceDemo = String(remix.demo_media_type || 'audio') === 'voice';
        const demoPayload = {
          chat_id: channel.channel_id,
          caption: formatDemoCaption_(remix),
          parse_mode: 'HTML'
        };
        if (markup) demoPayload.reply_markup = markup;
        demoPayload[voiceDemo ? 'voice' : 'audio'] = remix.demo_file_id;
        const demo = telegramRequest_(voiceDemo ? 'sendVoice' : 'sendAudio', demoPayload);
        const demoMessageId = String(demo.message_id);
        saveRecord_('Remixes', Object.assign({}, remix, { demo_message_id: demoMessageId }));
        remix.demo_message_id = demoMessageId;
      } catch (demoError) {
        remix.demo_message_id = '';
        logError_('publish_demo', demoError, '');
        if (markup) {
          try {
            telegramRequest_('editMessageReplyMarkup', {
              chat_id: channel.channel_id,
              message_id: posted.message_id,
              reply_markup: markup
            });
          } catch (fallbackError) {
            logError_('publish_demo_markup_fallback', fallbackError, '');
          }
        }
      }
    }

    enqueueForwardJob_(actorId, remix.owner_id, channel.channel_id, posted.message_id, remix.remix_id, remix.demo_message_id);
    logActivity_(actorId, 'remix', 'publish', remix.remix_id, 'ok', { channel_id: channel.channel_id, message_id: posted.message_id });
    clearSession_(actorId);
    sendPlatformText_(chatId, '✅ ریمیکس در کانال «' + channel.display_name + '» منتشر شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  } catch (error) {
    logError_('publishRemix_', error, '');
    sendPlatformText_(chatId, 'انتشار ناموفق بود: ' + safeErrorMessage_(error) + '\nپیش‌نویس حفظ شد و می‌توانید بعد از رفع مشکل دوباره تلاش کنید.');
  }
}

function recordDownloadRequest_(userId, remix, source) {
  const record = {
    request_id: newId_(),
    remix_id: String(remix.remix_id),
    user_id: String(userId),
    channel_id: String(remix.channel_id || ''),
    requested_at: new Date(),
    status: 'requested',
    source: String(source || 'bot'),
    reason: ''
  };
  try {
    appendRecord_('DownloadRequests', record);
    return record;
  } catch (error) {
    logError_('recordDownloadRequest_', error, '');
    return null;
  }
}

function updateDownloadRequest_(request, status, reason) {
  if (!request) return;
  request.status = String(status || 'requested');
  request.reason = String(reason || '');
  try { saveRecord_('DownloadRequests', request); }
  catch (error) { logError_('updateDownloadRequest_', error, ''); }
}

function deliverRemix_(chatId, userId, remixId, source) {
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status !== 'published' || !remix.audio_file_id) {
    return sendPlatformText_(chatId, 'این موزیک پیدا نشد یا فایل آن در دسترس نیست.', userKeyboard_(userId));
  }
  const request = recordDownloadRequest_(userId, remix, source);
  if (String(remix.access_level) === 'vip' && !userIsVipForRemix_(userId, remix) && !isOwner_(userId)) {
    updateDownloadRequest_(request, 'blocked_vip', 'vip_required');
    return sendPlatformText_(chatId, 'این موزیک ویژهٔ اعضای VIP است. برای مشاهدهٔ پلن‌ها، «👑 عضویت VIP» را بزنید.', userKeyboard_(userId));
  }

  // Membership is checked at the point of delivery on every entry path; any API error fails closed.
  const missing = checkRequiredMemberships_(userId, remix);
  if (missing.length) {
    updateDownloadRequest_(request, 'blocked_membership', missing.map(function (item) { return String(item.channel_id); }).join(','));
    return showMembershipPrompt_(chatId, userId, remix, missing);
  }

  const audioIsDocument = String(remix.audio_media_type || '') === 'document';
  const payload = {
    chat_id: chatId,
    caption: '🎵 ' + remix.title + '\n🎤 ' + remix.artist
  };
  payload[audioIsDocument ? 'document' : 'audio'] = remix.audio_file_id;
  try {
    telegramRequest_(audioIsDocument ? 'sendDocument' : 'sendAudio', payload);
  } catch (error) {
    updateDownloadRequest_(request, 'failed', safeErrorMessage_(error));
    logError_('deliverRemix_', error, '');
    return sendPlatformText_(chatId, 'ارسال فایل ناموفق بود. لطفاً کمی بعد دوباره تلاش کنید.', userKeyboard_(userId));
  }

  updateDownloadRequest_(request, 'sent', '');
  try {
    appendRecord_('Downloads', {
      download_id: newId_(),
      user_id: String(userId),
      remix_id: String(remix.remix_id),
      channel_id: String(remix.channel_id),
      requested_at: new Date(),
      status: 'sent',
      source: source || 'bot'
    });
  } catch (error) {
    logError_('recordSuccessfulDownload_', error, '');
  }
  try {
    remix.downloads_total = Number(remix.downloads_total || 0) + 1;
    saveRecord_('Remixes', remix);
  } catch (error) {
    logError_('updateRemixDownloadCount_', error, '');
  }
  logActivity_(userId, 'download', audioIsDocument ? 'send_document' : 'send_audio', remix.remix_id, 'ok', {});
}

function getRequiredMemberships_(remix) {
  return listRecords_('MembershipChannels').filter(function (item) {
    if (String(item.status) !== 'active') return false;
    if (item.scope_type === 'global') return true;
    if (item.scope_type === 'channel' && String(item.scope_id) === String(remix.channel_id)) return true;
    return false;
  });
}

function checkRequiredMemberships_(userId, remix) {
  const requirements = getRequiredMemberships_(remix);
  const missing = [];
  requirements.forEach(function (requirement) {
    try {
      const member = telegramRequest_('getChatMember', {
        chat_id: requirement.channel_id,
        user_id: Number(userId)
      });
      if (!isMemberStatus_(member)) missing.push(requirement);
    } catch (error) {
      missing.push(Object.assign({}, requirement, { check_error: safeErrorMessage_(error) }));
    }
  });
  return missing;
}

function showMembershipPrompt_(chatId, userId, remix, missing) {
  const lines = ['برای دریافت موزیک ابتدا در کانال‌های زیر عضو شوید:'];
  const buttons = [];
  missing.forEach(function (item, index) {
    const label = item.label || item.channel_id;
    lines.push((index + 1) + '. ' + label + (item.check_error ? ' — بررسی دسترسی ربات ناموفق بود' : ''));
    if (item.invite_url) buttons.push([{ text: 'عضویت در ' + truncateText_(label, 35), url: item.invite_url }]);
  });
  lines.push('پس از عضویت، دکمهٔ بررسی را بزنید.');
  buttons.push([{ text: '🔄 بررسی عضویت و دریافت', callback_data: 'checkdl:' + remix.remix_id }]);
  sendPlatformText_(chatId, lines.join('\n'), userKeyboard_(userId));
  sendInlineMessage_(chatId, 'عضویت و دریافت موزیک', buttons);
}

function verifyAndDeliverCallback_(query, remixId) {
  const userId = String(query.from.id);
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status !== 'published') return sendPlatformText_(query.message.chat.id, 'ریمیکس پیدا نشد.');
  return deliverRemix_(query.message.chat.id, userId, remixId, 'membership_check');
}

function publicArtistNames_() {
  const seen = Object.create(null);
  const names = [];
  listRecords_('Remixes').filter(function (remix) { return remix.status === 'published'; }).forEach(function (remix) {
    parseArtistNames_(remix.artist).forEach(function (name) {
      const key = normalizeArtistName_(name);
      if (!key || seen[key]) return;
      seen[key] = true;
      names.push(name);
    });
  });
  return names.sort(function (a, b) { return a.toLowerCase().localeCompare(b.toLowerCase()); });
}

function renderArtistFilterMenu_(chatId, userId, page, notice) {
  const names = publicArtistNames_();
  if (!names.length) return sendPlatformText_(chatId, 'هنوز ریمیکسی با نام آرتیست ثبت نشده است.', userKeyboard_(userId));
  const pageCount = Math.ceil(names.length / PUBLIC_ARTIST_PAGE_SIZE_);
  const currentPage = Math.min(Math.max(0, Number(page) || 0), pageCount - 1);
  const pageNames = names.slice(currentPage * PUBLIC_ARTIST_PAGE_SIZE_, (currentPage + 1) * PUBLIC_ARTIST_PAGE_SIZE_);
  saveSession_(userId, 'artist_filter', 'select', {
    page: currentPage, page_count: pageCount, page_artist_names: pageNames
  });
  const rows = pageNames.map(function (name, index) {
    return ['🎤 ' + (index + 1) + '. ' + truncateText_(name, 42)];
  });
  const navigation = [];
  if (currentPage > 0) navigation.push('⬅️ آرتیست‌های قبلی');
  if (currentPage + 1 < pageCount) navigation.push('➡️ آرتیست‌های بعدی');
  if (navigation.length) rows.push(navigation);
  rows.push(['🔎 جست‌وجوی متنی']);
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(chatId, (notice ? notice + '\n' : '') + 'برای فیلتر، آرتیست را انتخاب کنید (' + (currentPage + 1) + '/' + pageCount + '):', replyKeyboard_(rows));
}

function showArtistFilterMenu_(chatId, userId) {
  renderArtistFilterMenu_(chatId, userId, 0, '');
}

function showRemixSearchResults_(chatId, userId, results, heading) {
  const remixes = (results || []).slice(0, 12);
  if (!remixes.length) return sendPlatformText_(chatId, 'نتیجه‌ای پیدا نشد.', userKeyboard_(userId));
  saveSession_(userId, 'browse', 'select', { remix_ids: remixes.map(function (remix) { return String(remix.remix_id); }) });
  const rows = remixes.map(function (remix, index) {
    const badge = remix.access_level === 'vip' ? '👑 ' : '🎵 ';
    return [badge + (index + 1) + '. ' + truncateText_(remix.title, 32)];
  });
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(chatId, heading || 'نتایج:', replyKeyboard_(rows));
}

function handleArtistFilterInput_(message, session) {
  const chatId = message.chat.id;
  const userId = String(message.from.id);
  const text = String(message.text || '').trim();
  const data = session.data || {};
  if (text === '⬅️ آرتیست‌های قبلی') return renderArtistFilterMenu_(chatId, userId, Number(data.page || 0) - 1, '');
  if (text === '➡️ آرتیست‌های بعدی') return renderArtistFilterMenu_(chatId, userId, Number(data.page || 0) + 1, '');
  if (text === '🔎 جست‌وجوی متنی') return startSearch_(chatId, userId);
  const marker = text.indexOf('. ');
  if (text.indexOf('🎤 ') !== 0 || marker < 0) {
    return sendPlatformText_(chatId, 'یک آرتیست از فهرست انتخاب کنید یا جست‌وجوی متنی را بزنید.');
  }
  const number = Number(text.slice(3, marker));
  const artist = (data.page_artist_names || [])[number - 1];
  if (!artist) return renderArtistFilterMenu_(chatId, userId, Number(data.page || 0), 'فهرست به‌روز شد.');
  const target = normalizeArtistName_(artist);
  const matches = listRecords_('Remixes').filter(function (remix) {
    return remix.status === 'published' && parseArtistNames_(remix.artist).some(function (name) {
      return normalizeArtistName_(name) === target;
    });
  }).sort(function (a, b) {
    const aTime = asDate_(a.published_at);
    const bTime = asDate_(b.published_at);
    return (bTime ? bTime.getTime() : 0) - (aTime ? aTime.getTime() : 0);
  });
  return showRemixSearchResults_(chatId, userId, matches, '🎤 ریمیکس‌های آرتیست: ' + artist);
}

function showRemixList_(chatId, userId, kind) {
  let remixes = listRecords_('Remixes').filter(function (remix) {
    return remix.status === 'published' && (kind !== 'vip' || remix.access_level === 'vip');
  });
  if (kind === 'popular') {
    remixes.sort(function (a, b) { return Number(b.downloads_total || 0) - Number(a.downloads_total || 0); });
  } else {
    remixes.sort(function (a, b) {
      const aTime = asDate_(a.published_at);
      const bTime = asDate_(b.published_at);
      return (bTime ? bTime.getTime() : 0) - (aTime ? aTime.getTime() : 0);
    });
  }
  remixes = remixes.slice(0, 12);
  if (!remixes.length) return sendPlatformText_(chatId, 'فعلاً موزیکی برای نمایش وجود ندارد.', userKeyboard_(userId));
  saveSession_(userId, 'browse', 'select', { remix_ids: remixes.map(function (r) { return String(r.remix_id); }) });
  const rows = remixes.map(function (remix, index) {
    const badge = remix.access_level === 'vip' ? '👑 ' : '🎵 ';
    return [badge + (index + 1) + '. ' + truncateText_(remix.title, 32)];
  });
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(chatId, 'یک ریمیکس را انتخاب کنید:', replyKeyboard_(rows));
}

function handleBrowseSelection_(message, session) {
  const text = String(message.text || '').trim();
  const match = text.match(/^[🎵👑]\s*(\d+)\./);
  if (!match) return sendPlatformText_(message.chat.id, 'از فهرست، یکی از موزیک‌ها را انتخاب کنید.');
  const index = Number(match[1]) - 1;
  const ids = session.data && session.data.remix_ids || [];
  const remixId = ids[index];
  const remix = remixId && getRecord_('Remixes', remixId);
  if (!remix || remix.status !== 'published') return sendPlatformText_(message.chat.id, 'این ریمیکس دیگر در دسترس نیست.');
  saveSession_(message.from.id, 'remix_detail', 'action', { remix_id: remixId });
  showRemixDetails_(message.chat.id, message.from.id, remix);
}

function showRemixDetails_(chatId, userId, remix) {
  if (!remix || remix.status !== 'published') return sendPlatformText_(chatId, 'ریمیکس پیدا نشد یا دیگر منتشرشده نیست.');
  const published = asDate_(remix.published_at);
  const text = [
    remix.access_level === 'vip' ? '👑 ریمیکس VIP' : '🎵 ریمیکس',
    'نام: ' + remix.title,
    'آرتیست: ' + remix.artist,
    remix.description ? 'توضیحات: ' + remix.description : '',
    'تاریخ انتشار: ' + (published ? timeAgo_(published) : 'نامشخص'),
    'دانلود: ' + Number(remix.downloads_total || 0)
  ].filter(Boolean).join('\n');
  sendPlatformText_(chatId, text, replyKeyboard_([
    ['⬇️ دریافت موزیک', '⭐ افزودن به علاقه‌مندی‌ها'],
    ['🏠 منوی اصلی']
  ]));
}

function downloadCurrentRemix_(chatId, userId) {
  const session = getCurrentSession_(userId);
  if (!session || !session.data || !session.data.remix_id) return sendPlatformText_(chatId, 'ابتدا یک ریمیکس را از فهرست انتخاب کنید.', userKeyboard_(userId));
  deliverRemix_(chatId, userId, session.data.remix_id, 'bot_menu');
}

function toggleCurrentFavorite_(chatId, userId) {
  const session = getCurrentSession_(userId);
  const remixId = session && session.data && session.data.remix_id;
  if (!remixId) return sendPlatformText_(chatId, 'ابتدا یک ریمیکس را از فهرست انتخاب کنید.', userKeyboard_(userId));
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status !== 'published') return sendPlatformText_(chatId, 'این ریمیکس دیگر در دسترس نیست.', userKeyboard_(userId));
  const found = listRecords_('Favorites').filter(function (row) {
    return String(row.user_id) === String(userId) && String(row.remix_id) === String(remixId);
  })[0];
  if (found) {
    deleteRecord_('Favorites', found.favorite_id);
    sendPlatformText_(chatId, 'از علاقه‌مندی‌ها حذف شد.', userKeyboard_(userId));
  } else {
    appendRecord_('Favorites', { favorite_id: newId_(), user_id: String(userId), remix_id: String(remixId), created_at: new Date() });
    sendPlatformText_(chatId, '⭐ به علاقه‌مندی‌ها اضافه شد.', userKeyboard_(userId));
  }
}

function showFavorites_(chatId, userId) {
  const ids = listRecords_('Favorites').filter(function (row) { return String(row.user_id) === String(userId); }).map(function (row) { return String(row.remix_id); });
  const remixes = ids.map(function (id) { return getRecord_('Remixes', id); }).filter(function (r) { return r && r.status === 'published'; });
  if (!remixes.length) return sendPlatformText_(chatId, 'فهرست علاقه‌مندی‌های شما خالی است.', userKeyboard_(userId));
  saveSession_(userId, 'browse', 'select', { remix_ids: remixes.map(function (r) { return String(r.remix_id); }) });
  const rows = remixes.slice(0, 12).map(function (r, index) { return ['🎵 ' + (index + 1) + '. ' + truncateText_(r.title, 32)]; });
  rows.push(['🏠 منوی اصلی']);
  sendPlatformText_(chatId, 'علاقه‌مندی‌های من:', replyKeyboard_(rows));
}

function remixManagementKeyboard_(userId) {
  return replyKeyboard_([
    ['➕ آپلود ریمیکس جدید', '📋 ریمیکس‌های من'],
    ['📥 واردکردن با فوروارد'],
    ['🗑 حذف ریمیکس', '📅 زمان‌بندی انتشار'],
    ['🏠 منوی اصلی']
  ]);
}

function manageableRemixes_(userId) {
  const actorId = String(userId);
  return listRecords_('Remixes').filter(function (remix) {
    return remix.status !== 'deleted' && canManageRemix_(actorId, remix);
  }).sort(function (a, b) {
    const aDate = asDate_(a.created_at || a.published_at);
    const bDate = asDate_(b.created_at || b.published_at);
    return (bDate ? bDate.getTime() : 0) - (aDate ? aDate.getTime() : 0);
  });
}

function remixStatusLabel_(status) {
  const labels = { draft: 'پیش‌نویس', scheduled: 'زمان‌بندی‌شده', published: 'منتشرشده' };
  return labels[String(status || '')] || String(status || 'نامشخص');
}

function renderDeleteRemixList_(chatId, userId, page, notice) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const remixes = manageableRemixes_(userId);
  if (!remixes.length) {
    clearSession_(userId);
    return sendPlatformText_(chatId, notice || 'ریمیکسی برای حذف پیدا نشد.', remixManagementKeyboard_(userId));
  }
  const pageCount = Math.ceil(remixes.length / DELETE_REMIX_PAGE_SIZE_);
  const currentPage = Math.min(Math.max(0, Number(page) || 0), pageCount - 1);
  const start = currentPage * DELETE_REMIX_PAGE_SIZE_;
  const pageRemixes = remixes.slice(start, start + DELETE_REMIX_PAGE_SIZE_);
  const labels = pageRemixes.map(function (remix, index) {
    return '🗑️ ' + (index + 1) + '. ' + truncateText_(remix.title || remix.remix_id, 34) + ' — ' + remixStatusLabel_(remix.status);
  });
  saveSession_(userId, 'delete_remix', 'select', {
    page: currentPage,
    page_count: pageCount,
    remix_ids: pageRemixes.map(function (remix) { return String(remix.remix_id); }),
    remix_labels: labels
  });
  const rows = labels.map(function (label) { return [label]; });
  const navigation = [];
  if (currentPage > 0) navigation.push('⬅️ صفحهٔ قبل');
  if (currentPage + 1 < pageCount) navigation.push('➡️ صفحهٔ بعد');
  if (navigation.length) rows.push(navigation);
  rows.push(['🏠 منوی اصلی']);
  return sendPlatformText_(chatId, (notice ? notice + '\n' : '') + 'ریمیکس موردنظر را برای حذف انتخاب کنید (' + (currentPage + 1) + '/' + pageCount + '):', replyKeyboard_(rows));
}

function startDeleteRemix_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  return renderDeleteRemixList_(chatId, userId, 0, '');
}

function cancelQueuedRemixJobs_(remixId) {
  const counts = { publish: 0, broadcast: 0 };
  [['PublishQueue', 'publish'], ['BroadcastQueue', 'broadcast']].forEach(function (entry) {
    const sheetName = entry[0];
    const kind = entry[1];
    try {
      listRecords_(sheetName).forEach(function (job) {
        if (String(job.remix_id) !== String(remixId) || job.status !== 'queued') return;
        job.status = 'cancelled';
        if (kind === 'broadcast') job.updated_at = new Date();
        saveRecord_(sheetName, job);
        counts[kind] += 1;
      });
    } catch (error) {
      logError_('cancelQueuedRemixJobs_' + sheetName, error, '');
    }
  });
  return counts;
}

function softDeleteRemix_(chatId, userId, remixId) {
  const actorId = String(userId);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P1')) return showAccessDenied_(chatId);
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status === 'deleted') return sendPlatformText_(chatId, 'ریمیکس پیدا نشد یا قبلاً حذف شده است.');
  if (!canManageRemix_(actorId, remix)) return showAccessDenied_(chatId);

  const previousStatus = String(remix.status || '');
  remix.status = 'deleted';
  saveRecord_('Remixes', remix);
  const cancelled = cancelQueuedRemixJobs_(remix.remix_id);
  const messageIds = [];
  [remix.channel_message_id, remix.demo_message_id].forEach(function (messageId) {
    const id = String(messageId || '').trim();
    if (id && messageIds.indexOf(id) === -1) messageIds.push(id);
  });
  let removedFromChannel = 0;
  const channelFailures = [];
  messageIds.forEach(function (messageId) {
    if (!/^\d+$/.test(messageId) || !remix.channel_id) {
      channelFailures.push('شناسهٔ پیام/کانال معتبر نیست.');
      return;
    }
    try {
      const result = telegramRequest_('deleteMessage', {
        chat_id: String(remix.channel_id), message_id: Number(messageId)
      });
      if (result !== true) throw new Error('Telegram پیام حذف را تأیید نکرد.');
      removedFromChannel += 1;
    } catch (error) {
      channelFailures.push(truncateText_(safeErrorMessage_(error), 180));
    }
  });
  logActivity_(actorId, 'remix', 'delete', remix.remix_id, channelFailures.length ? 'partial' : 'ok', {
    previous_status: previousStatus,
    channel_messages_removed: removedFromChannel,
    channel_message_failures: channelFailures,
    cancelled_publish_jobs: cancelled.publish,
    cancelled_broadcast_jobs: cancelled.broadcast
  });

  let response = '🗑 ریمیکس «' + truncateText_(remix.title || remix.remix_id, 80) + '» از فهرست ربات و امکان دانلود حذف شد.';
  if (messageIds.length) {
    if (channelFailures.length) {
      response += '\n⚠️ حذف پیام کانال کامل نشد (' + removedFromChannel + '/' + messageIds.length + '). ممکن است پیام به‌دلیل محدودیت زمانی تلگرام یا نداشتن مجوز حذف باقی مانده باشد.';
    } else {
      response += '\n✅ پیام‌های منتشرشده از کانال هم حذف شدند.';
    }
  } else if (previousStatus === 'published') {
    response += '\n⚠️ شناسهٔ پیام کانال ثبت نشده است؛ پست قبلی ممکن است در خود کانال باقی مانده باشد.';
  }
  clearSession_(actorId);
  return sendPlatformText_(chatId, response, remixManagementKeyboard_(actorId));
}

function handleDeleteRemixInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};

  if (session.step === 'select') {
    if (text === '⬅️ صفحهٔ قبل') return renderDeleteRemixList_(chatId, userId, Number(data.page || 0) - 1, '');
    if (text === '➡️ صفحهٔ بعد') return renderDeleteRemixList_(chatId, userId, Number(data.page || 0) + 1, '');
    const prefix = '🗑️ ';
    const marker = text.indexOf('. ');
    if (text.indexOf(prefix) !== 0 || marker < prefix.length) {
      return sendPlatformText_(chatId, 'یک ریمیکس را از فهرست انتخاب کنید.');
    }
    const index = Number(text.slice(prefix.length, marker)) - 1;
    const remixId = (data.remix_ids || [])[index];
    const remix = remixId && getRecord_('Remixes', String(remixId));
    if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) {
      return renderDeleteRemixList_(chatId, userId, Number(data.page || 0), 'فهرست تغییر کرده؛ دوباره انتخاب کنید.');
    }
    const confirmSession = saveSession_(userId, 'delete_remix', 'confirm', {
      remix_id: String(remix.remix_id), title: String(remix.title || remix.remix_id),
      status: String(remix.status || ''), page: Number(data.page || 0)
    });
    const warning = remix.channel_message_id || remix.demo_message_id
      ? '\nدر صورت امکان، پیام‌های منتشرشدهٔ کانال هم حذف می‌شوند؛ اگر تلگرام اجازه ندهد، ریمیکس از فهرست ربات حذف می‌شود ولی ممکن است پیام کانال باقی بماند.'
      : '';
    return sendPlatformText_(chatId, 'حذف «' + truncateText_(remix.title || remix.remix_id, 80) + '» با وضعیت «' + remixStatusLabel_(remix.status) + '» تأیید شود؟' + warning, sessionKeyboard_(confirmSession));
  }

  if (session.step === 'confirm') {
    if (text === '❌ لغو حذف') {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'حذف لغو شد.', remixManagementKeyboard_(userId));
    }
    if (text !== '🗑️ تأیید حذف') return sendPlatformText_(chatId, 'برای حذف «🗑️ تأیید حذف» را بزنید یا «❌ لغو حذف» را انتخاب کنید.');
    const remix = getRecord_('Remixes', String(data.remix_id || ''));
    if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'ریمیکس دیگر در دسترس نیست یا دسترسی تغییر کرده است.', remixManagementKeyboard_(userId));
    }
    return softDeleteRemix_(chatId, userId, remix.remix_id);
  }
  return sendPlatformText_(chatId, 'مرحلهٔ حذف ریمیکس نامشخص است. /cancel را بفرستید.');
}

const MANAGE_REMIX_PAGE_SIZE_ = 10;

function showMyRemixes_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  return renderManageRemixes_(chatId, userId, 0, '');
}

function renderManageRemixes_(chatId, userId, page, notice) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const remixes = manageableRemixes_(userId);
  if (!remixes.length) {
    clearSession_(userId);
    return sendPlatformText_(chatId, notice || 'ریمیکسی در کانال‌های مشترک ثبت نشده است.', remixManagementKeyboard_(userId));
  }
  const pageCount = Math.ceil(remixes.length / MANAGE_REMIX_PAGE_SIZE_);
  const currentPage = Math.min(Math.max(0, Number(page) || 0), pageCount - 1);
  const start = currentPage * MANAGE_REMIX_PAGE_SIZE_;
  const pageRemixes = remixes.slice(start, start + MANAGE_REMIX_PAGE_SIZE_);
  const labels = pageRemixes.map(function (remix, index) {
    return '🎵 ' + (index + 1) + '. ' + truncateText_(remix.title || remix.remix_id, 34) + ' — ' + remixStatusLabel_(remix.status);
  });
  saveSession_(userId, 'manage_remixes', 'select', {
    page: currentPage,
    page_count: pageCount,
    remix_ids: pageRemixes.map(function (remix) { return String(remix.remix_id); }),
    remix_labels: labels
  });
  const rows = labels.map(function (label) { return [label]; });
  const navigation = [];
  if (currentPage > 0) navigation.push('⬅️ صفحهٔ قبل');
  if (currentPage + 1 < pageCount) navigation.push('➡️ صفحهٔ بعد');
  if (navigation.length) rows.push(navigation);
  rows.push(['🏠 منوی اصلی']);
  return sendPlatformText_(chatId, (notice ? notice + '\n' : '') + 'ریمیکس را برای دیدن صفحهٔ مستقل، آمار و مدیریت انتخاب کنید (' + (currentPage + 1) + '/' + pageCount + '):', replyKeyboard_(rows));
}

function handleManageRemixesInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step !== 'select') return renderManageRemixes_(chatId, userId, Number(data.page || 0), 'فهرست دوباره بارگذاری شد.');
  if (text === '⬅️ صفحهٔ قبل') return renderManageRemixes_(chatId, userId, Number(data.page || 0) - 1, '');
  if (text === '➡️ صفحهٔ بعد') return renderManageRemixes_(chatId, userId, Number(data.page || 0) + 1, '');
  const match = text.match(/^🎵\s*(\d+)\./);
  if (!match) return sendPlatformText_(chatId, 'یک ریمیکس را از فهرست انتخاب کنید.');
  const remixId = (data.remix_ids || [])[Number(match[1]) - 1];
  const remix = remixId && getRecord_('Remixes', String(remixId));
  if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) {
    return renderManageRemixes_(chatId, userId, Number(data.page || 0), 'دسترسی یا وضعیت ریمیکس تغییر کرده است.');
  }
  return showManagedRemixDetail_(chatId, userId, remix);
}

function remixDownloadMetrics_(remixId) {
  const successful = listRecords_('Downloads').filter(function (item) {
    return String(item.remix_id) === String(remixId) && String(item.status) === 'sent';
  }).length;
  let requests = 0;
  try {
    requests = listRecords_('DownloadRequests').filter(function (item) {
      return String(item.remix_id) === String(remixId);
    }).length;
  } catch (error) {
    logError_('remixDownloadMetrics_', error, '');
  }
  return { successful: successful, requests: requests };
}

function remixFileSummary_(remix) {
  return [
    'کاور: ' + (remix.cover_file_id ? 'عکس آماده' : remix.video_file_id ? 'ویدیوی کاور آماده' : 'ندارد'),
    'فایل کامل: ' + (remix.audio_file_id ? (remix.audio_file_name || (remix.audio_media_type === 'document' ? 'سند صوتی' : 'فایل صوتی')) : 'ندارد'),
    'دمو: ' + (remix.demo_file_id ? (remix.demo_media_type === 'voice' ? 'Voice آماده' : 'Audio آماده') : 'ندارد'),
    'ویدیوی مکمل: ' + (remix.video_url || 'ندارد')
  ].join('\n');
}

function showManagedRemixDetail_(chatId, userId, remix) {
  if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) return showAccessDenied_(chatId);
  const metrics = remixDownloadMetrics_(remix.remix_id);
  const channel = getRecord_('Channels', String(remix.channel_id));
  const createdBy = String(remix.created_by || remix.owner_id || '');
  const updatedBy = String(remix.updated_by || '');
  const lines = [
    '🎵 ' + String(remix.title || 'بدون عنوان'),
    'آرتیست: ' + (parseArtistNames_(remix.artist || '').join(' & ') || '—'),
    'جزئیات: ' + (remix.description || '—'),
    'کانال: ' + (channel && (channel.display_name || channel.channel_id) || remix.channel_id),
    'وضعیت: ' + remixStatusLabel_(remix.status),
    remix.created_at ? 'ایجاد: ' + tehranDateTimeLabel_(asDate_(remix.created_at)) : '',
    remix.status === 'scheduled' && scheduledPublishDateForRemix_(remix.remix_id)
      ? 'زمان انتشار: ' + tehranDateTimeLabel_(scheduledPublishDateForRemix_(remix.remix_id)) + ' (Asia/Tehran)' : '',
    createdBy ? 'ایجادکننده: ' + (createdBy === String(getOwnerId_()) ? 'سازنده' : createdBy === getPashaUserId_() ? 'Pasha' : createdBy) : '',
    updatedBy ? 'آخرین ویرایش: ' + (updatedBy === String(getOwnerId_()) ? 'سازنده' : updatedBy === getPashaUserId_() ? 'Pasha' : updatedBy) : '',
    remixFileSummary_(remix),
    'درخواست‌های دانلود: ' + metrics.requests,
    'دانلودهای موفق: ' + metrics.successful
  ].filter(Boolean).join('\n');

  const cover = remix.cover_file_id ? { method: 'sendPhoto', key: 'photo', id: remix.cover_file_id } :
    (remix.video_file_id ? { method: 'sendVideo', key: 'video', id: remix.video_file_id } : null);
  if (cover) {
    try {
      const payload = { chat_id: chatId };
      payload[cover.key] = cover.id;
      payload.caption = truncateText_(String(remix.title || '') + ' — کاور ریمیکس', 180);
      telegramRequest_(cover.method, payload);
    } catch (error) {
      logError_('showManagedRemixCover_', error, '');
    }
  }
  saveSession_(userId, 'remix_detail', 'manage', { remix_id: String(remix.remix_id), manage: true });
  const buttons = [];
  if (remix.status === 'draft' || remix.status === 'scheduled') buttons.push(['📢 انتشار اکنون', '📅 زمان‌بندی']);
  buttons.push(['✏️ ویرایش', '🗑 حذف']);
  buttons.push(['⬅️ فهرست ریمیکس‌ها']);
  return sendPlatformText_(chatId, lines, replyKeyboard_(buttons));
}

function handleRemixDetailInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  const data = session.data || {};
  const text = String(message.text || '').trim();
  const remix = getRecord_('Remixes', String(data.remix_id || ''));
  if (!remix || remix.status === 'deleted') return sendPlatformText_(chatId, 'این ریمیکس دیگر در دسترس نیست.');

  if (data.manage) {
    if (!canManageRemix_(userId, remix)) return showAccessDenied_(chatId);
    if (text === '⬅️ فهرست ریمیکس‌ها') return renderManageRemixes_(chatId, userId, 0, '');
    if (text === '✏️ ویرایش') return startEditRemix_(chatId, userId, remix.remix_id);
    if (text === '🗑 حذف') return startDeleteRemixById_(chatId, userId, remix.remix_id);
    if (text === '📅 زمان‌بندی') return startScheduleRemix_(chatId, userId, remix.remix_id);
    if (text === '📢 انتشار اکنون') {
      if (remix.status === 'scheduled') cancelScheduledPublishJobs_(remix.remix_id);
      return publishRemix_(chatId, userId, remix.remix_id);
    }
    return showManagedRemixDetail_(chatId, userId, remix);
  }

  if (text === '⬇️ دریافت موزیک') return downloadCurrentRemix_(chatId, userId);
  if (text.indexOf('⭐') === 0) return toggleCurrentFavorite_(chatId, userId);
  return showRemixDetails_(chatId, userId, remix);
}

function startDeleteRemixById_(chatId, userId, remixId) {
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) return showAccessDenied_(chatId);
  saveSession_(userId, 'delete_remix', 'confirm', {
    remix_id: String(remix.remix_id), title: String(remix.title || remix.remix_id),
    status: String(remix.status || ''), page: 0
  });
  const warning = remix.channel_message_id || remix.demo_message_id
    ? '\nپیام‌های منتشرشدهٔ کانال نیز در صورت امکان حذف می‌شوند.' : '';
  return sendPlatformText_(chatId, 'حذف «' + truncateText_(remix.title || remix.remix_id, 80) + '» تأیید شود؟' + warning, sessionKeyboard_({
    state: 'delete_remix', step: 'confirm', data: { remix_id: String(remix.remix_id) }
  }));
}

function editRemixKeyboard_(session) {
  const data = session && session.data || {};
  if (session && session.step === 'field') return replyKeyboard_([
    ['✏️ عنوان', '🎤 آرتیست'], ['🎚 ریمیکسر', '📝 جزئیات'], ['🔗 لینک‌ها', '🖼 کاور'], ['🎧 فایل کامل', '🎞 دمو'], ['🏠 منوی اصلی', '❌ لغو عملیات']
  ]);
  if (session && session.step === 'value') {
    if (data.field === 'cover') return replyKeyboard_([['بدون کاور'], ['⏭ بدون تغییر'], ['🏠 منوی اصلی', '❌ لغو عملیات']]);
    if (data.field === 'audio' || data.field === 'demo') return replyKeyboard_([['🗑 حذف فایل'], ['⏭ بدون تغییر'], ['🏠 منوی اصلی', '❌ لغو عملیات']]);
    return replyKeyboard_([['/clear'], ['🏠 منوی اصلی', '❌ لغو عملیات']]);
  }
  return replyKeyboard_(keyboardRemoveRow_());
}

function startEditRemix_(chatId, userId, remixId) {
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) return showAccessDenied_(chatId);
  saveSession_(userId, 'edit_remix', 'field', { remix_id: String(remix.remix_id) });
  return sendPlatformText_(chatId, 'بخش موردنظر را برای ویرایش انتخاب کنید. تغییرات در آرشیو مشترک ذخیره می‌شوند.', editRemixKeyboard_({ step: 'field', data: { remix_id: remixId } }));
}

function refreshPublishedRemix_(remix) {
  if (!remix || remix.status !== 'published' || !remix.channel_id || !remix.channel_message_id) return true;
  ensureRemixPublicCode_(remix);
  const caption = formatRemixCaption_(remix);
  try {
    const media = remix.video_file_id ? { type: 'video', media: remix.video_file_id, caption: caption, parse_mode: 'HTML' } :
      (remix.cover_file_id ? { type: 'photo', media: remix.cover_file_id, caption: caption, parse_mode: 'HTML' } : null);
    if (media && (remix.published_media_type === 'photo' || remix.published_media_type === 'video')) {
      telegramRequest_('editMessageMedia', {
        chat_id: remix.channel_id,
        message_id: Number(remix.channel_message_id),
        media: media
      });
    } else if (remix.published_media_type === 'text') {
      telegramRequest_('editMessageText', {
        chat_id: remix.channel_id,
        message_id: Number(remix.channel_message_id),
        text: caption,
        parse_mode: 'HTML'
      });
    } else {
      telegramRequest_('editMessageCaption', {
        chat_id: remix.channel_id,
        message_id: Number(remix.channel_message_id),
        caption: caption,
        parse_mode: 'HTML'
      });
    }
    return true;
  } catch (error) {
    logError_('refreshPublishedRemix_', error, '');
    return false;
  }
}

function handleEditRemixInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  const remix = getRecord_('Remixes', String(data.remix_id || ''));
  if (!remix || remix.status === 'deleted' || !canManageRemix_(userId, remix)) return showAccessDenied_(chatId);

  if (session.step === 'field') {
    const fields = {
      '✏️ عنوان': 'title', '🎤 آرتیست': 'artist', '🎚 ریمیکسر': 'remixer_name', '📝 جزئیات': 'description',
      '🔗 لینک‌ها': 'links', '🖼 کاور': 'cover', '🎧 فایل کامل': 'audio', '🎞 دمو': 'demo'
    };
    if (!fields[text]) return sendPlatformText_(chatId, 'یکی از فیلدها را با دکمه انتخاب کنید.', editRemixKeyboard_(session));
    data.field = fields[text];
    saveSession_(userId, 'edit_remix', 'value', data);
    const prompts = {
      title: 'عنوان جدید را وارد کنید.',
      artist: 'نام‌های آرتیست را هرکدام در یک خط وارد کنید.',
      remixer_name: 'نام ریمیکسر را وارد کنید؛ برای پاک‌کردن /clear بفرستید.',
      description: 'جزئیات جدید را وارد کنید؛ برای پاک‌کردن /clear بفرستید.',
      links: 'تا ۸ لینک جدید را هرکدام در یک خط وارد کنید؛ مثلاً «YouTube | https://youtube.com/…» یا /clear بفرستید.',
      cover: 'کاور جدید را به‌صورت عکس یا ویدیو بفرستید؛ «بدون کاور» آن را پاک می‌کند.',
      audio: 'فایل کامل جدید را به‌صورت Audio یا فایل صوتی بفرستید؛ «🗑 حذف فایل» آن را پاک می‌کند.',
      demo: 'دموی جدید را به‌صورت Audio یا Voice بفرستید؛ «🗑 حذف فایل» آن را پاک می‌کند.'
    };
    return sendPlatformText_(chatId, prompts[data.field], editRemixKeyboard_({ step: 'value', data: data }));
  }

  if (session.step !== 'value') return startEditRemix_(chatId, userId, remix.remix_id);
  const field = String(data.field || '');
  if (field === 'title') {
    if (!text || text === '/clear') return sendPlatformText_(chatId, 'عنوان نمی‌تواند خالی باشد.');
    remix.title = truncateText_(text, 120);
  } else if (field === 'remixer_name') {
    remix.remixer_name = text === '/clear' ? '' : truncateText_(text, 80);
  } else if (field === 'artist') {
    const artists = parseArtistNames_(message.text || '');
    const error = artistSelectionError_(artists);
    if (error) return sendPlatformText_(chatId, error);
    remix.artist = artists.join('\n');
    rememberArtistNames_(remix.owner_id, userId, artists);
  } else if (field === 'description') {
    remix.description = text === '/clear' ? '' : truncateText_(text, 500);
  } else if (field === 'links') {
    if (text === '/clear') remix.additional_links_json = '[]';
    else {
      const links = parsePostLinkInput_(message.text || '');
      if (!links || !links.length) return sendPlatformText_(chatId, 'حداکثر ۸ لینک HTTPS معتبر بفرستید یا /clear کنید.');
      remix.additional_links_json = JSON.stringify(links);
    }
  } else if (field === 'cover') {
    if (text === '⏭ بدون تغییر') return showManagedRemixDetail_(chatId, userId, remix);
    if (message.photo && message.photo.length) {
      remix.cover_file_id = message.photo[message.photo.length - 1].file_id;
      remix.video_file_id = '';
    } else if (message.video) {
      remix.video_file_id = message.video.file_id;
      remix.cover_file_id = '';
    } else if (text === 'بدون کاور' || text === '/clear') {
      remix.cover_file_id = '';
      remix.video_file_id = '';
    } else return sendPlatformText_(chatId, 'عکس، ویدیو یا «بدون کاور» بفرستید.');
  } else if (field === 'audio') {
    if (text === '⏭ بدون تغییر') return showManagedRemixDetail_(chatId, userId, remix);
    if (text === '🗑 حذف فایل') {
      remix.audio_file_id = '';
      remix.audio_file_name = '';
      remix.audio_duration = '';
      remix.audio_media_type = '';
    } else {
      const audio = message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null);
      if (!audio) return sendPlatformText_(chatId, 'فایل صوتی معتبر بفرستید یا «🗑 حذف فایل» را انتخاب کنید.');
      remix.audio_file_id = audio.file_id;
      remix.audio_file_name = audio.file_name || audio.title || '';
      remix.audio_duration = audio.duration || '';
      remix.audio_media_type = message.audio ? 'audio' : 'document';
    }
  } else if (field === 'demo') {
    if (text === '⏭ بدون تغییر') return showManagedRemixDetail_(chatId, userId, remix);
    if (text === '🗑 حذف فایل') {
      remix.demo_file_id = '';
      remix.demo_media_type = '';
      remix.demo_mode = 'none';
    } else {
      const demo = message.voice || message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null);
      if (!demo) return sendPlatformText_(chatId, 'دموی معتبر به‌صورت Audio یا Voice بفرستید یا «🗑 حذف فایل» را انتخاب کنید.');
      remix.demo_file_id = demo.file_id;
      remix.demo_media_type = message.voice ? 'voice' : 'audio';
      remix.demo_mode = 'manual';
    }
  } else {
    return showAccessDenied_(chatId);
  }

  remix.updated_at = new Date();
  remix.updated_by = String(userId);
  saveRecord_('Remixes', remix);
  const publishedUpdated = refreshPublishedRemix_(remix);
  clearSession_(userId);
  if (remix.status === 'published' && !publishedUpdated) {
    sendPlatformText_(chatId, '✅ آرشیو مشترک به‌روزرسانی شد، اما پست کانال تغییر نکرد؛ محدودیت یا مجوز تلگرام را بررسی کنید.');
  } else {
    sendPlatformText_(chatId, '✅ تغییر در آرشیو مشترک ذخیره شد.' + (remix.status === 'published' ? ' پست کانال نیز به‌روزرسانی شد.' : ''));
  }
  return showManagedRemixDetail_(chatId, userId, remix);
}

function demoManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P9')) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, 'مدیریت دمو\nدموی دستی در روند آپلود پشتیبانی می‌شود. ساخت خودکار کلیپ صوتی به سرویس پردازش مانند Cloud Run/FFmpeg نیاز دارد؛ Apps Script به‌تنهایی فایل صوتی را برش نمی‌دهد.', remixerKeyboard_(userId));
}


const FORWARDED_REMIX_MAX_LINKS_ = 8;

function forwardedChannelOrigin_(message) {
  const origin = message && message.forward_origin;
  if (origin && origin.type === 'channel' && origin.chat) {
    return {
      chat_id: String(origin.chat.id || ''),
      title: String(origin.chat.title || origin.chat.username || ''),
      username: String(origin.chat.username || ''),
      message_id: String(origin.message_id || '')
    };
  }
  const chat = message && message.forward_from_chat;
  if (chat && (chat.type === 'channel' || chat.type === 'supergroup')) {
    return {
      chat_id: String(chat.id || ''),
      title: String(chat.title || chat.username || ''),
      username: String(chat.username || ''),
      message_id: String(message.forward_from_message_id || '')
    };
  }
  return null;
}

function startRemixForwardImport_(chatId, userId) {
  const actorId = String(userId);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P1')) return showAccessDenied_(chatId);
  const channels = listAccessibleChannels_(actorId);
  if (!channels.length) return sendPlatformText_(chatId, 'برای واردکردن ریمیکس ابتدا یک کانال فعال و قابل‌دسترسی متصل کنید.', remixManagementKeyboard_(actorId));
  const data = { owner_id: actorId, channel_id: '' };
  if (channels.length === 1) {
    data.channel_id = String(channels[0].channel_id);
    return promptRemixForwardMessage_(chatId, actorId, data, 'کانال مقصد: ' + String(channels[0].display_name || channels[0].channel_id) + '\n');
  }
  data.channel_choices = channels.map(function (channel) {
    return { id: String(channel.channel_id), label: '📢 ' + String(channel.channel_id) + ' — ' + String(channel.display_name || channel.channel_id) };
  });
  saveSession_(actorId, 'import_remix', 'channel', data);
  sendPlatformText_(chatId, 'کانال مقصد را برای ریمیکس واردشده انتخاب کنید:', replyKeyboard_(
    data.channel_choices.map(function (item) { return [item.label]; })
  ));
}

function promptRemixForwardMessage_(chatId, userId, data, notice) {
  saveSession_(userId, 'import_remix', 'forward_message', data);
  return sendPlatformText_(chatId,
    (notice || '') + 'حالا یک پیام ریمیکس را از کانال فوروارد کنید. کپشن، آرتیست‌ها، لینک‌ها و رسانهٔ همان پیام استخراج می‌شود؛ اطلاعات را دستی وارد نکنید.',
    sessionKeyboard_({ state: 'import_remix', step: 'forward_message', data: data })
  );
}

function forwardedRemixField_(line) {
  const colon = String(line || '').search(/[:：]/);
  if (colon < 0) return null;
  const rawLabel = String(line).slice(0, colon)
    .replace(/^[^A-Za-z\u0600-\u06FF]*/, '').trim().toLowerCase()
    .replace(/[\s\u200c\u200f_-]+/g, '');
  const value = String(line).slice(colon + 1).trim();
  const aliases = {
    title: ['title', 'song', 'track', 'نامآهنگ', 'نامموزیک', 'عنوان'],
    artist: ['artist', 'artists', 'آرتیست', 'آرتیستها', 'هنرمند', 'هنرمندان', 'خواننده'],
    remixer: ['remixer', 'ریمیکسر'],
    description: ['details', 'description', 'story', 'توضیحات', 'شرح', 'داستان', 'قصه'],
    hashtags: ['hashtag', 'hashtags', 'هشتگ', 'هشتگها'],
    links: ['link', 'links', 'لینک', 'لینکها'],
    ignore: ['remixchannelid', 'channelid', 'شناسهکانال']
  };
  const key = Object.keys(aliases).filter(function (candidate) {
    return aliases[candidate].indexOf(rawLabel) !== -1;
  })[0];
  return key ? { key: key, value: value } : null;
}

function forwardedArtistLine_(line) {
  let value = String(line || '').trim().replace(/^[•▪▫\-–—]+\s*/, '');
  if (!value) return '';
  const hashOnly = value.match(/^#([\p{L}\p{N}_]+)$/u);
  if (hashOnly) return hashOnly[1].replace(/_+/g, ' ').trim();
  value = value.replace(/\s*[—–-]\s*#[\p{L}\p{N}_]+\s*$/u, '');
  value = value.replace(/\s*\(#[\p{L}\p{N}_]+\)\s*$/u, '');
  return value.trim();
}

function forwardedRemixLinks_(message, text, origin) {
  const links = [];
  const seen = Object.create(null);
  const add = function (label, url) {
    const link = normalizePostLink_({ label: label, url: url }, 'Link');
    if (!link) return;
    const key = link.url.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    links.push(link);
  };
  const entities = (message && (message.caption_entities || message.entities)) || [];
  entities.forEach(function (entity) {
    if (!entity || (entity.type !== 'url' && entity.type !== 'text_link')) return;
    const label = String(text || '').substring(Number(entity.offset || 0), Number(entity.offset || 0) + Number(entity.length || 0));
    add(label, entity.type === 'text_link' ? entity.url : label);
  });
  String(text || '').replace(/\r/g, '').split('\n').forEach(function (line) {
    const parsed = parsePostLinkInput_(line);
    if (parsed) parsed.forEach(function (link) { add(link.label, link.url); });
    const matches = line.match(/https:\/\/[^\s<>]+/ig) || [];
    matches.forEach(function (candidate) {
      const url = candidate.replace(/[),.;!?\]}]+$/g, '');
      const position = line.indexOf(candidate);
      const prefix = line.slice(0, position).replace(/[\s:|·—–-]+$/g, '').trim();
      const label = prefix ? prefix.split(/\s+/).pop() : linkHostLabel_(url);
      add(label, url);
    });
  });
  if (origin && origin.username && origin.message_id) {
    add('Source post', 'https://t.me/' + origin.username + '/' + origin.message_id);
  }
  return links.slice(0, FORWARDED_REMIX_MAX_LINKS_);
}

function parseForwardedRemixMessage_(message, origin) {
  const text = String(message && (message.caption || message.text) || '').replace(/\r/g, '').trim();
  const result = {
    title: '', artist: [], remixer_name: '', description: '', hashtags: '', additional_links: [],
    cover_file_id: '', video_file_id: '', audio_file_id: '', audio_file_name: '', audio_duration: '',
    audio_media_type: '', audio_post_mode: '',
    demo_file_id: '', demo_media_type: '', demo_mode: 'none', publish_audio_as_post: false
  };
  let section = '';
  const descriptionLines = [];
  const explicitHashtags = [];
  const lines = text.split('\n').map(function (line) { return line.trim(); });
  lines.forEach(function (line) {
    if (!line) return;
    const field = forwardedRemixField_(line);
    if (field) {
      section = field.key === 'remixer' ? '' : field.key;
      if (field.key === 'title' && field.value) result.title = field.value;
      else if (field.key === 'artist') {
        if (field.value) result.artist = result.artist.concat(parseArtistNames_([forwardedArtistLine_(field.value)]));
      } else if (field.key === 'remixer' && field.value) result.remixer_name = field.value;
      else if (field.key === 'description' && field.value) descriptionLines.push(field.value);
      else if (field.key === 'hashtags' && field.value) explicitHashtags.push(field.value);
      return;
    }
    if (/^new\s+remix\s+release$/i.test(line.replace(/^[^A-Za-z]+/, ''))) return;
    if (section === 'artist') {
      const artist = forwardedArtistLine_(line);
      if (artist) result.artist = result.artist.concat(parseArtistNames_([artist]));
      return;
    }
    if (section === 'description') {
      if (!/^https:\/\//i.test(line) && !/^#[\p{L}\p{N}_]+(?:\s+#[\p{L}\p{N}_]+)*$/u.test(line)) descriptionLines.push(line);
      return;
    }
    if (section === 'hashtags') {
      explicitHashtags.push(line);
      return;
    }
    if (section === 'links' || section === 'ignore' || section === 'remixer') return;
    if (line.charAt(0) === '#') {
      explicitHashtags.push(line);
      return;
    }
    if (!result.title) {
      const titleMatch = line.match(/^(?:🎵\s*)?(.+?)\s*[–—-]\s*remix$/i);
      result.title = titleMatch ? titleMatch[1].trim() : line.replace(/^🎵\s*/, '').trim();
      return;
    }
    if (!/^https:\/\//i.test(line)) descriptionLines.push(line);
  });

  if (!result.title) {
    const audio = message && (message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null));
    const fileName = audio && String(audio.file_name || '').replace(/\.[^.]+$/, '');
    result.title = String(audio && audio.title || fileName || 'Forwarded remix ' + String(origin && origin.message_id || message.message_id || '')).trim();
  }
  if (!result.artist.length && message && message.audio && message.audio.performer) {
    result.artist = parseArtistNames_([message.audio.performer]);
  }
  result.artist = parseArtistNames_(result.artist).map(function (artist) {
    return truncateText_(artist, MAX_ARTIST_NAME_LENGTH_);
  });
  result.artist = parseArtistNames_(result.artist).slice(0, MAX_ARTISTS_PER_REMIX_);
  result.title = truncateText_(result.title, 120);
  result.remixer_name = truncateText_(result.remixer_name, 60);
  result.description = truncateText_(descriptionLines.join('\n').trim(), 500);

  const artistTags = Object.create(null);
  result.artist.forEach(function (artist) { artistTags[artistHashtag_(artist).toLowerCase()] = true; });
  const allTags = (text.match(/#[\p{L}\p{N}_]+/gu) || []).concat(explicitHashtags.join(' ').match(/#[\p{L}\p{N}_]+/gu) || []);
  const savedTags = [];
  const seenTags = Object.create(null);
  allTags.forEach(function (tag) {
    const key = tag.toLowerCase();
    if (artistTags[key] || seenTags[key]) return;
    seenTags[key] = true;
    savedTags.push(tag);
  });
  result.hashtags = savedTags.join(' ');
  result.additional_links = forwardedRemixLinks_(message, text, origin);

  const photo = message && message.photo;
  if (photo && photo.length) result.cover_file_id = String(photo[photo.length - 1].file_id || '');
  else if (message && message.video) result.video_file_id = String(message.video.file_id || '');
  const audio = message && (message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null));
  if (audio) {
    result.audio_file_id = String(audio.file_id || '');
    result.audio_file_name = String(audio.file_name || audio.title || '');
    result.audio_duration = audio.duration || '';
    result.audio_media_type = message.audio ? 'audio' : 'document';
    result.audio_post_mode = 'channel_post';
    result.publish_audio_as_post = true;
  } else if (message && message.voice) {
    result.demo_file_id = String(message.voice.file_id || '');
    result.demo_media_type = 'voice';
    result.demo_mode = 'manual';
  }
  return result;
}

function handleRemixForwardImport_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};

  if (session.step === 'channel') {
    const choice = (data.channel_choices || []).filter(function (item) { return item.label === text; })[0];
    if (!choice) return sendPlatformText_(chatId, 'یکی از کانال‌های نمایش‌داده‌شده را انتخاب کنید.');
    const channel = getRecord_('Channels', String(choice.id));
    if (!channel || channel.status !== 'active' || !canAccessChannel_(userId, channel)) return sendPlatformText_(chatId, 'کانال انتخاب‌شده دیگر در دسترس نیست.');
    data.channel_id = String(choice.id);
    return promptRemixForwardMessage_(chatId, userId, data, '');
  }

  if (session.step === 'forward_message') {
    const origin = forwardedChannelOrigin_(message);
    if (!origin) return sendPlatformText_(chatId, 'این پیام فورواردشده از کانال نیست. یک پست کانال را مستقیماً به همین گفتگو فوروارد کنید.');
    const channel = getRecord_('Channels', String(data.channel_id || ''));
    if (!channel || channel.status !== 'active' || !canAccessChannel_(userId, channel)) return showAccessDenied_(chatId);
    const imported = parseForwardedRemixMessage_(message, origin);
    if (imported.demo_file_id && !isOwner_(userId) && !hasPermission_(userId, 'P9')) {
      return sendPlatformText_(chatId, 'این فوروارد یک Voice دمو دارد و برای واردکردن آن مجوز P9 لازم است.');
    }
    const draftData = Object.assign({}, imported, {
      owner_id: userId,
      channel_id: String(channel.channel_id),
      access_level: 'free',
      ad_id: '',
      instagram_url: '',
      remixer_telegram: ''
    });
    const remix = saveRemixDraft_(userId, draftData);
    const choiceSession = saveSession_(userId, 'import_remix', 'choice', {
      remix_id: String(remix.remix_id), title: String(remix.title),
      publish_audio_as_post: Boolean(imported.publish_audio_as_post), source_channel: origin.title || origin.chat_id
    });
    const artists = parseArtistNames_(remix.artist).map(function (artist) {
      return artist + (artistHashtag_(artist) ? ' — ' + artistHashtag_(artist) : '');
    }).join('\n') || '—';
    const media = imported.audio_file_id ? 'Audio' : imported.demo_file_id ? 'Voice' : imported.video_file_id ? 'Video' : imported.cover_file_id ? 'Photo' : 'Text';
    return sendPlatformText_(chatId,
      '✅ از «' + (origin.title || origin.chat_id) + '» دریافت و در فهرست ریمیکس‌های شما به‌صورت پیش‌نویس ثبت شد.\n\n' +
      '🎵 ' + remix.title + ' — Remix\n🎤 Artist:\n' + artists +
      '\n📝 Details: ' + (remix.description || '—') +
      (remix.hashtags ? '\n🏷 ' + remix.hashtags : '') +
      '\n📎 رسانه: ' + media + '\nشناسهٔ پیش‌نویس: ' + remix.remix_id + '\n\nفقط ذخیره شود یا همین حالا در کانال مقصد منتشر شود؟',
      sessionKeyboard_(choiceSession)
    );
  }

  if (session.step === 'choice') {
    const remix = getRecord_('Remixes', String(data.remix_id || ''));
    if (!remix || remix.status !== 'draft' || !canManageRemix_(userId, remix)) {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'پیش‌نویس پیدا نشد یا دیگر در دسترس نیست.', remixManagementKeyboard_(userId));
    }
    if (text === '💾 فقط ثبت در فهرست') {
      clearSession_(userId);
      return sendPlatformText_(chatId, '✅ «' + remix.title + '» به‌صورت پیش‌نویس ذخیره شد و در کانال منتشر نشد.', remixManagementKeyboard_(userId));
    }
    if (text === '📢 انتشار در کانال') {
      return publishRemix_(chatId, userId, remix.remix_id, { importedAudioAsPost: Boolean(data.publish_audio_as_post) });
    }
    return sendPlatformText_(chatId, '«💾 فقط ثبت در فهرست» یا «📢 انتشار در کانال» را انتخاب کنید.');
  }
  return sendPlatformText_(chatId, 'مرحلهٔ واردکردن با فوروارد نامشخص است. /cancel را بفرستید.');
}


function handleSupportTicketInput_(message, session) {
  const userId = String(message.from.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'scope') {
    const choice = (data.scope_choices || []).filter(function (scope) { return scope.label === text; })[0];
    if (!choice) return sendPlatformText_(message.chat.id, 'یکی از حوزه‌های نمایش‌داده‌شده را انتخاب کنید.');
    data.owner_id = String(choice.id || '');
    delete data.scope_choices;
    saveSession_(userId, 'support_ticket', 'category', data);
    return sendPlatformText_(message.chat.id, 'دستهٔ درخواست پشتیبانی را وارد کنید (مثلاً پرداخت، دانلود یا گزارش مشکل).');
  }
  if (session.step === 'category') {
    data.category = text || 'سایر موارد';
    saveSession_(userId, 'support_ticket', 'subject', data);
    return sendPlatformText_(message.chat.id, 'یک عنوان کوتاه برای درخواست وارد کنید.');
  }
  if (session.step === 'subject') {
    if (!text) return sendPlatformText_(message.chat.id, 'عنوان درخواست خالی است.');
    data.subject = text;
    saveSession_(userId, 'support_ticket', 'message', data);
    return sendPlatformText_(message.chat.id, 'شرح درخواست خود را بنویسید.');
  }
  if (session.step === 'message') {
    if (!text && !message.photo && !message.document) return sendPlatformText_(message.chat.id, 'متن یا فایل درخواست را ارسال کنید.');
    const ticketId = newId_();
    appendRecord_('SupportTickets', {
      ticket_id: ticketId, user_id: userId, category: data.category,
      status: 'open', assigned_to: '', subject: data.subject,
      owner_id: String(data.owner_id || getOwnerId_() || ''),
      created_at: new Date(), updated_at: new Date()
    });
    appendRecord_('TicketMessages', {
      message_id: newId_(), ticket_id: ticketId, sender_id: userId,
      text: text, file_id: message.photo && message.photo.length ? message.photo[message.photo.length - 1].file_id : (message.document ? message.document.file_id : ''),
      created_at: new Date()
    });
    logActivity_(userId, 'support', 'create_ticket', ticketId, 'ok', { category: data.category });
    const recipients = {};
    const ticketOwnerId = String(data.owner_id || getOwnerId_() || '');
    const superOwnerId = String(getOwnerId_() || '');
    if (ticketOwnerId && (isOwner_(ticketOwnerId) || hasPermission_(ticketOwnerId, 'P3'))) recipients[ticketOwnerId] = true;
    if (superOwnerId) recipients[superOwnerId] = true;
    Object.keys(recipients).forEach(function (recipientId) {
      try {
        sendPlatformText_(Number(recipientId), 'درخواست پشتیبانی جدید\nشناسه: ' + ticketId + '\nکاربر: ' + userId + '\nدسته: ' + data.category + '\nعنوان: ' + data.subject,
          isOwner_(recipientId) ? ownerKeyboard_() : remixerKeyboard_(recipientId));
      } catch (error) {
        logError_('notify_support', error, '');
      }
    });
    clearSession_(userId);
    return sendPlatformText_(message.chat.id, '✅ درخواست پشتیبانی ثبت شد. شناسه: ' + ticketId, userKeyboard_(userId));
  }
}

function canAccessSupportTicket_(actorId, ticket) {
  if (!ticket) return false;
  if (isOwner_(actorId)) return true;
  return hasPermission_(actorId, 'P3')
    && String(ticket.owner_id || '') === String(actorId)
    && userBelongsToTenantAudience_(ticket.user_id, actorId);
}

function showOpenSupportTickets_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P3')) return showAccessDenied_(chatId);
  const tickets = listRecords_('SupportTickets').filter(function (ticket) {
    return ticket.status === 'open' && canAccessSupportTicket_(userId, ticket);
  }).slice(-30).reverse();
  const text = tickets.length ? tickets.map(function (ticket) {
    return '• ' + ticket.ticket_id + ' — ' + ticket.subject + ' — ' + ticket.category + ' — user ' + ticket.user_id;
  }).join('\n') : 'درخواست بازی در محدودهٔ دسترسی شما وجود ندارد.';
  sendPlatformText_(chatId, text, isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
}

function startSupportReply_(chatId, actorId) {
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P3')) return showAccessDenied_(chatId);
  saveSession_(actorId, 'support_reply', 'ticket_id', {});
  sendPlatformText_(chatId, 'شناسهٔ تیکت باز را وارد کنید.');
}

function handleSupportReplyInput_(message, session) {
  const actorId = String(message.from.id);
  if (!isOwner_(actorId) && !hasPermission_(actorId, 'P3')) return showAccessDenied_(message.chat.id);
  const data = session.data || {};
  const text = String(message.text || '').trim();
  if (session.step === 'ticket_id') {
    const ticket = getRecord_('SupportTickets', text);
    if (!ticket || ticket.status !== 'open' || !canAccessSupportTicket_(actorId, ticket)) return sendPlatformText_(message.chat.id, 'تیکت باز پیدا نشد یا خارج از محدودهٔ دسترسی شماست.');
    data.ticket_id = text;
    data.user_id = String(ticket.user_id);
    saveSession_(actorId, 'support_reply', 'reply', data);
    return sendPlatformText_(message.chat.id, 'پاسخ خود را وارد کنید.');
  }
  if (session.step === 'reply') {
    if (!text) return sendPlatformText_(message.chat.id, 'متن پاسخ خالی است.');
    const ticket = getRecord_('SupportTickets', data.ticket_id);
    if (!ticket || ticket.status !== 'open' || !canAccessSupportTicket_(actorId, ticket)) return showAccessDenied_(message.chat.id);
    appendRecord_('TicketMessages', {
      message_id: newId_(), ticket_id: data.ticket_id,
      sender_id: actorId, text: text, file_id: '', created_at: new Date()
    });
    ticket.updated_at = new Date();
    saveRecord_('SupportTickets', ticket);
    logActivity_(actorId, 'support', 'reply', data.ticket_id, 'ok', {});
    clearSession_(actorId);
    const recipientId = String(ticket.user_id);
    sendPlatformText_(Number(recipientId), '💬 پاسخ پشتیبانی:\n' + text, userKeyboard_(recipientId));
    return sendPlatformText_(message.chat.id, '✅ پاسخ برای کاربر ارسال شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  }
}


const USER_MENU_ROWS_ = Object.freeze([
  ['🎵 ریمیکس‌های جدید', '🔥 ریمیکس‌های پرطرفدار'],
  ['👑 ریمیکس‌های VIP', '🔎 جست‌وجوی موزیک'],
  ['🎤 جست‌وجو بر اساس آرتیست'],
  ['📥 دانلودهای من', '⭐ علاقه‌مندی‌های من'],
  ['👑 عضویت VIP', '👤 حساب کاربری من'],
  ['📢 کانال‌های ما', '💬 پشتیبانی'],
  ['🏠 منوی اصلی']
]);

const OWNER_MENU_ROWS_ = Object.freeze([
  ['📊 داشبورد مرکزی', '🧑‍🎤 مدیریت Pasha'],
  ['🛡 دسترسی Pasha', '📢 مدیریت کانال‌ها'],
  ['🎵 مدیریت تمام ریمیکس‌ها', '👥 مدیریت کاربران'],
  ['📣 مدیریت تبلیغات', '👑 مدیریت VIP'],
  ['📤 ارسال پیام همگانی', '📋 وضعیت پیام‌ها'],
  ['📈 آمار و تحلیل'],
  ['🛡 مدیریت عضویت اجباری', '📋 گزارش فعالیت‌ها'],
  ['💬 مدیریت پشتیبانی', '⚙️ تنظیمات سیستم'],
  ['👤 پنل کاربری', '🏠 منوی اصلی']
]);

function handlePlatformUpdate_(update) {
  if (update.callback_query) {
    handlePlatformCallback_(update.callback_query);
    return;
  }
  if (update.my_chat_member) {
    handleBotMembershipUpdate_(update.my_chat_member);
    return;
  }
  if (update.channel_post || update.edited_channel_post) {
    handleChannelUpdate_(update.channel_post || update.edited_channel_post);
    return;
  }
  const message = update.message;
  if (!message || !message.from || !message.chat) return;
  if (message.chat.type !== 'private') {
    handleGroupMessage_(message);
    return;
  }

  const userId = String(message.from.id);
  const user = ensureUser_(message.from);
  if (user && String(user.status) === 'blocked') {
    sendPlatformText_(message.chat.id, 'دسترسی این حساب به ربات غیرفعال است. برای پیگیری با پشتیبانی تماس بگیرید.');
    return;
  }

  const text = String(message.text || '').trim();
  const command = text.split(/\s+/)[0].split('@')[0].toLowerCase();
  if (user && String(user.status) !== 'active' && command !== '/start' && command !== '/stop') return;
  if (command === '/stop') {
    const current = getRecord_('Users', userId) || user;
    if (current) {
      current.status = 'inactive';
      saveRecord_('Users', current);
      CacheService.getScriptCache().remove(userCacheKey_(userId));
      logActivity_(userId, 'user', 'opt_out', userId, 'ok', {});
    }
    clearSession_(userId);
    return sendPlatformText_(message.chat.id, 'ارسال پیام‌های ربات برای این حساب متوقف شد. برای فعال‌سازی دوباره /start را بفرستید.', hideReplyKeyboard_());
  }
  if (command === '/start') {
    if (user && String(user.status) !== 'active') {
      user.status = 'active';
      user.last_seen_at = new Date();
      saveRecord_('Users', user);
      CacheService.getScriptCache().put(userCacheKey_(userId), JSON.stringify(user), PLATFORM_CACHE_TTL_);
      logActivity_(userId, 'user', 'reactivate', userId, 'ok', {});
    }
    const payload = text.split(/\s+/).slice(1).join(' ').trim();
    if (payload.indexOf('dl_') === 0) {
      deliverRemix_(message.chat.id, userId, payload.slice(3), 'deep_link');
      return;
    }
    if (payload.indexOf('ad_') === 0) {
      showAdRedirect_(message.chat.id, userId, payload.slice(3));
      return;
    }
    showMainMenu_(message.chat.id, userId, true);
    return;
  }
  if (command === '/help') {
    sendPlatformText_(message.chat.id, 'از دکمه‌های منو استفاده کنید. برای لغو هر فرآیند /cancel و برای نمایش منوی اصلی /menu را بفرستید.', mainKeyboard_(userId));
    return;
  }
  if (command === '/menu' || command === '/home') {
    showMainMenu_(message.chat.id, userId, false, getCurrentSession_(userId) ? 'فرآیند قبلی حفظ شده است.' : '');
    return;
  }
  if (command === '/cancel' || text === '❌ لغو عملیات') {
    clearSession_(userId);
    showMainMenu_(message.chat.id, userId, false, 'عملیات لغو شد.');
    return;
  }
  if (text === '🔙 بازگشت') {
    goBackSession_(message.chat.id, userId);
    return;
  }
  if (handlePanelNavigation_(message.chat.id, userId, text)) return;

  const session = getCurrentSession_(userId);
  if (session) {
    handleSessionInput_(message, session);
    return;
  }
  handleMenuAction_(message, userId, text);
}

function handlePanelNavigation_(chatId, userId, text) {
  if (text === '🏠 منوی اصلی' || text === 'بازگشت به منوی اصلی') {
    showMainMenu_(chatId, userId, false);
    return true;
  }
  if (text === '👤 پنل کاربری') {
    sendPlatformText_(chatId, 'پنل کاربران', userKeyboard_(userId));
    return true;
  }
  if (text === '🛠 پنل سازنده' || text === 'پنل سازنده') {
    if (!isOwner_(userId)) {
      sendPlatformText_(chatId, '⛔ این بخش فقط برای سازندهٔ اصلی است.');
      return true;
    }
    sendPlatformText_(chatId, 'پنل سازندهٔ اصلی', ownerKeyboard_());
    return true;
  }
  if (text === '🎛 پنل ریمیکسر' || text === 'پنل ریمیکسر') {
    if (!isOwner_(userId) && !remixerIsActive_(getRemixer_(userId))) {
      sendPlatformText_(chatId, 'برای این حساب پنل ریمیکسر فعال نیست.');
      return true;
    }
    sendPlatformText_(chatId, 'پنل ریمیکسر', remixerKeyboard_(userId));
    return true;
  }
  if (text === '▶️ ادامهٔ عملیات') {
    const session = getCurrentSession_(userId);
    if (session) {
      sendPlatformText_(chatId, 'فرآیند قبلی ادامه پیدا می‌کند. ' + sessionPrompt_(session), sessionKeyboard_(session));
    } else {
      showMainMenu_(chatId, userId, false);
    }
    return true;
  }
  return false;
}

function handleMenuAction_(message, userId, text) {
  const chatId = message.chat.id;

  if (text === '🏠 منوی اصلی') return showMainMenu_(chatId, userId, false);
  if (text === '🛠 پنل سازنده') return handlePanelNavigation_(chatId, userId, '🛠 پنل سازنده');
  if (text === '🎛 پنل ریمیکسر') return handlePanelNavigation_(chatId, userId, '🎛 پنل ریمیکسر');
  if (text === '👤 پنل کاربری') return handlePanelNavigation_(chatId, userId, text);

  if (text === '📊 داشبورد مرکزی') return ownerDashboard_(chatId, userId);
  if (text === '🧑‍🎤 مدیریت Pasha' || text === '🧑‍💼 مدیریت ریمیکسرها') return ownerRemixerMenu_(chatId, userId);
  if (text === '🛡 دسترسی Pasha' || text === '🔐 مدیریت دسترسی‌ها') return showPashaStatus_(chatId, userId);
  if (text === '📢 مدیریت کانال‌ها') return channelManagementMenu_(chatId, userId);
  if (text === '🎵 مدیریت تمام ریمیکس‌ها' || text === '🎵 مدیریت ریمیکس‌ها') return remixManagementMenu_(chatId, userId);
  if (text === '👥 مدیریت کاربران') return userManagementMenu_(chatId, userId);
  if (text === '⛔ مسدودسازی کاربر') return startSetUserStatus_(chatId, userId, 'blocked');
  if (text === '✅ رفع مسدودیت کاربر') return startSetUserStatus_(chatId, userId, 'active');
  if (text === '📋 آخرین کاربران') return listRecentUsers_(chatId, userId);
  if (text === '📋 کاربران دانلودکنندهٔ من') return showRemixerUsers_(chatId, userId);
  if (text === '📣 مدیریت تبلیغات' || text === '💰 مدیریت تبلیغات') return adManagementMenu_(chatId, userId);
  if (text === '👑 مدیریت VIP') return vipManagementMenu_(chatId, userId);
  if (text === '➕ ساخت پلن VIP') return startAddVipPlan_(chatId, userId);
  if (text === '📤 ارسال پیام همگانی' || text === '📤 ارسال پیام') return startBroadcast_(chatId, userId);
  if (text === '📋 وضعیت پیام‌ها') return showBroadcastStatus_(chatId, userId);
  if (text === '📈 آمار و تحلیل' || text === '📊 آمار و گزارش‌ها' || text === '📊 آمار ریمیکس‌ها') return showPlatformStats_(chatId, userId);
  if (text === '🛡 مدیریت عضویت اجباری') return membershipManagementMenu_(chatId, userId);
  if (text === '📋 گزارش فعالیت‌ها') return showActivityLog_(chatId, userId);
  if (text === '💬 مدیریت پشتیبانی' || text === '💬 پشتیبانی') return supportMenu_(chatId, userId);
  if (text === '🆕 ثبت درخواست پشتیبانی') return startSupportTicket_(chatId, userId);
  if (text === '📋 درخواست‌های من') return listMySupportTickets_(chatId, userId);
  if (text === '📋 تیکت‌های باز') return showOpenSupportTickets_(chatId, userId);
  if (text === '✉️ پاسخ به تیکت') return startSupportReply_(chatId, userId);
  if (text === '⚙️ تنظیمات سیستم' || text === '⚙️ تنظیمات کانال') return settingsMenu_(chatId, userId);
  if (text === '✏️ ویرایش تنظیمات کانال') return startChannelSetting_(chatId, userId, 'settings');
  if (text === '📝 قالب انتشار') return startChannelSetting_(chatId, userId, 'template');
  if (text === '✏️ پیام پرداخت VIP') return startSettingsEdit_(chatId, userId, 'VIP_PAYMENT_INFO', 'متن راهنمای پرداخت VIP را وارد کنید.');
  if (text === '✏️ متن خوشامدگویی') return startSettingsEdit_(chatId, userId, 'BOT_WELCOME', 'متن خوشامدگویی را وارد کنید.');
  if (text === '📢 کانال‌های عمومی') return startSettingsEdit_(chatId, userId, 'PUBLIC_CHANNELS_TEXT', 'متن یا لینک کانال‌های عمومی را وارد کنید.');

  if (text === '🎵 ریمیکس‌های جدید') return showRemixList_(chatId, userId, 'new');
  if (text === '🔥 ریمیکس‌های پرطرفدار') return showRemixList_(chatId, userId, 'popular');
  if (text === '👑 ریمیکس‌های VIP') return showRemixList_(chatId, userId, 'vip');
  if (text === '🔎 جست‌وجوی موزیک') return startSearch_(chatId, userId);
  if (text === '🎤 جست‌وجو بر اساس آرتیست') return showArtistFilterMenu_(chatId, userId);
  if (text === '📥 دانلودهای من') return showMyDownloads_(chatId, userId);
  if (text === '⭐ علاقه‌مندی‌های من') return showFavorites_(chatId, userId);
  if (text === '👤 حساب کاربری من') return showMyAccount_(chatId, userId);
  if (text === '👑 عضویت VIP') return showVipPlans_(chatId, userId);
  if (text === '📢 کانال‌های ما') return showPublicChannels_(chatId, userId);

  if (text === '➕ آپلود ریمیکس جدید') return startRemixUpload_(chatId, userId);
  if (text === '📥 واردکردن با فوروارد') return startRemixForwardImport_(chatId, userId);
  if (text === '🗑 حذف ریمیکس') return startDeleteRemix_(chatId, userId);
  if (text === '📅 زمان‌بندی انتشار') return startScheduleRemix_(chatId, userId);
  if (text === '🎚 مدیریت دمو') return demoManagementMenu_(chatId, userId);
  if (text === '➕ افزودن کانال') return startAddChannel_(chatId, userId);
  if (text === '📋 کانال‌های متصل') return listMyChannels_(chatId, userId);
  if (text === '🗑 حذف کانال') return startRemoveChannel_(chatId, userId);
  if (text === '📋 ریمیکس‌های من') return showMyRemixes_(chatId, userId);
  if (text === '📥 آپلود ریمیکس جدید') return startRemixUpload_(chatId, userId);
  if (text === '🧑‍🎤 تنظیم Pasha' || text === '➕ افزودن ریمیکسر') return startConfigurePasha_(chatId, userId);
  if (text === '📋 وضعیت Pasha' || text === '📋 فهرست ریمیکسرها') return showPashaStatus_(chatId, userId);
  if (text === '⛔ غیرفعال‌سازی Pasha' || text === '⛔ غیرفعال‌سازی ریمیکسر') return startDisablePasha_(chatId, userId);
  if (text === '🎭 ساخت نقش' || text === '➕ ساخت نقش سفارشی') return sendPlatformText_(chatId, 'این ربات فقط یک حساب اختصاصی برای Pasha دارد؛ نقش‌ها و ثبت‌نام چندریماکسر غیرفعال است.', ownerKeyboard_());
  if (text === '➕ افزودن تبلیغ') return startAddAd_(chatId, userId);
  if (text === '📋 تبلیغات من') return listAds_(chatId, userId);
  if (text === '➕ افزودن عضویت اجباری' || text === '➕ عضویت برای کانال' || text === '➕ عضویت سراسری') return startAddMembershipChannel_(chatId, userId, 'channel');
  if (text === '📋 فهرست عضویت اجباری') return listMembershipChannels_(chatId, userId);
  if (text === '✏️ ویرایش عضویت') return startEditMembership_(chatId, userId);
  if (text === '🗑 حذف عضویت') return startRemoveMembership_(chatId, userId);
  if (text === '➕ فعال‌سازی دستی VIP') return startManualVip_(chatId, userId);
  if (text === '📋 پلن‌ها') return listVipPlans_(chatId, userId);
  if (text === '✉️ ساخت پیام همگانی') return startBroadcast_(chatId, userId);
  if (text === '✅ تأیید') return confirmSessionAction_(chatId, userId);
  if (text === '✏️ ویرایش') return editCurrentSession_(chatId, userId);
  if (text === '⬇️ دریافت موزیک') return downloadCurrentRemix_(chatId, userId);
  if (text === '⭐ افزودن به علاقه‌مندی‌ها' || text === '⭐ حذف از علاقه‌مندی‌ها') return toggleCurrentFavorite_(chatId, userId);
  if (text === '⏭ رد کردن') return skipSessionStep_(message, userId);

  const session = getCurrentSession_(userId);
  if (session && session.state === 'browse') return handleBrowseSelection_(message, session);
  sendPlatformText_(chatId, 'این گزینه را نمی‌شناسم. از دکمه‌های منو استفاده کنید یا /menu بفرستید.', mainKeyboard_(userId));
}

function showMainMenu_(chatId, userId, welcome, extraText) {
  const user = getRecord_('Users', String(userId));
  const firstName = user && user.first_name ? user.first_name : '';
  const configured = welcome ? getSetting_('BOT_WELCOME') : '';
  const greeting = welcome
    ? (configured ? String(configured).split('{{name}}').join(firstName) : 'سلام' + (firstName ? ' ' + firstName : '') + '؛ به Remix Pasha خوش آمدی.')
    : 'منوی اصلی';
  const panelNames = {
    owner: 'پنل سازندهٔ اصلی',
    remixer: 'پنل ریمیکسر',
    user: 'پنل کاربران'
  };
  const message = [extraText, greeting, 'پنل فعال شما: ' + panelNames[resolveUserPanel_(userId)]]
    .filter(function (part) { return Boolean(part); })
    .join('\n');
  sendPlatformText_(chatId, message, mainKeyboard_(userId));
}

/** Resolve the default panel from trusted platform roles, not a user-selected role. */
function resolveUserPanel_(userId) {
  if (isOwner_(userId)) return 'owner';
  return remixerIsActive_(getRemixer_(userId)) ? 'remixer' : 'user';
}

function mainKeyboard_(userId) {
  const panel = resolveUserPanel_(userId);
  if (panel === 'owner') return ownerKeyboard_();
  if (panel === 'remixer') return remixerKeyboard_(userId);
  return userKeyboard_(userId);
}

/** Refresh an existing user's persistent Reply Keyboard when the owner changes their role. */
function notifyUserPanelChanged_(userId, notice) {
  const id = String(userId || '');
  if (!id) return false;
  const user = getRecord_('Users', id);
  if (!user || String(user.status) !== 'active') return false;
  try {
    sendPlatformText_(Number(id), notice || 'پنل شما به‌روزرسانی شد.', mainKeyboard_(id));
    return true;
  } catch (error) {
    logError_('notifyUserPanelChanged_', error, '');
    return false;
  }
}

function userKeyboard_(userId) {
  const rows = USER_MENU_ROWS_.map(function (row) { return row.slice(); });
  const panel = resolveUserPanel_(userId);
  const navigationRow = rows.length - 1;
  if (panel === 'owner') {
    rows.splice(navigationRow, 0, ['🛠 پنل سازنده', '🎛 پنل ریمیکسر']);
  } else if (panel === 'remixer') {
    rows.splice(navigationRow, 0, ['🎛 پنل ریمیکسر']);
  }
  if (userId && getCurrentSession_(userId)) rows.push(['▶️ ادامهٔ عملیات', '❌ لغو عملیات']);
  return replyKeyboard_(rows);
}

function remixerKeyboard_(userId) {
  const rows = [];
  if (hasPermission_(userId, 'P1')) rows.push(['🎵 مدیریت ریمیکس‌ها']);
  if (hasPermission_(userId, 'P6')) rows.push(['📊 آمار ریمیکس‌ها']);
  if (hasPermission_(userId, 'P8')) rows.push(['🛡 مدیریت عضویت اجباری']);
  if (isOwner_(userId)) rows.push(['📢 مدیریت کانال‌ها', '🛠 پنل سازنده']);
  rows.push(['👤 پنل کاربری', '🏠 منوی اصلی']);
  if (getCurrentSession_(userId)) rows.push(['▶️ ادامهٔ عملیات', '❌ لغو عملیات']);
  return replyKeyboard_(rows);
}

function ownerKeyboard_() {
  const rows = OWNER_MENU_ROWS_.map(function (row) { return row.slice(); });
  rows.splice(rows.length - 1, 1, ['🎛 پنل ریمیکسر', '👤 پنل کاربری'], ['🏠 منوی اصلی']);
  const ownerId = getOwnerId_();
  if (ownerId && getCurrentSession_(ownerId)) rows.push(['▶️ ادامهٔ عملیات', '❌ لغو عملیات']);
  return replyKeyboard_(rows);
}

function replyKeyboard_(rows) {
  const keyboardRows = (rows || []).map(function (row) {
    return row.map(function (text) { return { text: String(text) }; });
  });
  return { keyboard: keyboardRows, resize_keyboard: true, one_time_keyboard: false, is_persistent: true };
}

function hideReplyKeyboard_() {
  return { remove_keyboard: true };
}

function sendPlatformText_(chatId, text, keyboard, extra) {
  const payload = Object.assign({ chat_id: chatId, text: String(text || '') }, extra || {});
  let replyKeyboard = keyboard;
  if (!replyKeyboard) {
    const session = getCurrentSession_(String(chatId));
    if (session) replyKeyboard = sessionKeyboard_(session);
  }
  if (replyKeyboard) payload.reply_markup = sessionAwareReplyKeyboard_(chatId, replyKeyboard);
  return telegramRequest_('sendMessage', payload);
}

function sendInlineMessage_(chatId, text, inlineKeyboard, extra) {
  const payload = Object.assign({ chat_id: chatId, text: String(text || ''), reply_markup: { inline_keyboard: inlineKeyboard } }, extra || {});
  return telegramRequest_('sendMessage', payload);
}

function keyboardRemoveRow_() {
  return [['🏠 منوی اصلی', '❌ لغو عملیات']];
}

function goBackSession_(chatId, userId) {
  const session = getCurrentSession_(userId);
  const back = session && session.data && session.data.__back;
  if (!back || !back.state) {
    return sendPlatformText_(chatId, 'مرحلهٔ قبلی در این روند وجود ندارد.', sessionKeyboard_(session));
  }
  saveSession_(userId, back.state, back.step, back.data || {});
  const restored = getCurrentSession_(userId);
  sendPlatformText_(chatId, '↩️ به مرحلهٔ قبلی برگشتید. ' + sessionPrompt_(restored), sessionKeyboard_(restored));
}

function sessionAwareReplyKeyboard_(chatId, keyboard) {
  if (!keyboard || !Array.isArray(keyboard.keyboard)) return keyboard;
  const session = getCurrentSession_(String(chatId));
  if (!session) return keyboard;
  const rows = keyboard.keyboard.map(function (row) {
    return row.map(function (button) { return String(button.text || ''); });
  });
  const hasButton = function (text) {
    return rows.some(function (row) { return row.indexOf(text) !== -1; });
  };
  if (session.data && session.data.__back && !hasButton('🔙 بازگشت')) rows.push(['🔙 بازگشت']);
  if (!hasButton('🏠 منوی اصلی')) rows.push(['🏠 منوی اصلی']);
  if (!hasButton('❌ لغو عملیات')) rows.push(['❌ لغو عملیات']);
  return replyKeyboard_(rows);
}

function sessionKeyboard_(session) {
  if (!session) return replyKeyboard_(keyboardRemoveRow_());
  const data = session.data || {};
  const state = String(session.state || '');
  const step = String(session.step || '');
  let rows = [];
  const withNavigation = function (keyboardRows) {
    keyboardRows.push(['🏠 منوی اصلی', '❌ لغو عملیات']);
    return replyKeyboard_(keyboardRows);
  };
  const choices = function (items) { return (items || []).map(function (item) { return [item.label]; }); };

  if (state === 'browse' && step === 'select') {
    rows = (data.remix_ids || []).map(function (id, index) {
      const remix = getRecord_('Remixes', String(id));
      return remix ? [(remix.access_level === 'vip' ? '👑 ' : '🎵 ') + (index + 1) + '. ' + truncateText_(remix.title, 32)] : [];
    }).filter(function (row) { return row.length; });
    return withNavigation(rows);
  }
  if (state === 'import_remix' && step === 'channel') {
    return withNavigation(choices(data.channel_choices));
  }
  if (state === 'import_remix' && step === 'choice') {
    return withNavigation([['💾 فقط ثبت در فهرست'], ['📢 انتشار در کانال']]);
  }
  if (state === 'import_remix' && step === 'forward_message') return withNavigation(rows);
  if (state === 'schedule_remix') return scheduleKeyboard_(session);
  if (state === 'manage_remixes' && step === 'select') {
    rows = (data.remix_labels || []).map(function (label) { return [String(label)]; });
    const navigation = [];
    if (Number(data.page || 0) > 0) navigation.push('⬅️ صفحهٔ قبل');
    if (Number(data.page || 0) + 1 < Number(data.page_count || 0)) navigation.push('➡️ صفحهٔ بعد');
    if (navigation.length) rows.push(navigation);
    return withNavigation(rows);
  }
  if (state === 'edit_remix') return editRemixKeyboard_(session);
  if (state === 'delete_remix' && step === 'select') {
    rows = (data.remix_labels || []).map(function (label) { return [String(label)]; });
    const navigation = [];
    if (Number(data.page || 0) > 0) navigation.push('⬅️ صفحهٔ قبل');
    if (Number(data.page || 0) + 1 < Number(data.page_count || 0)) navigation.push('➡️ صفحهٔ بعد');
    if (navigation.length) rows.push(navigation);
    return withNavigation(rows);
  }
  if (state === 'delete_remix' && step === 'confirm') {
    return withNavigation([['🗑️ تأیید حذف'], ['❌ لغو حذف']]);
  }
  if (state === 'artist_filter' && step === 'select') {
    rows = (data.page_artist_names || []).map(function (name, index) {
      return ['🎤 ' + (index + 1) + '. ' + truncateText_(name, 42)];
    });
    const navigation = [];
    if (Number(data.page || 0) > 0) navigation.push('⬅️ آرتیست‌های قبلی');
    if (Number(data.page || 0) + 1 < Number(data.page_count || 0)) navigation.push('➡️ آرتیست‌های بعدی');
    if (navigation.length) rows.push(navigation);
    rows.push(['🔎 جست‌وجوی متنی']);
    return withNavigation(rows);
  }
  if (state === 'remix_detail') {
    const remix = getRecord_('Remixes', String(data.remix_id || ''));
    if (data.manage) {
      if (remix && (remix.status === 'draft' || remix.status === 'scheduled')) rows.push(['📢 انتشار اکنون', '📅 زمان‌بندی']);
      rows.push(['✏️ ویرایش', '🗑 حذف']);
      rows.push(['⬅️ فهرست ریمیکس‌ها']);
      return withNavigation(rows);
    }
    return withNavigation(remix && remix.audio_file_id
      ? [['⬇️ دریافت موزیک', '⭐ افزودن به علاقه‌مندی‌ها']]
      : [['⭐ افزودن به علاقه‌مندی‌ها']]);
  }
  if (state === 'upload_remix') {
    if (step === 'channel') rows = choices(data.channel_choices);
    else if (step === 'artist') return artistSelectionKeyboard_(data);
    else if (step === 'artist_manual') rows = [['⏭ رد کردن']];
    else if (step === 'demo_mode') rows = [['🎧 دمو دستی', '🚫 بدون دمو'], ['⚙️ ساخت دمو خودکار']];
    else if (step === 'access_level') rows = hasPermission_(data.owner_id, 'P5')
      ? [['🆓 رایگان', '👑 فقط VIP']]
      : [['🆓 رایگان']];
    else if (step === 'confirm') rows = [['✅ تأیید و انتشار'], ['✏️ ویرایش', '❌ لغو آپلود']];
    else if (['description', 'hashtags', 'instagram_url', 'remixer_telegram', 'additional_links', 'remixer_name', 'ad_id', 'cover', 'video'].indexOf(step) !== -1) rows = [['⏭ رد کردن']];
    if (step === 'cover') rows.push(['بدون کاور']);
    return withNavigation(rows);
  }
  if (state === 'vip_purchase' && step === 'plan') rows = (data.plans || []).map(function (plan) { return ['انتخاب پلن: ' + plan.name]; });
  else if (state === 'manual_vip' && step === 'plan') rows = (data.plans || []).map(function (plan) { return ['انتخاب پلن: ' + plan.name]; });
  else if (state === 'support_ticket' && step === 'scope') rows = choices(data.scope_choices);
  else if (state === 'broadcast_create' && step === 'target') rows = [['همهٔ کاربران', 'فقط VIP'], ['کاربران رایگان']];
  else if (state === 'broadcast_create' && step === 'confirm') rows = [['✅ ساخت کمپین']];
  else if (state === 'remove_channel' && step === 'channel') rows = choices(data.choices);
  else if (state === 'remove_channel' && step === 'confirm') rows = [['✅ تأیید قطع اتصال']];
  else if (state === 'remove_membership' && step === 'choice') rows = choices(data.choices);
  else if (state === 'remove_membership' && step === 'confirm') rows = [['✅ تأیید حذف عضویت']];
  else if (state === 'edit_membership' && step === 'choice') rows = choices(data.choices);
  else if (state === 'edit_membership' && step === 'field') rows = [['✏️ نام نمایشی', '🔗 لینک عضویت']];
  else if (state === 'edit_membership' && step === 'value' && data.field === 'invite_url') rows = [['/clear']];
  else if (state === 'channel_setting' && step === 'channel') rows = choices(data.choices);
  else if (state === 'channel_setting' && step === 'field') rows = data.kind === 'template'
    ? [['📝 قالب کپشن', '🏷 هشتگ پیش‌فرض']]
    : [['✍️ امضای کانال', '🏷 هشتگ پیش‌فرض']];
  else if (state === 'owner_add_remixer' && step === 'role') {
    rows = listRecords_('Roles').map(function (role) { return [role.name]; });
    rows.push(['✍️ دسترسی سفارشی']);
  } else if (state === 'owner_add_remixer' && step === 'permissions') return permissionKeyboard_(data.permissions || [], true);
  else if (state === 'owner_edit_permissions' && step === 'permissions') return permissionKeyboard_(data.permissions || [], true);
  else if (state === 'owner_create_role' && step === 'permissions') return permissionKeyboard_(data.permissions || [], true);
  else if (state === 'owner_configure_pasha' && step === 'confirm') rows = [['✅ تأیید تغییر Pasha']];
  else if (state === 'owner_disable_pasha' && step === 'confirm') rows = [['✅ تأیید غیرفعال‌سازی Pasha']];
  else if (state === 'owner_disable_remixer' && step === 'confirm') rows = [['✅ تأیید غیرفعال‌سازی']];
  else if (state === 'set_user_status' && step === 'confirm') rows = [['✅ تأیید تغییر وضعیت']];
  else if (state === 'add_membership' && step === 'channel_choice') rows = choices(data.choices);
  else if (state === 'add_membership' && step === 'invite_url') rows = [['⏭ رد کردن']];
  else if (state === 'add_membership' && step === 'label') rows = [['⏭ رد کردن']];
  else if (state === 'add_channel' && (step === 'display_name' || step === 'description')) rows = [['⏭ رد کردن']];
  else if (state === 'ad_create' && (step === 'url' || step === 'button')) rows = [['⏭ رد کردن']];
  else if (state === 'vip_plan_create' && step === 'features') rows = [['⏭ رد کردن']];
  else if (state === 'owner_add_remixer' && step === 'expires_days') rows = [['⏭ رد کردن']];
  else if (state === 'upload_remix' && step === 'demo_file') rows = [];
  return withNavigation(rows);
}

function sessionPrompt_(session) {
  const key = String(session && session.state || '') + ':' + String(session && session.step || '');
  const prompts = {
    'add_channel:channel_id': 'شناسهٔ عددی کانال یا username عمومی را بفرستید.',
    'add_channel:display_name': 'نام نمایشی کانال را وارد کنید یا رد کنید.',
    'add_channel:description': 'توضیح کانال را وارد کنید یا رد کنید.',
    'remove_channel:channel': 'کانال موردنظر برای قطع اتصال را انتخاب کنید.',
    'remove_channel:confirm': 'قطع اتصال کانال را تأیید یا لغو کنید.',
    'channel_setting:channel': 'کانال مقصد را انتخاب کنید.',
    'channel_setting:field': 'فیلد تنظیمات را انتخاب کنید.',
    'channel_setting:value': 'مقدار جدید تنظیم را وارد کنید یا /clear بفرستید.',
    'upload_remix:channel': 'کانال مقصد را انتخاب کنید.',
    'upload_remix:title': 'نام موزیک را وارد کنید.',
    'upload_remix:artist': 'از فهرست هنرمندان قبلی انتخاب کنید، آرتیست‌ها را هرکدام در یک خط دستی وارد کنید، یا هر دو روش را ترکیب کنید.',
    'upload_remix:artist_manual': 'نام هر هنرمند را در یک خط جداگانه بفرستید.',
    'upload_remix:remixer_name': 'نام ریمیکسر را وارد کنید یا رد کنید.',
    'upload_remix:description': 'توضیحات موزیک را وارد کنید یا رد کنید.',
    'upload_remix:hashtags': 'هشتگ‌ها را وارد کنید یا رد کنید.',
    'upload_remix:instagram_url': 'لینک اینستاگرام را وارد کنید یا رد کنید.',
    'upload_remix:remixer_telegram': 'آیدی تلگرام ریمیکسر را وارد کنید یا رد کنید.',
    'upload_remix:additional_links': 'لینک‌های اضافی را وارد کنید یا رد کنید.',
    'upload_remix:cover': 'کاور را به شکل عکس یا ویدیو بفرستید یا «بدون کاور» را انتخاب کنید.',
    'upload_remix:video': 'لینک HTTPS ویدیوی مکمل یا فایل ویدیو را بفرستید؛ اگر کاور ویدیویی فرستاده‌اید، رد کنید.',
    'upload_remix:audio': 'فایل کامل صوتی را ارسال کنید.',
    'upload_remix:demo_mode': 'روش دمو را انتخاب کنید.',
    'upload_remix:demo_file': 'دمو را به‌صورت Audio، فایل صوتی یا Voice تلگرام بفرستید.',
    'upload_remix:ad_id': 'شناسهٔ تبلیغ فعال را وارد کنید یا رد کنید.',
    'upload_remix:access_level': 'سطح دسترسی رایگان یا VIP را انتخاب کنید.',
    'upload_remix:confirm': 'پیش‌نمایش را تأیید، ویرایش یا لغو کنید.',
    'schedule_remix:remix': 'ریمیکس را از فهرست انتخاب کنید.',
    'schedule_remix:calendar': 'تقویم شمسی یا میلادی را انتخاب کنید.',
    'schedule_remix:year': 'سال را با دکمه انتخاب کنید.',
    'schedule_remix:month': 'ماه را با دکمه انتخاب کنید.',
    'schedule_remix:day': 'روز را با دکمه انتخاب کنید.',
    'schedule_remix:hour': 'ساعت تهران را با دکمه انتخاب کنید.',
    'schedule_remix:minute': 'دقیقه را با دکمه انتخاب کنید.',
    'schedule_remix:confirm': 'زمان‌بندی را تأیید کنید یا تاریخ را تغییر دهید.',
    'manage_remixes:select': 'ریمیکس را برای دیدن آمار و اقدامات مدیریتی انتخاب کنید.',
    'edit_remix:field': 'بخش موردنظر را برای ویرایش انتخاب کنید.',
    'edit_remix:value': 'مقدار جدید را وارد کنید یا فایل جدید بفرستید.',
    'delete_remix:select': 'ریمیکسی را که می‌خواهید حذف کنید از فهرست انتخاب کنید.',
    'import_remix:channel': 'کانال مقصد را برای ریمیکس فورواردشده انتخاب کنید.',
    'import_remix:forward_message': 'یک پست ریمیکس را از کانال فوروارد کنید.',
    'import_remix:choice': 'پیش‌نویس را فقط ذخیره کنید یا همین حالا در کانال منتشر کنید.',
    'delete_remix:confirm': 'حذف ریمیکس انتخاب‌شده را تأیید یا لغو کنید.',

    'owner_configure_pasha:telegram_id': 'آیدی عددی تلگرام Pasha را وارد کنید.',
    'owner_configure_pasha:confirm': 'تغییر حساب اختصاصی Pasha را تأیید یا لغو کنید.',
    'owner_disable_pasha:confirm': 'غیرفعال‌سازی پنل Pasha را تأیید کنید.',
    'owner_add_remixer:telegram_id': 'آیدی عددی تلگرام ریمیکسر را وارد کنید.',
    'owner_add_remixer:display_name': 'نام نمایشی ریمیکسر را وارد کنید.',
    'owner_add_remixer:title': 'عنوان/سمت ریمیکسر را وارد کنید.',
    'owner_add_remixer:expires_days': 'مدت دسترسی را به روز وارد کنید یا رد کنید.',
    'owner_add_remixer:role': 'یک نقش آماده یا دسترسی سفارشی انتخاب کنید.',
    'owner_add_remixer:permissions': 'مجوزها را انتخاب و ذخیره کنید.',
    'owner_edit_permissions:telegram_id': 'آیدی ریمیکسر را وارد کنید.',
    'owner_edit_permissions:permissions': 'مجوزها را انتخاب و ذخیره کنید.',
    'owner_disable_remixer:telegram_id': 'آیدی ریمیکسر را برای غیرفعال‌سازی وارد کنید.',
    'owner_disable_remixer:confirm': 'غیرفعال‌سازی ریمیکسر را تأیید یا لغو کنید.',
    'set_user_status:telegram_id': 'آیدی عددی کاربر را وارد کنید.',
    'set_user_status:confirm': 'تغییر وضعیت کاربر را تأیید یا لغو کنید.',
    'owner_setting:value': 'مقدار جدید تنظیم را وارد کنید.',
    'owner_create_role:name': 'نام نقش جدید را وارد کنید.',
    'owner_create_role:permissions': 'مجوزهای نقش را انتخاب و ذخیره کنید.',
    'search_remix:query': 'نام، آرتیست، ریمیکسر یا هشتگ را برای جست‌وجو وارد کنید.',
    'artist_filter:select': 'یک آرتیست را برای دیدن ریمیکس‌هایش انتخاب کنید.',
    'ad_create:title': 'عنوان تبلیغ را وارد کنید.',
    'ad_create:body': 'متن تبلیغ را وارد کنید.',
    'ad_create:url': 'لینک HTTPS را وارد کنید یا رد کنید.',
    'ad_create:button': 'متن دکمهٔ تبلیغ را وارد کنید یا رد کنید.',
    'add_membership:channel_choice': 'کانال مقصد را از فهرست مشترک انتخاب کنید.',
    'add_membership:scope_channel_id': 'کانال مقصد را انتخاب یا شناسهٔ آن را وارد کنید.',
    'add_membership:channel_id': 'شناسهٔ کانال عضویت اجباری را وارد کنید.',
    'edit_membership:choice': 'قانون عضویت مشترک را انتخاب کنید.',
    'edit_membership:field': 'فیلد نام یا لینک عضویت را انتخاب کنید.',
    'edit_membership:value': 'مقدار جدید را وارد کنید.',
    'add_membership:invite_url': 'لینک عضویت را وارد کنید یا رد کنید.',
    'add_membership:label': 'نام نمایشی کانال را وارد کنید یا رد کنید.',
    'remove_membership:choice': 'قانون عضویت را انتخاب کنید.',
    'remove_membership:confirm': 'غیرفعال‌کردن قانون عضویت را تأیید کنید.',
    'broadcast_create:content': 'متن یا فایل کمپین را بفرستید.',
    'broadcast_create:target': 'گروه مخاطبان را انتخاب کنید.',
    'broadcast_create:confirm': 'ساخت کمپین را تأیید کنید.',
    'vip_purchase:plan': 'یک پلن VIP را انتخاب کنید.',
    'vip_purchase:receipt': 'رسید پرداخت یا کد پیگیری را ارسال کنید.',
    'vip_plan_create:name': 'نام پلن VIP را وارد کنید.',
    'vip_plan_create:price': 'قیمت پلن را وارد کنید.',
    'vip_plan_create:duration': 'مدت پلن را به روز وارد کنید.',
    'vip_plan_create:features': 'امکانات پلن را وارد کنید یا رد کنید.',
    'manual_vip:user_id': 'آیدی عددی کاربر را وارد کنید.',
    'manual_vip:plan': 'پلن VIP را برای فعال‌سازی انتخاب کنید.',
    'support_ticket:scope': 'حوزهٔ پشتیبانی را انتخاب کنید.',
    'support_ticket:category': 'دستهٔ درخواست پشتیبانی را وارد کنید.',
    'support_ticket:subject': 'عنوان درخواست را وارد کنید.',
    'support_ticket:message': 'شرح درخواست را ارسال کنید.',
    'support_reply:ticket_id': 'شناسهٔ تیکت باز را وارد کنید.',
    'support_reply:reply': 'متن پاسخ را وارد کنید.',
    'browse:select': 'یک موزیک از فهرست را انتخاب کنید.',
    'remix_detail:action': 'برای دریافت یا مدیریت علاقه‌مندی‌ها از دکمه‌ها استفاده کنید.'
  };
  return prompts[key] || ('مرحلهٔ جاری: ' + String(session && session.state || '') + ' / ' + String(session && session.step || ''));
}

function showAccessDenied_(chatId) {
  sendPlatformText_(chatId, '⛔ مجوز لازم برای این بخش را ندارید.', replyKeyboard_([['🏠 منوی اصلی']]));
}
