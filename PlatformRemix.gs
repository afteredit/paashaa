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
  if (session.step === 'description') {
    data.description = value === '⏭ رد کردن' ? '' : value;
    const existingChannel = getRecord_('Channels', String(data.channel_id));
    if (existingChannel && String(existingChannel.owner_id) !== userId) {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'این کانال قبلاً به حساب دیگری متصل شده است. برای جلوگیری از تداخل tenant، اتصال مجدد انجام نشد.');
    }
    const channel = {
      channel_id: String(data.channel_id),
      owner_id: userId,
      display_name: data.display_name || data.telegram_title || data.channel_id,
      description: data.description || '',
      status: 'active',
      settings_json: JSON.stringify({ username: data.username || '', signature: '', hashtags: '', auto_publish: false }),
      created_at: new Date(),
      updated_at: new Date()
    };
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
    return sendPlatformText_(chatId, 'ابتدا باید کانال متصل داشته باشید. اگر مجوز P2 دارید، «مدیریت کانال‌ها ← افزودن کانال» را اجرا کنید؛ در غیر این صورت از سازنده بخواهید کانال را متصل کند.', remixerKeyboard_(userId));
  }
  const data = { owner_id: String(userId), channel_id: '' };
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
    return advanceUpload_(chatId, userId, 'artist', data, 'نام خواننده یا خوانندگان را وارد کنید.');
  }
  if (step === 'artist') {
    if (!text) return sendPlatformText_(chatId, 'نام آرتیست را وارد کنید.');
    data.artist = text;
    const remixer = getRemixer_(userId);
    data.remixer_name = remixer && remixer.display_name ? remixer.display_name : '';
    return advanceUpload_(chatId, userId, 'remixer_name', data, 'نام ریمیکسر را وارد کنید' + (data.remixer_name ? ' یا «⏭ رد کردن» برای استفاده از «' + data.remixer_name + '».' : '.'));
  }
  if (step === 'remixer_name') {
    if (!text) return sendPlatformText_(chatId, 'نام ریمیکسر را وارد کنید.');
    if (text !== '⏭ رد کردن') data.remixer_name = text;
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
    data.instagram_url = text === '⏭ رد کردن' ? '' : text;
    return advanceUpload_(chatId, userId, 'remixer_telegram', data, 'آیدی یا لینک تلگرام ریمیکسر را بفرستید یا رد کنید.');
  }
  if (step === 'remixer_telegram') {
    data.remixer_telegram = text === '⏭ رد کردن' ? '' : text;
    return advanceUpload_(chatId, userId, 'additional_links', data, 'لینک‌های اضافی را هرکدام در یک خط بفرستید یا رد کنید.');
  }
  if (step === 'additional_links') {
    data.additional_links = text === '⏭ رد کردن' ? [] : text.split(/\n+/).map(function (item) { return item.trim(); }).filter(Boolean);
    return advanceUpload_(chatId, userId, 'cover', data, 'کاور را به‌صورت تصویر بفرستید، یا «بدون کاور» را انتخاب کنید.');
  }
  if (step === 'cover') {
    if (message.photo && message.photo.length) {
      data.cover_file_id = message.photo[message.photo.length - 1].file_id;
    } else if (text !== 'بدون کاور' && text !== '⏭ رد کردن') {
      return sendPlatformText_(chatId, 'لطفاً یک تصویر بفرستید یا «بدون کاور» را انتخاب کنید.');
    }
    return advanceUpload_(chatId, userId, 'video', data, 'ویدیو یا لینک اینستاگرام مرتبط را بفرستید، یا رد کنید.');
  }
  if (step === 'video') {
    if (message.video) data.video_file_id = message.video.file_id;
    else if (/^https?:\/\//i.test(text) && text !== '⏭ رد کردن') data.video_url = text;
    else if (text !== '⏭ رد کردن' && text) return sendPlatformText_(chatId, 'ویدیو، لینک معتبر، یا «⏭ رد کردن» را بفرستید.');
    return advanceUpload_(chatId, userId, 'audio', data, 'فایل کامل موزیک را به‌صورت Audio یا فایل صوتی ارسال کنید.');
  }
  if (step === 'audio') {
    const audio = message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null);
    if (!audio) return sendPlatformText_(chatId, 'فایل صوتی معتبر لازم است.');
    data.audio_file_id = audio.file_id;
    data.audio_file_name = audio.file_name || audio.title || '';
    data.audio_duration = audio.duration || '';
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
    const audio = message.audio || (message.document && isAudioDocument_(message.document) ? message.document : null);
    if (!audio) return sendPlatformText_(chatId, 'فایل دمو باید صوتی باشد.');
    data.demo_file_id = audio.file_id;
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

function saveRemixDraft_(userId, data) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) throw new Error('مجوز ساخت ریمیکس را ندارید.');
  if (data.remix_id) {
    const existing = getRecord_('Remixes', String(data.remix_id));
    if (!existing || (!isOwner_(userId) && String(existing.owner_id) !== String(userId)) || existing.status !== 'draft') {
      throw new Error('پیش‌نویس قابل‌ویرایش پیدا نشد یا مالکیت آن با این حساب مطابقت ندارد.');
    }
  }
  const channel = getRecord_('Channels', String(data.channel_id));
  if (!channel || channel.status !== 'active' || !canAccessChannel_(userId, channel)) throw new Error('کانال مقصد دیگر در دسترس نیست.');
  const remix = {
    remix_id: data.remix_id || newId_(),
    owner_id: String(userId),
    channel_id: String(data.channel_id),
    title: data.title || '',
    artist: data.artist || '',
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
    demo_file_id: data.demo_file_id || '',
    demo_mode: data.demo_mode || 'none',
    ad_id: data.ad_id || '',
    access_level: data.access_level || 'free',
    status: 'draft',
    channel_message_id: '',
    demo_message_id: '',
    published_media_type: '',
    created_at: new Date(),
    published_at: '',
    downloads_total: 0
  };
  saveRecord_('Remixes', remix);
  logActivity_(userId, 'remix', 'draft_created', remix.remix_id, 'ok', { channel_id: remix.channel_id });
  return remix;
}

