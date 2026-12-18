/** All user-facing wording for rules and failures lives here, not in the domain or the API layer. */
import type { ApiFailure, RemoteIssue } from '../../api';
import type { BookingField, BookingIssue, BookingIssueCode } from '../../domain';
import { describeBooking } from './format';

const issueMessages: Record<BookingIssueCode, string> = {
  INVALID_DATE: 'Укажите корректную дату.',
  INVALID_TIME: 'Укажите время в формате ЧЧ:ММ.',
  OUTSIDE_WORKING_HOURS: 'Переговорная работает с 09:00 до 18:00.',
  OFF_STEP: 'Время выбирается с шагом 30 минут.',
  END_NOT_AFTER_START: 'Окончание должно быть позже начала.',
  TOO_SHORT: 'Бронь не может быть короче 30 минут.',
  TOO_LONG: 'Бронь не может быть длиннее 2 часов.',
  DATE_IN_PAST: 'Этот день уже прошёл.',
  START_IN_PAST: 'Это время уже прошло. Выберите более позднее начало.',
  TITLE_TOO_LONG: 'Название не длиннее 80 символов.',
  CONFLICT: 'Это время пересекается с другой бронью.',
};

const FALLBACK = 'Сервер не принял данные. Проверьте поля и попробуйте ещё раз.';

export function describeIssue(issue: BookingIssue): string {
  if (issue.code === 'CONFLICT') {
    return `Пересекается с бронью ${describeBooking(issue.conflictsWith)}.`;
  }
  return issueMessages[issue.code];
}

const isKnownCode = (code: string): code is BookingIssueCode => code in issueMessages;
const isKnownField = (field: string): field is BookingField =>
  field === 'date' || field === 'start' || field === 'end' || field === 'title';

export type FieldErrors = Partial<Record<BookingField, string>>;

/** First message per field, in the order the rules reported them. */
export function toFieldErrors(issues: readonly BookingIssue[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) errors[issue.field] ??= describeIssue(issue);
  return errors;
}

/**
 * Same, for issues the server sent back. Codes and fields are untrusted
 * strings here, so anything unfamiliar lands in a general message instead.
 */
export function toRemoteErrors(issues: readonly RemoteIssue[]): {
  fields: FieldErrors;
  general: string | null;
} {
  const fields: FieldErrors = {};
  let general: string | null = issues.length === 0 ? FALLBACK : null;
  for (const { code, field } of issues) {
    if (isKnownCode(code) && isKnownField(field)) fields[field] ??= issueMessages[code];
    else general = FALLBACK;
  }
  return { fields, general };
}

/** Wording for a failed list request. */
export function describeLoadFailure(failure: ApiFailure | null): string {
  if (failure?.kind === 'network') {
    return 'Нет связи с сервером. Проверьте подключение и попробуйте снова.';
  }
  return 'Не удалось загрузить расписание. Попробуйте снова.';
}

/** Wording for a failed create, update or delete. Validation issues are shown per field instead. */
export function describeSaveFailure(failure: ApiFailure): string {
  switch (failure.kind) {
    case 'conflict': {
      const taken = failure.conflictsWith
        ? `Это время только что заняли: ${describeBooking(failure.conflictsWith)}.`
        : 'Это время только что заняли.';
      return `${taken} Расписание обновлено, ваши данные сохранены. Выберите другое время.`;
    }
    case 'validation':
      return FALLBACK;
    case 'not-found':
      return 'Эту бронь уже удалили. Закройте окно и создайте новую.';
    case 'locked':
      return 'Бронь уже началась, изменить или удалить её нельзя.';
    case 'network':
      return 'Нет связи с сервером. Данные в форме сохранены: проверьте подключение и повторите.';
    case 'unknown':
      return 'Сервер ответил ошибкой. Данные в форме сохранены: попробуйте ещё раз.';
  }
}
