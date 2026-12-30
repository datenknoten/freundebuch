import type { IGetUpcomingDatesResult } from '../models/queries/friend-dates.queries.js';

interface LocaleStrings {
  header: string;
  today: string;
  tomorrow: string;
  inDays: (n: number) => string;
  birthday: string;
  anniversary: string;
  /** Age phrasing for a birthday, e.g. "turns 30" */
  birthdayAge: (n: number) => string;
  /** Year count for non-birthday dates, e.g. "30 years" */
  yearsCount: (n: number) => string;
  footer: (url: string) => string;
  months: string[];
  formatDate: (month: number, day: number) => string;
}

const locales: { en: LocaleStrings } & Record<string, LocaleStrings> = {
  en: {
    header: 'Freundebuch - Upcoming dates',
    today: 'Today',
    tomorrow: 'Tomorrow',
    inDays(n) {
      return `In ${n} days`;
    },
    birthday: 'birthday',
    anniversary: 'wedding anniversary',
    birthdayAge(n) {
      return `turns ${n}`;
    },
    yearsCount(n) {
      return `${n} year${n === 1 ? '' : 's'}`;
    },
    footer(url) {
      return `View your Freundebuch: ${url}`;
    },
    months: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    formatDate: function (month, day) {
      return `${this.months[month - 1]} ${day}`;
    },
  },
  de: {
    header: 'Freundebuch - Bevorstehende Termine',
    today: 'Heute',
    tomorrow: 'Morgen',
    inDays(n) {
      return `In ${n} Tagen`;
    },
    birthday: 'Geburtstag',
    anniversary: 'Hochzeitstag',
    birthdayAge(n) {
      return `wird ${n}`;
    },
    yearsCount(n) {
      return `${n} Jahr${n === 1 ? '' : 'e'}`;
    },
    footer(url) {
      return `Dein Freundebuch öffnen: ${url}`;
    },
    months: [
      'Januar',
      'Februar',
      'März',
      'April',
      'Mai',
      'Juni',
      'Juli',
      'August',
      'September',
      'Oktober',
      'November',
      'Dezember',
    ],
    formatDate: function (month, day) {
      return `${day}. ${this.months[month - 1]}`;
    },
  },
};

function getLocale(lang: string) {
  return locales[lang] ?? locales.en;
}

function getDayPhrase(l: LocaleStrings, daysUntil: number) {
  if (daysUntil === 0) {
    return l.today;
  }
  if (daysUntil === 1) {
    return l.tomorrow;
  }
  return l.inDays(daysUntil);
}

function getEventLabel(l: LocaleStrings, dateType: string, label: string | null) {
  if (dateType === 'birthday') {
    return l.birthday;
  }
  if (dateType === 'anniversary') {
    return l.anniversary;
  }
  return label ?? dateType;
}

function extractMonthDay(date: Date) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return { month, day };
}

/**
 * Resolve the actual upcoming occurrence date by adding `daysUntil` (the value
 * the SQL query computed) to today. Using this for both the displayed date and
 * the age keeps the notification consistent with the query logic, including its
 * leap-year handling (e.g. a Feb 29 date is shown as Feb 28 in non-leap years).
 */
function getUpcomingOccurrence(daysUntil: number) {
  const now = new Date();
  // All-local date arithmetic, matching how date_value is read.
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntil);
}

/**
 * Age (or number of years) the date marks on its upcoming occurrence; null when
 * the birth year is unknown or the age is not positive.
 */
function computeAge(dateValue: Date, isYearKnown: boolean, occurrence: Date) {
  if (isYearKnown === false) {
    return null;
  }

  const age = occurrence.getFullYear() - dateValue.getFullYear();

  return age > 0 ? age : null;
}

function findAgePhrase(l: LocaleStrings, dateType: string, age: number | null) {
  if (age === null) {
    return undefined;
  }
  if (dateType === 'birthday') {
    return l.birthdayAge(age);
  }
  return l.yearsCount(age);
}

/**
 * Escape values that are interpolated into the HTML notification body. The HTML
 * is delivered as a Matrix `formatted_body`, so user-controlled values such as
 * the friend's display name and custom date labels must be escaped to prevent
 * HTML injection.
 */
function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Returns both a plain-text and an HTML version of the digest. */
export function formatNotificationMessage(
  dates: IGetUpcomingDatesResult[],
  locale: string,
  instanceUrl?: string,
) {
  const l = getLocale(locale);

  const plainLines: string[] = [l.header, ''];
  const htmlLines: string[] = [`<b>${l.header}</b>`, ''];

  for (const date of dates) {
    const daysUntil = date.days_until ?? 0;
    const dayPhrase = getDayPhrase(l, daysUntil);
    const eventLabel = getEventLabel(l, date.date_type, date.label);
    const occurrence = getUpcomingOccurrence(daysUntil);
    const { month, day } = extractMonthDay(occurrence);
    const formattedDate = l.formatDate(month, day);

    const age = computeAge(date.date_value, date.is_year_known, occurrence);
    const agePhrase = findAgePhrase(l, date.date_type, age);
    const datePart = agePhrase !== undefined ? `${formattedDate}, ${agePhrase}` : formattedDate;

    const plainLine = `${dayPhrase}: ${date.friend_display_name}'s ${eventLabel} (${datePart})`;
    const htmlLine = `${dayPhrase}: <b>${escapeHtml(date.friend_display_name)}</b>'s ${escapeHtml(eventLabel)} (${escapeHtml(datePart)})`;

    plainLines.push(plainLine);
    htmlLines.push(htmlLine);
  }

  if (instanceUrl !== undefined && instanceUrl !== '') {
    plainLines.push('', l.footer(instanceUrl));
    htmlLines.push(
      '',
      `<a href="${escapeHtml(instanceUrl)}">${escapeHtml(l.footer(instanceUrl))}</a>`,
    );
  }

  return {
    plain: plainLines.join('\n'),
    html: htmlLines.join('<br>'),
  };
}