function showRemixPreview_(chatId, userId, data) {
  const ad = data.ad_id ? getRecord_('Ads', data.ad_id) : null;
  const links = (data.additional_links || []).join('\n');
  const preview = [
    'پیش‌نمایش انتشار',
    '🎵 نام موزیک: ' + data.title,
    '🎤 Artist: ' + data.artist,
    '🎚 Remixer: ' + data.remixer_name,
    data.description ? '📝 ' + data.description : '',
    data.instagram_url ? '🔗 Instagram: ' + data.instagram_url : '',
    data.hashtags || '',
    data.cover_file_id ? '🖼 کاور: آماده' : '🖼 کاور: ندارد',
    data.video_file_id || data.video_url ? '🎬 ویدیو: آماده' : '🎬 ویدیو: ندارد',
    data.demo_mode === 'manual' ? '🎧 دمو: آماده' : '🎧 دمو: ندارد',
    data.access_level === 'vip' ? '👑 دسترسی: VIP' : '🆓 دسترسی: رایگان',
    links,
    ad ? '📣 تبلیغ: ' + ad.title : ''
  ].filter(Boolean).join('\n');
  saveSession_(userId, 'upload_remix', 'confirm', data);
  sendPlatformText_(chatId, preview + '\n\nبرای انتشار تأیید کنید یا لغو کنید.', replyKeyboard_([
    ['✅ تأیید و انتشار'],
    ['✏️ ویرایش', '❌ لغو آپلود']
  ]));
}

