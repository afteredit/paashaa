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
