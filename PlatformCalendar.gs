const TEHRAN_TIME_ZONE_ = 'Asia/Tehran';
const SCHEDULE_REMIX_PAGE_SIZE_ = 10;
const SCHEDULE_MINUTE_CHOICES_ = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const JALALI_MONTH_NAMES_ = Object.freeze([
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
]);
const GREGORIAN_MONTH_NAMES_ = Object.freeze([
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]);
const JALALI_BREAKS_ = Object.freeze([-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178]);

function padCalendarNumber_(value) {
  return String(value).padStart(2, '0');
}

function datePartsInTimeZone_(date, timeZone) {
  const value = asDate_(date);
  if (!value) return null;
  try {
    const formatted = Utilities.formatDate(value, timeZone || TEHRAN_TIME_ZONE_, 'yyyy-MM-dd-HH-mm');
    const match = String(formatted).match(/^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$/);
    if (match) return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]), hour: Number(match[4]), minute: Number(match[5]) };
  } catch (ignored) {}
  const shifted = new Date(value.getTime() + 210 * 60000);
  return {
    year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(), minute: shifted.getUTCMinutes()
  };
}

function timeZoneOffsetMinutes_(date, timeZone) {
  try {
    const value = String(Utilities.formatDate(asDate_(date), timeZone || TEHRAN_TIME_ZONE_, 'Z'));
    const match = value.match(/^([+-])(\d{2})(\d{2})$/);
    if (match) {
      const minutes = Number(match[2]) * 60 + Number(match[3]);
      return match[1] === '-' ? -minutes : minutes;
    }
  } catch (ignored) {}
  // Tehran has observed UTC+03:30 since the end of daylight saving in 2022.
  return 210;
}

function dateFromTimeZoneParts_(parts, timeZone) {
  const year = Number(parts && parts.year);
  const month = Number(parts && parts.month);
  const day = Number(parts && parts.day);
  const hour = Number(parts && parts.hour);
  const minute = Number(parts && parts.minute);
  if (!isFinite(year) || year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error('تاریخ یا ساعت انتخاب‌شده معتبر نیست.');
  }
  const wallClockUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const normalized = new Date(wallClockUtc);
  if (normalized.getUTCFullYear() !== year || normalized.getUTCMonth() + 1 !== month || normalized.getUTCDate() !== day) {
    throw new Error('روز انتخاب‌شده در این ماه وجود ندارد.');
  }
  let candidate = new Date(wallClockUtc - timeZoneOffsetMinutes_(new Date(wallClockUtc), timeZone) * 60000);
  candidate = new Date(wallClockUtc - timeZoneOffsetMinutes_(candidate, timeZone) * 60000);
  const actual = datePartsInTimeZone_(candidate, timeZone);
  if (!actual || actual.year !== year || actual.month !== month || actual.day !== day || actual.hour !== hour || actual.minute !== minute) {
    throw new Error('این زمان در منطقهٔ زمانی انتخاب‌شده معتبر نیست.');
  }
  return candidate;
}

function calendarDiv_(value, divisor) {
  return Math.trunc(Number(value) / Number(divisor));
}

function calendarMod_(value, divisor) {
  return Number(value) - calendarDiv_(value, divisor) * Number(divisor);
}