function formatRemixCaption_(remix) {
  const ad = remix.ad_id ? getRecord_('Ads', remix.ad_id) : null;
  const channel = getRecord_('Channels', String(remix.channel_id));
  const settings = parseJson_(channel && channel.settings_json, {});
  const additional = parseJson_(remix.additional_links_json, []);
  const tags = [remix.hashtags, settings.hashtags || settings.default_hashtags].filter(Boolean).join(' ');
  const replacements = {
    '{{title}}': String(remix.title || ''),
    '{{artist}}': String(remix.artist || ''),
    '{{remixer}}': String(remix.remixer_name || ''),
    '{{description}}': String(remix.description || '')
  };
  let body;
  if (settings.caption_template) {
    body = String(settings.caption_template);
    Object.keys(replacements).forEach(function (token) {
      body = body.split(token).join(replacements[token]);
    });
  } else {
    body = [
      '🎧 NEW REMIX RELEASE',
      '',
      '🎵 نام موزیک: ' + remix.title,
      '🎤 Artist: ' + remix.artist,
      '🎚 Remixer: ' + remix.remixer_name,
      remix.description ? '📝 توضیحات: ' + remix.description : '',
      remix.instagram_url ? '🔗 Instagram: ' + remix.instagram_url : '',
      remix.video_url ? '🎬 Video: ' + remix.video_url : '',
      remix.remixer_telegram ? '📲 Telegram: ' + remix.remixer_telegram : '',
      additional.length ? '🔗 لینک‌ها: ' + additional.join(' | ') : ''
    ].filter(Boolean).join('\n');
  }
  const lines = [body, tags, settings.signature || '', adIsActive_(ad) ? '📣 ' + ad.text : ''].filter(Boolean);
  return truncateText_(lines.join('\n'), 950);
}

function remixInlineKeyboard_(remix, botUsername) {
  const rows = [[{
    text: '⬇️ دریافت موزیک کامل',
    url: 'https://t.me/' + botUsername + '?start=dl_' + encodeURIComponent(String(remix.remix_id))
  }]];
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

function publishRemix_(chatId, actorId, remixId) {
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status === 'deleted') return sendPlatformText_(chatId, 'ریمیکس پیدا نشد.');
  if (!isOwner_(actorId) && (String(remix.owner_id) !== String(actorId) || !hasPermission_(actorId, 'P1'))) return showAccessDenied_(chatId);
  if (remix.status !== 'draft' && remix.status !== 'scheduled') {
    return sendPlatformText_(chatId, 'این ریمیکس قبلاً منتشر شده یا در وضعیت قابل‌انتشار نیست. برای جلوگیری از انتشار تکراری، عملیات متوقف شد.');
  }
  const channel = getRecord_('Channels', String(remix.channel_id));
  if (!channel || channel.status !== 'active' || !canAccessChannel_(actorId, channel)) return sendPlatformText_(chatId, 'کانال مقصد در دسترس نیست یا غیرفعال است.');
  try {
    checkBotChannelAdmin_(channel.channel_id);
    const bot = telegramRequest_('getMe', {});
    if (!bot.username) throw new Error('برای ساخت لینک دانلود، ربات باید username داشته باشد.');
    const inlineRows = remixInlineKeyboard_(remix, bot.username);
    const markup = { inline_keyboard: inlineRows };
    const ad = remix.ad_id ? getRecord_('Ads', remix.ad_id) : null;
    const caption = formatRemixCaption_(remix);
    let posted;
    let mediaType = '';
    if (remix.video_file_id) {
      posted = telegramRequest_('sendVideo', {
        chat_id: channel.channel_id,
        video: remix.video_file_id,
        caption: caption,
        reply_markup: markup
      });
      mediaType = 'video';
    } else if (remix.cover_file_id) {
      posted = telegramRequest_('sendPhoto', {
        chat_id: channel.channel_id,
        photo: remix.cover_file_id,
        caption: caption,
        reply_markup: markup
      });
      mediaType = 'photo';
    } else if (remix.demo_file_id) {
      posted = telegramRequest_('sendAudio', {
        chat_id: channel.channel_id,
        audio: remix.demo_file_id,
        caption: caption,
        reply_markup: markup
      });
      mediaType = 'audio';
    } else {
      posted = telegramRequest_('sendMessage', {
        chat_id: channel.channel_id,
        text: caption,
        reply_markup: markup
      });
      mediaType = 'text';
    }

    remix.status = 'published';
    remix.channel_message_id = String(posted.message_id);
    remix.published_at = new Date();
    remix.published_media_type = mediaType;
    if (mediaType === 'audio' && remix.demo_file_id) remix.demo_message_id = String(posted.message_id);
    saveRecord_('Remixes', remix);
    if (adIsActive_(ad)) {
      ad.views = Number(ad.views || 0) + 1;
      saveRecord_('Ads', ad);
    }

    if (remix.demo_file_id && mediaType !== 'audio') {
      try {
        const demo = telegramRequest_('sendAudio', {
          chat_id: channel.channel_id,
          audio: remix.demo_file_id,
          caption: '🎧 دمو: ' + remix.title
        });
        remix.demo_message_id = String(demo.message_id);
        saveRecord_('Remixes', remix);
      } catch (demoError) {
        logError_('publish_demo', demoError, '');
      }
    }

    enqueueForwardJob_(actorId, remix.owner_id, channel.channel_id, posted.message_id, remix.remix_id);
    logActivity_(actorId, 'remix', 'publish', remix.remix_id, 'ok', { channel_id: channel.channel_id, message_id: posted.message_id });
    clearSession_(actorId);
    sendPlatformText_(chatId, '✅ ریمیکس در کانال «' + channel.display_name + '» منتشر شد.', isOwner_(actorId) ? ownerKeyboard_() : remixerKeyboard_(actorId));
  } catch (error) {
    logError_('publishRemix_', error, '');
    sendPlatformText_(chatId, 'انتشار ناموفق بود: ' + safeErrorMessage_(error) + '\nپیش‌نویس حفظ شد و می‌توانید بعد از رفع مشکل دوباره تلاش کنید.');
  }
}

