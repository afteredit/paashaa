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
