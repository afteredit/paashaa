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
