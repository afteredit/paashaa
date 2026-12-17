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