function deliverRemix_(chatId, userId, remixId, source) {
  const remix = getRecord_('Remixes', String(remixId));
  if (!remix || remix.status !== 'published' || !remix.audio_file_id) {
    return sendPlatformText_(chatId, 'این موزیک پیدا نشد یا فایل آن در دسترس نیست.', userKeyboard_(userId));
  }
  if (String(remix.access_level) === 'vip' && !userIsVipForRemix_(userId, remix) && !isOwner_(userId)) {
    return sendPlatformText_(chatId, 'این موزیک ویژهٔ اعضای VIP است. برای مشاهدهٔ پلن‌ها، «👑 عضویت VIP» را بزنید.', userKeyboard_(userId));
  }

  const missing = checkRequiredMemberships_(userId, remix);
  if (missing.length) return showMembershipPrompt_(chatId, userId, remix, missing);

  try {
    telegramRequest_('sendAudio', {
      chat_id: chatId,
      audio: remix.audio_file_id,
      caption: '🎵 ' + remix.title + '\n🎤 ' + remix.artist + '\n🎚 ' + remix.remixer_name
    });
    appendRecord_('Downloads', {
      download_id: newId_(),
      user_id: String(userId),
      remix_id: String(remix.remix_id),
      channel_id: String(remix.channel_id),
      requested_at: new Date(),
      status: 'sent',
      source: source || 'bot'
    });
    remix.downloads_total = Number(remix.downloads_total || 0) + 1;
    saveRecord_('Remixes', remix);
    logActivity_(userId, 'download', 'send_audio', remix.remix_id, 'ok', {});
  } catch (error) {
    logError_('deliverRemix_', error, '');
    sendPlatformText_(chatId, 'ارسال فایل ناموفق بود. لطفاً کمی بعد دوباره تلاش کنید.', userKeyboard_(userId));
  }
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
  const missing = checkRequiredMemberships_(userId, remix);
  if (missing.length) return showMembershipPrompt_(query.message.chat.id, userId, remix, missing);
  deliverRemix_(query.message.chat.id, userId, remixId, 'membership_check');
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
  if (!remix) return sendPlatformText_(message.chat.id, 'این ریمیکس دیگر در دسترس نیست.');
  saveSession_(message.from.id, 'remix_detail', 'action', { remix_id: remixId });
  showRemixDetails_(message.chat.id, message.from.id, remix);
}

