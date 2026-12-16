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
      '🎵 ' + remix.title + ' — Remix\n🎤 Artist:\n' + artists + '\n🎚 Remixer: ' + (remix.remixer_name || '—') +
      '\n📝 Story: ' + (remix.description || '—') +
      (remix.hashtags ? '\n🏷 ' + remix.hashtags : '') +
      '\n📎 رسانه: ' + media + '\nشناسهٔ پیش‌نویس: ' + remix.remix_id + '\n\nفقط ذخیره شود یا همین حالا در کانال مقصد منتشر شود؟',
      sessionKeyboard_(choiceSession)
    );
  }

  if (session.step === 'choice') {
    const remix = getRecord_('Remixes', String(data.remix_id || ''));
    if (!remix || remix.status !== 'draft' || (!isOwner_(userId) && String(remix.owner_id) !== userId)) {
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
