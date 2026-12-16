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