function showRemixDetails_(chatId, userId, remix) {
  if (!remix) return sendPlatformText_(chatId, 'ریمیکس پیدا نشد.');
  const published = asDate_(remix.published_at);
  const text = [
    remix.access_level === 'vip' ? '👑 ریمیکس VIP' : '🎵 ریمیکس',
    'نام: ' + remix.title,
    'آرتیست: ' + remix.artist,
    'ریمیکسر: ' + remix.remixer_name,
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
    ['🏠 منوی اصلی']
  ]);
}

function showMyRemixes_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const rows = listRecords_('Remixes').filter(function (remix) {
    return isOwner_(userId) || String(remix.owner_id) === String(userId);
  }).slice(-30).reverse();
  const text = rows.length ? rows.map(function (remix) {
    return '• ' + remix.title + ' — ' + remix.status + ' — ' + remix.remix_id;
  }).join('\n') : 'ریمیکسی ثبت نشده است.';
  sendPlatformText_(chatId, text, remixManagementKeyboard_(userId));
}

function startScheduleRemix_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  saveSession_(userId, 'schedule_remix', 'remix_id', {});
  sendPlatformText_(chatId, 'شناسهٔ پیش‌نویس ریمیکس را وارد کنید.');
}

function handleScheduleRemixInput_(message, session) {
  const userId = String(message.from.id);
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(message.chat.id);
  const text = String(message.text || '').trim();
  const data = session.data || {};
  if (session.step === 'remix_id') {
    const remix = getRecord_('Remixes', text);
    if (!remix || (!isOwner_(userId) && String(remix.owner_id) !== userId) || remix.status !== 'draft') {
      return sendPlatformText_(message.chat.id, 'پیش‌نویس قابل‌دسترسی پیدا نشد.');
    }
    data.remix_id = String(remix.remix_id);
    saveSession_(userId, 'schedule_remix', 'time', data);
    return sendPlatformText_(message.chat.id, 'زمان انتشار را با قالب YYYY-MM-DD HH:MM و منطقهٔ زمانی پروژه وارد کنید.');
  }
  if (session.step === 'time') {
    const scheduled = new Date(text.replace(' ', 'T') + ':00');
    if (!isFinite(scheduled.getTime()) || scheduled.getTime() <= Date.now()) return sendPlatformText_(message.chat.id, 'زمان آینده و با قالب YYYY-MM-DD HH:MM وارد کنید.');
    const remix = getRecord_('Remixes', data.remix_id);
    remix.status = 'scheduled';
    saveRecord_('Remixes', remix);
    appendRecord_('PublishQueue', {
      job_id: newId_(), remix_id: String(remix.remix_id), scheduled_at: scheduled,
      status: 'queued', created_at: new Date(), created_by: userId
    });
    logActivity_(userId, 'remix', 'schedule', remix.remix_id, 'ok', { scheduled_at: scheduled.toISOString() });
    clearSession_(userId);
    sendPlatformText_(message.chat.id, '✅ انتشار زمان‌بندی شد: ' + scheduled.toLocaleString(), isOwner_(userId) ? ownerKeyboard_() : remixerKeyboard_(userId));
  }
}

function demoManagementMenu_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P9')) return showAccessDenied_(chatId);
  sendPlatformText_(chatId, 'مدیریت دمو\nدموی دستی در روند آپلود پشتیبانی می‌شود. ساخت خودکار کلیپ صوتی به سرویس پردازش مانند Cloud Run/FFmpeg نیاز دارد؛ Apps Script به‌تنهایی فایل صوتی را برش نمی‌دهد.', remixerKeyboard_(userId));
}
