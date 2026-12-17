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
