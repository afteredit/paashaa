const MAX_ARTISTS_PER_REMIX_ = 8;
const MAX_ARTIST_NAME_LENGTH_ = 60;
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
  return String(url || '').replace(/^https:\/\/(?:www\.)?/i, '').split(/[/?#]/)[0] || 'لینک';
}

function parsePostLinkInput_(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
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
      return advanceUpload_(chatId, userId, 'remixer_name', data, 'نام ریمیکسر را وارد کنید' + (data.remixer_name ? ' یا «⏭ رد کردن» برای استفاده از «' + data.remixer_name + '».' : '.'));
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
    if (text === '⏭ رد کردن') data.instagram_url = '';
    else if (!isSafeHttpsUrl_(text)) return sendPlatformText_(chatId, 'لینک اینستاگرام باید با https:// شروع شود یا «⏭ رد کردن» را بزنید.');
    else data.instagram_url = text;
    return advanceUpload_(chatId, userId, 'remixer_telegram', data, 'آیدی @username یا لینک HTTPS تلگرام ریمیکسر را بفرستید یا رد کنید.');
  }
  if (step === 'remixer_telegram') {
    if (text === '⏭ رد کردن') data.remixer_telegram = '';
    else if (!normalizeTelegramProfileLink_(text)) return sendPlatformText_(chatId, 'آیدی را به شکل @username یا لینک https://t.me/username بفرستید، یا رد کنید.');
    else data.remixer_telegram = text;
    return advanceUpload_(chatId, userId, 'additional_links', data, 'لینک‌های اضافی را هرکدام در یک خط بفرستید؛ می‌توانید بنویسید «نام لینک | https://example.com».');
  }
  if (step === 'additional_links') {
    if (text === '⏭ رد کردن') data.additional_links = [];
    else {
      const links = parsePostLinkInput_(message.text || '');
      if (!links || !links.length) return sendPlatformText_(chatId, 'هر خط باید یک URL با https:// باشد؛ برای عنوان سفارشی از قالب «Spotify | https://... » استفاده کنید.');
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
    created_at: new Date(),
    published_at: '',
    downloads_total: 0
  };
  saveRecord_('Remixes', remix);
  rememberArtistNames_(remix.owner_id, userId, parseArtistNames_(remix.artist));
  logActivity_(userId, 'remix', 'draft_created', remix.remix_id, 'ok', { channel_id: remix.channel_id });
  return remix;
}

function showRemixPreview_(chatId, userId, data) {
  const ad = data.ad_id ? getRecord_('Ads', data.ad_id) : null;
  const links = (data.additional_links || []).map(function (link) {
    const parsed = normalizePostLink_(link, 'Link');
    return parsed ? parsed.label + ': ' + parsed.url : String(link || '');
  }).filter(Boolean).join('\n');
  const artists = parseArtistNames_(data.artist || '').map(function (name) { return name + ' — ' + artistHashtag_(name); }).join('\n');
  const preview = [
    'پیش‌نمایش انتشار',
    '🎵 ' + data.title + ' — Remix',
    '🎤 Artist:\n' + artists,
    '🎚 Remixer: ' + data.remixer_name,
    data.description ? '📝 ' + data.description : '',
    data.instagram_url ? '🔗 Instagram: ' + data.instagram_url : '',
    data.hashtags || '',
    data.cover_file_id ? '🖼 کاور عکس: آماده' : data.video_file_id ? '🎬 کاور ویدیویی: آماده' : '🖼 کاور: ندارد',
    data.video_url ? '🔗 ویدیوی مکمل: ' + data.video_url : '',
    data.demo_mode === 'manual' ? '🎧 دمو: آماده (' + (data.demo_media_type === 'voice' ? 'Voice' : 'Audio') + ')' : '🎧 دمو: ندارد',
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

function formatRemixCaption_(remix) {
  const channel = getRecord_('Channels', String(remix.channel_id));
  const settings = parseJson_(channel && channel.settings_json, {});
  const ad = remix.ad_id ? getRecord_('Ads', String(remix.ad_id)) : null;
  const artists = parseArtistNames_(remix.artist || '').slice(0, MAX_ARTISTS_PER_REMIX_);
  const title = truncateText_(remix.title || '', 120);
  const remixerName = truncateText_(remix.remixer_name || '', 60);
  const channelId = String(remix.channel_id || '');
  const artistTags = artists.map(artistHashtag_);
  const artistLines = artists.map(function (artist, index) {
    return { name: artist, hashtag: artistTags[index] || '' };
  });
  const storedTags = [remix.hashtags, settings.hashtags || settings.default_hashtags]
    .map(function (value) { return String(value || '').trim(); }).filter(Boolean).join(' ');
  const allTags = [artistTags.filter(Boolean).join(' '), storedTags].filter(Boolean).join(' ');
  const links = [];
  if (isSafeHttpsUrl_(remix.instagram_url)) links.push({ label: 'Instagram', url: String(remix.instagram_url).trim() });
  if (isSafeHttpsUrl_(remix.video_url)) links.push({ label: 'Video', url: String(remix.video_url).trim() });
  const telegramLink = normalizeTelegramProfileLink_(remix.remixer_telegram);
  if (telegramLink) links.push(telegramLink);
  parseJson_(remix.additional_links_json, []).forEach(function (item) {
    const link = normalizePostLink_(item, 'Link');
    if (link) links.push(link);
  });
  const linksHtml = links.slice(0, 4).map(function (link) {
    return '<a href="' + escapeHtml_(link.url) + '">' + escapeHtml_(link.label) + '</a>';
  });
  const blocks = [
    { html: '<b>NEW REMIX RELEASE</b>', text: 'NEW REMIX RELEASE' },
    { html: '<b>' + escapeHtml_(title) + ' – Remix</b>', text: title + ' – Remix' },
    {
      html: '<b>Artist:</b>' + (artistLines.length ? '\n' + artistLines.map(function (line) {
        return escapeHtml_(line.name) + (line.hashtag ? ' — ' + escapeHtml_(line.hashtag) : '');
      }).join('\n') : '\n—'),
      text: 'Artist:\n' + (artistLines.map(function (line) {
        return line.name + (line.hashtag ? ' — ' + line.hashtag : '');
      }).join('\n') || '—'),
      compactHtml: '<b>Artist:</b>' + (artistTags.some(Boolean) ? '\n' + artistTags.filter(Boolean).map(escapeHtml_).join('\n') : '\n—'),
      compactText: 'Artist:\n' + (artistTags.filter(Boolean).join('\n') || '—'),
      artistBlock: true
    }
  ];

  const description = truncateText_(remix.description || '', 180);
  if (description) blocks.push({ html: '<b>Details:</b> ' + escapeHtml_(description), text: 'Details: ' + description, optional: 'description' });
  if (storedTags) blocks.push({ html: escapeHtml_(truncateText_(storedTags, 140)), text: truncateText_(storedTags, 140), optional: 'tags' });
  if (linksHtml.length) blocks.push({ html: '<b>Links:</b> ' + linksHtml.join(' · '), text: 'Links: ' + linksHtml.map(function (link) { return captionVisibleText_(link); }).join(' · '), optional: 'links' });

  if (settings.caption_template) {
    const templateHtmlValues = {
      '{{title}}': escapeHtml_(title),
      '{{artist}}': artists.map(escapeHtml_).join('\n'),
      '{{remixer}}': escapeHtml_(remixerName),
      '{{description}}': escapeHtml_(description),
      '{{hashtags}}': escapeHtml_(allTags),
      '{{channel_id}}': escapeHtml_(channelId),
      '{{links}}': linksHtml.join(' · ')
    };
    let template = String(settings.caption_template);
    Object.keys(templateHtmlValues).forEach(function (token) { template = template.split(token).join(templateHtmlValues[token]); });
    const plainTemplate = captionVisibleText_(template);
    if (plainTemplate.trim()) blocks.push({ html: template, text: plainTemplate, optional: 'template' });
  }

  if (adIsActive_(ad) && ad.text) {
    const adText = truncateText_(ad.text, 120);
    blocks.push({ html: '📣 ' + escapeHtml_(adText), text: '📣 ' + adText, optional: 'ad' });
  }
  if (settings.signature) {
    const signature = truncateText_(settings.signature, 80);
    blocks.push({ html: escapeHtml_(signature), text: signature, optional: 'signature' });
  }
  blocks.push({ html: '<b>Remixer:</b> ' + escapeHtml_(remixerName || '—'), text: 'Remixer: ' + (remixerName || '—') });
  blocks.push({ html: '<b>Remix Channel ID:</b> <code>' + escapeHtml_(channelId) + '</code>', text: 'Remix Channel ID: ' + channelId });

  ['signature', 'ad', 'template', 'description', 'tags', 'links'].forEach(function (optionalKey) {
    const visibleLength = blocks.map(function (block) { return block.text; }).join('\n\n').length;
    if (visibleLength > 950) {
      const index = blocks.findIndex(function (block) { return block.optional === optionalKey; });
      if (index >= 0) blocks.splice(index, 1);
    }
  });
  const artistIndex = blocks.findIndex(function (block) { return block.artistBlock; });
  const visibleLength = blocks.map(function (block) { return block.text; }).join('\n\n').length;
  if (artistIndex >= 0 && visibleLength > 950) {
    blocks[artistIndex].html = blocks[artistIndex].compactHtml;
    blocks[artistIndex].text = blocks[artistIndex].compactText;
  }
  return blocks.map(function (block) { return block.html; }).join('\n\n');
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
          caption: '<b>🎧 DEMO</b> · ' + escapeHtml_(truncateText_(remix.title, 100)),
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
    const audioIsDocument = String(remix.audio_media_type || '') === 'document';
    const payload = {
      chat_id: chatId,
      caption: '🎵 ' + remix.title + '\n🎤 ' + remix.artist + '\n🎚 ' + remix.remixer_name
    };
    payload[audioIsDocument ? 'document' : 'audio'] = remix.audio_file_id;
    telegramRequest_(audioIsDocument ? 'sendDocument' : 'sendAudio', payload);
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
    logActivity_(userId, 'download', audioIsDocument ? 'send_document' : 'send_audio', remix.remix_id, 'ok', {});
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
    ['🗑 حذف ریمیکس'],
    ['🏠 منوی اصلی']
  ]);
}

function manageableRemixes_(userId) {
  const actorId = String(userId);
  return listRecords_('Remixes').filter(function (remix) {
    return remix.status !== 'deleted' && (isOwner_(actorId) || String(remix.owner_id) === actorId);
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
  if (!isOwner_(actorId) && String(remix.owner_id) !== actorId) return showAccessDenied_(chatId);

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
    if (!remix || remix.status === 'deleted' || (!isOwner_(userId) && String(remix.owner_id) !== userId)) {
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
    if (!remix || remix.status === 'deleted' || (!isOwner_(userId) && String(remix.owner_id) !== userId)) {
      clearSession_(userId);
      return sendPlatformText_(chatId, 'ریمیکس دیگر در دسترس نیست یا دسترسی تغییر کرده است.', remixManagementKeyboard_(userId));
    }
    return softDeleteRemix_(chatId, userId, remix.remix_id);
  }
  return sendPlatformText_(chatId, 'مرحلهٔ حذف ریمیکس نامشخص است. /cancel را بفرستید.');
}

function showMyRemixes_(chatId, userId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const rows = listRecords_('Remixes').filter(function (remix) {
    return remix.status !== 'deleted' && (isOwner_(userId) || String(remix.owner_id) === String(userId));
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
