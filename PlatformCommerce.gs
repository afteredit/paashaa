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