function jalaliCalendarInfo_(jy, withoutLeap) {
  const year = Number(jy);
  const breaks = JALALI_BREAKS_;
  const gy = year + 621;
  let leapJ = -14;
  let jp = breaks[0];
  let jm = 0;
  let jump = 0;
  let leap = 0;
  let n = 0;
  if (year < breaks[0] || year >= breaks[breaks.length - 1]) throw new Error('سال شمسی خارج از محدودهٔ تقویم است.');
  for (let index = 1; index < breaks.length; index += 1) {
    jm = breaks[index];
    jump = jm - jp;
    if (year < jm) break;
    leapJ += calendarDiv_(jump, 33) * 8 + calendarDiv_(calendarMod_(jump, 33), 4);
    jp = jm;
  }
  n = year - jp;
  leapJ += calendarDiv_(n, 33) * 8 + calendarDiv_(calendarMod_(n, 33) + 3, 4);
  if (calendarMod_(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = calendarDiv_(gy, 4) - calendarDiv_((calendarDiv_(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (withoutLeap) return { gy: gy, march: march };
  if (jump - n < 6) n = n - jump + calendarDiv_(jump + 4, 33) * 33;
  leap = calendarMod_(calendarMod_(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap: leap, gy: gy, march: march };
}

function gregorianDayNumber_(gy, gm, gd) {
  let days = calendarDiv_((Number(gy) + calendarDiv_(Number(gm) - 8, 6) + 100100) * 1461, 4)
    + calendarDiv_(153 * calendarMod_(Number(gm) + 9, 12) + 2, 5)
    + Number(gd) - 34840408;
  days -= calendarDiv_(calendarDiv_(Number(gy) + 100100 + calendarDiv_(Number(gm) - 8, 6), 100) * 3, 4);
  return days + 752;
}

function dayNumberToGregorian_(jdn) {
  let j = 4 * Number(jdn) + 139361631;
  j = j + calendarDiv_(calendarDiv_(4 * Number(jdn) + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = calendarDiv_(calendarMod_(j, 1461), 4) * 5 + 308;
  const day = calendarDiv_(calendarMod_(i, 153), 5) + 1;
  const month = calendarMod_(calendarDiv_(i, 153), 12) + 1;
  const year = calendarDiv_(j, 1461) - 100100 + calendarDiv_(8 - month, 6);
  return { year: year, month: month, day: day };
}

function jalaliDayNumber_(jy, jm, jd) {
  const calendar = jalaliCalendarInfo_(jy, true);
  return gregorianDayNumber_(calendar.gy, 3, calendar.march)
    + (Number(jm) - 1) * 31 - calendarDiv_(Number(jm), 7) * (Number(jm) - 7) + Number(jd) - 1;
}

function dayNumberToJalali_(jdn) {
  const gy = dayNumberToGregorian_(jdn).year;
  let jy = gy - 621;
  const calendar = jalaliCalendarInfo_(jy, false);
  const firstDay = gregorianDayNumber_(gy, 3, calendar.march);
  let offset = Number(jdn) - firstDay;
  if (offset >= 0) {
    if (offset <= 185) return { year: jy, month: 1 + calendarDiv_(offset, 31), day: calendarMod_(offset, 31) + 1 };
    offset -= 186;
  } else {
    jy -= 1;
    offset += 179;
    if (calendar.leap === 1) offset += 1;
  }
  return { year: jy, month: 7 + calendarDiv_(offset, 30), day: calendarMod_(offset, 30) + 1 };
}

function gregorianToJalali_(gy, gm, gd) {
  return dayNumberToJalali_(gregorianDayNumber_(gy, gm, gd));
}

function jalaliToGregorian_(jy, jm, jd) {
  const month = Number(jm);
  const day = Number(jd);
  if (month < 1 || month > 12) throw new Error('ماه شمسی معتبر نیست.');
  const monthLength = month <= 6 ? 31 : month <= 11 ? 30 : (jalaliCalendarInfo_(jy, false).leap === 0 ? 30 : 29);
  if (day < 1 || day > monthLength) throw new Error('روز انتخاب‌شده در این ماه شمسی وجود ندارد.');
  return dayNumberToGregorian_(jalaliDayNumber_(jy, month, day));
}

function daysInCalendarMonth_(calendarType, year, month) {
  const monthNumber = Number(month);
  if (calendarType === 'jalali') {
    if (monthNumber >= 1 && monthNumber <= 6) return 31;
    if (monthNumber >= 7 && monthNumber <= 11) return 30;
    if (monthNumber === 12) return jalaliCalendarInfo_(year, false).leap === 0 ? 30 : 29;
    return 0;
  }
  if (monthNumber < 1 || monthNumber > 12) return 0;
  return new Date(Date.UTC(Number(year), monthNumber, 0)).getUTCDate();
}

function calendarDateToGregorian_(calendarType, year, month, day) {
  if (calendarType === 'jalali') return jalaliToGregorian_(year, month, day);
  return { year: Number(year), month: Number(month), day: Number(day) };
}

function calendarYears_(calendarType) {
  const current = datePartsInTimeZone_(new Date(), TEHRAN_TIME_ZONE_);
  const base = calendarType === 'jalali'
    ? gregorianToJalali_(current.year, current.month, current.day).year
    : current.year;
  return [base, base + 1, base + 2, base + 3, base + 4];
}

function scheduleCalendarLabel_(type) {
  return type === 'jalali' ? 'شمسی' : 'میلادی';
}

function scheduleMonthLabel_(calendarType, month) {
  const name = calendarType === 'jalali' ? JALALI_MONTH_NAMES_[month - 1] : GREGORIAN_MONTH_NAMES_[month - 1];
  return padCalendarNumber_(month) + ' · ' + name;
}

function isCalendarDayBeforeToday_(calendarType, year, month, day) {
  const current = datePartsInTimeZone_(new Date(), TEHRAN_TIME_ZONE_);
  const currentCalendar = calendarType === 'jalali'
    ? gregorianToJalali_(current.year, current.month, current.day)
    : current;
  if (year !== currentCalendar.year) return year < currentCalendar.year;
  if (month !== currentCalendar.month) return month < currentCalendar.month;
  return day < currentCalendar.day;
}

function scheduleKeyboard_(session) {
  const data = session && session.data || {};
  const step = String(session && session.step || '');
  let rows = [];
  const withNavigation = function (values) {
    values.push(['🏠 منوی اصلی', '❌ لغو عملیات']);
    return replyKeyboard_(values);
  };
  if (step === 'remix') {
    rows = (data.remix_labels || []).map(function (label) { return [String(label)]; });
    const navigation = [];
    if (Number(data.page || 0) > 0) navigation.push('⬅️ صفحهٔ قبل');
    if (Number(data.page || 0) + 1 < Number(data.page_count || 0)) navigation.push('➡️ صفحهٔ بعد');
    if (navigation.length) rows.push(navigation);
    return withNavigation(rows);
  }
  if (step === 'calendar') return withNavigation([['🗓 میلادی', '🌙 شمسی']]);
  if (step === 'year') {
    rows = calendarYears_(data.calendar_type).map(function (year) { return ['سال ' + year]; });
    return withNavigation(rows);
  }
  if (step === 'month') {
    const selectableMonths = [];
    for (let month = 1; month <= 12; month += 1) {
      const lastDay = daysInCalendarMonth_(data.calendar_type, Number(data.year), month);
      if (lastDay && !isCalendarDayBeforeToday_(data.calendar_type, Number(data.year), month, lastDay)) selectableMonths.push(month);
    }
    for (let index = 0; index < selectableMonths.length; index += 3) {
      rows.push(selectableMonths.slice(index, index + 3).map(function (value) {
        return padCalendarNumber_(value) + ' · ' + (data.calendar_type === 'jalali' ? JALALI_MONTH_NAMES_[value - 1] : GREGORIAN_MONTH_NAMES_[value - 1]);
      }));
    }
    return withNavigation(rows);
  }
  if (step === 'day') {
    const days = daysInCalendarMonth_(data.calendar_type, data.year, data.month);
    for (let day = 1; day <= days; day += 7) {
      const row = [];
      for (let value = day; value <= Math.min(day + 6, days); value += 1) {
        if (!isCalendarDayBeforeToday_(data.calendar_type, Number(data.year), Number(data.month), value)) row.push(padCalendarNumber_(value));
      }
      if (row.length) rows.push(row);
    }
    return withNavigation(rows);
  }
  if (step === 'hour') {
    for (let hour = 0; hour < 24; hour += 4) {
      rows.push([hour, hour + 1, hour + 2, hour + 3].map(padCalendarNumber_));
    }
    return withNavigation(rows);
  }
  if (step === 'minute') {
    for (let index = 0; index < SCHEDULE_MINUTE_CHOICES_.length; index += 4) {
      rows.push(SCHEDULE_MINUTE_CHOICES_.slice(index, index + 4).map(padCalendarNumber_));
    }
    return withNavigation(rows);
  }
  if (step === 'confirm') return withNavigation([['✅ تأیید زمان‌بندی'], ['🔁 تغییر تاریخ']]);
  return withNavigation(rows);
}

function renderScheduleRemixList_(chatId, userId, page, notice) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const remixes = manageableRemixes_(userId).filter(function (remix) {
    return remix.status === 'draft' || remix.status === 'scheduled';
  });
  if (!remixes.length) return sendPlatformText_(chatId, notice || 'پیش‌نویس یا ریمیکس زمان‌بندی‌شده‌ای برای انتشار ندارید.', remixManagementKeyboard_(userId));
  const pageCount = Math.ceil(remixes.length / SCHEDULE_REMIX_PAGE_SIZE_);
  const currentPage = Math.min(Math.max(0, Number(page) || 0), pageCount - 1);
  const current = remixes.slice(currentPage * SCHEDULE_REMIX_PAGE_SIZE_, (currentPage + 1) * SCHEDULE_REMIX_PAGE_SIZE_);
  const labels = current.map(function (remix, index) {
    return '📅 ' + (index + 1) + '. ' + truncateText_(remix.title || remix.remix_id, 34) + ' — ' + remixStatusLabel_(remix.status);
  });
  saveSession_(userId, 'schedule_remix', 'remix', {
    page: currentPage, page_count: pageCount,
    remix_ids: current.map(function (remix) { return String(remix.remix_id); }),
    remix_labels: labels
  });
  return sendPlatformText_(chatId, (notice ? notice + '\n' : '') + 'ریمیکس را برای زمان‌بندی انتخاب کنید (' + (currentPage + 1) + '/' + pageCount + '):', scheduleKeyboard_({ step: 'remix', data: { page: currentPage, page_count: pageCount, remix_labels: labels } }));
}

function startScheduleCalendar_(chatId, userId, remix) {
  if (!remix || !canManageRemix_(userId, remix) || (remix.status !== 'draft' && remix.status !== 'scheduled')) {
    return sendPlatformText_(chatId, 'فقط پیش‌نویس یا ریمیکس زمان‌بندی‌شدهٔ قابل‌دسترسی را می‌توان زمان‌بندی کرد.');
  }
  const data = { remix_id: String(remix.remix_id) };
  saveSession_(userId, 'schedule_remix', 'calendar', data);
  return sendPlatformText_(chatId, 'نوع تقویم را انتخاب کنید؛ همهٔ ساعت‌ها بر اساس Asia/Tehran هستند.', scheduleKeyboard_({ step: 'calendar', data: data }));
}

function startScheduleRemix_(chatId, userId, remixId) {
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  if (remixId) return startScheduleCalendar_(chatId, userId, getRecord_('Remixes', String(remixId)));
  return renderScheduleRemixList_(chatId, userId, 0, '');
}

function dateForScheduleSelection_(data) {
  const gregorian = calendarDateToGregorian_(data.calendar_type, Number(data.year), Number(data.month), Number(data.day));
  return dateFromTimeZoneParts_({
    year: gregorian.year, month: gregorian.month, day: gregorian.day,
    hour: Number(data.hour), minute: Number(data.minute)
  }, TEHRAN_TIME_ZONE_);
}

function scheduledPublishDateForRemix_(remixId) {
  const jobs = listRecords_('PublishQueue').filter(function (job) {
    return String(job.remix_id) === String(remixId) && job.status === 'queued' && asDate_(job.scheduled_at);
  }).sort(function (a, b) {
    return asDate_(a.scheduled_at).getTime() - asDate_(b.scheduled_at).getTime();
  });
  return jobs.length ? asDate_(jobs[jobs.length - 1].scheduled_at) : null;
}

function cancelScheduledPublishJobs_(remixId) {
  let cancelled = 0;
  listRecords_('PublishQueue').forEach(function (job) {
    if (String(job.remix_id) !== String(remixId) || job.status !== 'queued') return;
    job.status = 'cancelled';
    saveRecord_('PublishQueue', job);
    cancelled += 1;
  });
  return cancelled;
}

function scheduleRemixAt_(chatId, userId, remixId, scheduled) {
  const remix = getRecord_('Remixes', String(remixId));
  const date = asDate_(scheduled);
  if (!remix || !canManageRemix_(userId, remix) || (remix.status !== 'draft' && remix.status !== 'scheduled')) {
    return sendPlatformText_(chatId, 'پیش‌نویس قابل‌زمان‌بندی پیدا نشد یا دسترسی تغییر کرده است.');
  }
  if (!date || date.getTime() <= Date.now()) return sendPlatformText_(chatId, 'زمان انتخابی باید در آیندهٔ Asia/Tehran باشد.');
  cancelScheduledPublishJobs_(remix.remix_id);
  remix.status = 'scheduled';
  remix.updated_at = new Date();
  remix.updated_by = String(userId);
  saveRecord_('Remixes', remix);
  appendRecord_('PublishQueue', {
    job_id: newId_(), remix_id: String(remix.remix_id), scheduled_at: date,
    status: 'queued', created_at: new Date(), created_by: String(userId)
  });
  logActivity_(userId, 'remix', 'schedule', remix.remix_id, 'ok', {
    scheduled_at: date.toISOString(), time_zone: TEHRAN_TIME_ZONE_
  });
  clearSession_(userId);
  sendPlatformText_(chatId, '✅ زمان‌بندی انتشار ثبت شد: ' + tehranDateTimeLabel_(date) + ' (Asia/Tehran).');
  return showManagedRemixDetail_(chatId, userId, remix);
}

function handleScheduleRemixInput_(message, session) {
  const userId = String(message.from.id);
  const chatId = message.chat.id;
  if (!isOwner_(userId) && !hasPermission_(userId, 'P1')) return showAccessDenied_(chatId);
  const text = String(message.text || '').trim();
  const data = session.data || {};

  if (session.step === 'remix') {
    if (text === '⬅️ صفحهٔ قبل') return renderScheduleRemixList_(chatId, userId, Number(data.page || 0) - 1, '');
    if (text === '➡️ صفحهٔ بعد') return renderScheduleRemixList_(chatId, userId, Number(data.page || 0) + 1, '');
    const match = text.match(/^📅\s*(\d+)\./);
    const remixId = match && (data.remix_ids || [])[Number(match[1]) - 1];
    const remix = remixId && getRecord_('Remixes', String(remixId));
    if (!remix || !canManageRemix_(userId, remix) || (remix.status !== 'draft' && remix.status !== 'scheduled')) {
      return renderScheduleRemixList_(chatId, userId, Number(data.page || 0), 'فهرست تغییر کرده؛ دوباره انتخاب کنید.');
    }
    return startScheduleCalendar_(chatId, userId, remix);
  }

  if (session.step === 'calendar') {
    if (text === '🗓 میلادی') data.calendar_type = 'gregorian';
    else if (text === '🌙 شمسی') data.calendar_type = 'jalali';
    else return sendPlatformText_(chatId, 'تقویم شمسی یا میلادی را با دکمه انتخاب کنید.', scheduleKeyboard_(session));
    saveSession_(userId, 'schedule_remix', 'year', data);
    return sendPlatformText_(chatId, 'سال را انتخاب کنید.', scheduleKeyboard_({ step: 'year', data: data }));
  }

  if (session.step === 'year') {
    const match = text.match(/^سال (\d{4})$/);
    const years = calendarYears_(data.calendar_type);
    if (!match || years.indexOf(Number(match[1])) === -1) return sendPlatformText_(chatId, 'سال را فقط از دکمه‌های نمایش‌داده‌شده انتخاب کنید.', scheduleKeyboard_(session));
    data.year = Number(match[1]);
    saveSession_(userId, 'schedule_remix', 'month', data);
    return sendPlatformText_(chatId, 'ماه را انتخاب کنید.', scheduleKeyboard_({ step: 'month', data: data }));
  }

  if (session.step === 'month') {
    const match = text.match(/^(\d{2}) · /);
    const month = match && Number(match[1]);
    if (!month || month < 1 || month > 12) return sendPlatformText_(chatId, 'ماه را فقط از دکمه‌ها انتخاب کنید.', scheduleKeyboard_(session));
    data.month = month;
    const monthDays = daysInCalendarMonth_(data.calendar_type, data.year, month);
    if (monthDays < 1 || isCalendarDayBeforeToday_(data.calendar_type, Number(data.year), month, monthDays)) return sendPlatformText_(chatId, 'این ماه گذشته است؛ یک ماه امروز یا آینده را انتخاب کنید.', scheduleKeyboard_(session));
    saveSession_(userId, 'schedule_remix', 'day', data);
    return sendPlatformText_(chatId, 'روز را با دکمه انتخاب کنید.', scheduleKeyboard_({ step: 'day', data: data }));
  }

  if (session.step === 'day') {
    const day = Number(text);
    const days = daysInCalendarMonth_(data.calendar_type, data.year, data.month);
    if (!/^\d{2}$/.test(text) || day < 1 || day > days || isCalendarDayBeforeToday_(data.calendar_type, data.year, data.month, day)) {
      return sendPlatformText_(chatId, 'روز معتبر و امروز یا آینده را از دکمه‌ها انتخاب کنید.', scheduleKeyboard_(session));
    }
    data.day = day;
    saveSession_(userId, 'schedule_remix', 'hour', data);
    return sendPlatformText_(chatId, 'ساعت را بر اساس زمان تهران انتخاب کنید.', scheduleKeyboard_({ step: 'hour', data: data }));
  }

  if (session.step === 'hour') {
    const hour = Number(text);
    if (!/^\d{2}$/.test(text) || hour < 0 || hour > 23) return sendPlatformText_(chatId, 'ساعت را فقط از دکمه‌های ۰۰ تا ۲۳ انتخاب کنید.', scheduleKeyboard_(session));
    data.hour = hour;
    saveSession_(userId, 'schedule_remix', 'minute', data);
    return sendPlatformText_(chatId, 'دقیقه را با فاصله‌های پنج‌دقیقه‌ای انتخاب کنید.', scheduleKeyboard_({ step: 'minute', data: data }));
  }

  if (session.step === 'minute') {
    const minute = Number(text);
    if (!/^\d{2}$/.test(text) || SCHEDULE_MINUTE_CHOICES_.indexOf(minute) === -1) return sendPlatformText_(chatId, 'دقیقه را از دکمه‌های نمایش‌داده‌شده انتخاب کنید.', scheduleKeyboard_(session));
    data.minute = minute;
    let date;
    try { date = dateForScheduleSelection_(data); }
    catch (error) { return sendPlatformText_(chatId, safeErrorMessage_(error), scheduleKeyboard_(session)); }
    if (date.getTime() <= Date.now()) {
      saveSession_(userId, 'schedule_remix', 'hour', data);
      return sendPlatformText_(chatId, 'زمان انتخاب‌شده گذشته است؛ یک ساعت آینده را انتخاب کنید.', scheduleKeyboard_({ step: 'hour', data: data }));
    }
    data.scheduled_at_iso = date.toISOString();
    saveSession_(userId, 'schedule_remix', 'confirm', data);
    return sendPlatformText_(chatId, 'زمان انتشار: ' + tehranDateTimeLabel_(date, data.calendar_type) + ' (' + scheduleCalendarLabel_(data.calendar_type) + ', Asia/Tehran).\nزمان‌بندی شود؟', scheduleKeyboard_({ step: 'confirm', data: data }));
  }

  if (session.step === 'confirm') {
    if (text === '🔁 تغییر تاریخ') {
      saveSession_(userId, 'schedule_remix', 'calendar', data);
      return sendPlatformText_(chatId, 'نوع تقویم را انتخاب کنید.', scheduleKeyboard_({ step: 'calendar', data: data }));
    }
    if (text !== '✅ تأیید زمان‌بندی') return sendPlatformText_(chatId, 'از دکمه‌های تأیید یا تغییر تاریخ استفاده کنید.', scheduleKeyboard_(session));
    const date = asDate_(data.scheduled_at_iso);
    if (!date || date.getTime() <= Date.now()) {
      saveSession_(userId, 'schedule_remix', 'hour', data);
      return sendPlatformText_(chatId, 'زمان انتخاب‌شده گذشته است؛ یک ساعت آینده را انتخاب کنید.', scheduleKeyboard_({ step: 'hour', data: data }));
    }
    return scheduleRemixAt_(chatId, userId, data.remix_id, date);
  }

  return sendPlatformText_(chatId, 'مرحلهٔ زمان‌بندی نامشخص است؛ دوباره از فهرست ریمیکس‌ها شروع کنید.');
}

function tehranDateTimeLabel_(date, calendarType) {
  const parts = datePartsInTimeZone_(date, TEHRAN_TIME_ZONE_);
  if (!parts) return 'نامشخص';
  const selected = calendarType === 'jalali'
    ? gregorianToJalali_(parts.year, parts.month, parts.day)
    : parts;
  return selected.year + '/' + padCalendarNumber_(selected.month) + '/' + padCalendarNumber_(selected.day)
    + ' ' + padCalendarNumber_(parts.hour) + ':' + padCalendarNumber_(parts.minute);
}
