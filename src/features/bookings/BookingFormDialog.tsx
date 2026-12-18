import { useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { isApiError } from '../../api';
import { BOOKING_RULES, validateBooking } from '../../domain';
import type { Booking } from '../../domain';
import { Dialog } from '../../ui/Dialog';
import { formatDay, formatDuration } from './format';
import {
  durationOf,
  endOptions,
  startOptions,
  toBookingInput,
  valuesForCreate,
  valuesForEdit,
  withStart,
} from './formModel';
import type { FormContext, FormValues, TimeOption } from './formModel';
import { describeSaveFailure, toFieldErrors, toRemoteErrors } from './messages';
import { useSaveBooking } from './queries';

export type BookingFormMode =
  | { kind: 'create'; start: number }
  | { kind: 'edit'; booking: Booking };

type BookingFormDialogProps = {
  date: string;
  mode: BookingFormMode;
  /** The day's bookings as currently known; refreshed underneath the open form. */
  bookings: readonly Booking[];
  now: Date;
  onClose: () => void;
  onSaved: (booking: Booking) => void;
};

const unavailableSuffix: Record<NonNullable<TimeOption['unavailable']>, string> = {
  past: ' (прошло)',
  busy: ' (занято)',
};

/** The chosen value always stays selectable, so a refresh can never wipe the user's choice. */
function withCurrent(options: TimeOption[], current: string): TimeOption[] {
  return options.some((option) => option.value === current)
    ? options
    : [{ value: current, unavailable: null }, ...options];
}

export function BookingFormDialog({
  date,
  mode,
  bookings,
  now,
  onClose,
  onSaved,
}: BookingFormDialogProps) {
  const editedId = mode.kind === 'edit' ? mode.booking.id : undefined;
  const context: FormContext = { date, bookings, now, ignoreId: editedId };

  const [values, setValues] = useState<FormValues>(() =>
    mode.kind === 'edit' ? valuesForEdit(mode.booking) : valuesForCreate(mode.start, context),
  );
  const save = useSaveBooking(date);

  const startRef = useRef<HTMLSelectElement>(null);
  const endRef = useRef<HTMLSelectElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const ids = { start: useId(), end: useId(), title: useId(), alert: useId() };

  // Rules run on every change against the freshest list we have, so the
  // feedback is immediate and updates by itself after a 409 refresh.
  const issues = useMemo(
    () =>
      validateBooking(toBookingInput(date, values), { now, existing: bookings, ignoreId: editedId }),
    [date, values, now, bookings, editedId],
  );
  const localErrors = toFieldErrors(issues);

  const failure = isApiError(save.error)
    ? save.error.failure
    : save.error
      ? ({ kind: 'unknown', status: 0 } as const)
      : null;
  const remote = failure?.kind === 'validation' ? toRemoteErrors(failure.issues) : null;
  const errors = { ...remote?.fields, ...localErrors };
  const alertMessage =
    failure === null ? null : remote ? remote.general : describeSaveFailure(failure);

  const change = (next: FormValues) => {
    setValues(next);
    // The server's verdict referred to the previous values.
    if (save.isError) save.reset();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;

    if (issues.length > 0) {
      const firstInvalid = localErrors.start ? startRef : localErrors.end ? endRef : titleRef;
      firstInvalid.current?.focus();
      return;
    }
    save.mutate({ id: editedId, input: toBookingInput(date, values) }, { onSuccess: onSaved });
  };

  const duration = durationOf(values);
  const starts = withCurrent(startOptions(context), values.start);
  const ends = withCurrent(endOptions(values.start, context), values.end);

  const renderOptions = (options: TimeOption[], current: string) =>
    options.map((option) => (
      <option
        key={option.value}
        value={option.value}
        disabled={option.unavailable !== null && option.value !== current}
      >
        {option.value}
        {option.unavailable ? unavailableSuffix[option.unavailable] : ''}
      </option>
    ));

  return (
    <Dialog
      title={mode.kind === 'edit' ? 'Изменить бронь' : 'Новая бронь'}
      onClose={onClose}
      busy={save.isPending}
    >
      <form className="form" onSubmit={handleSubmit} noValidate aria-describedby={ids.alert}>
        <p className="form__date">{formatDay(date)}</p>

        <div id={ids.alert} role="alert" className="form__alert-slot">
          {alertMessage && <p className="banner banner--danger">{alertMessage}</p>}
        </div>

        <div className="form__row">
          <div className="field">
            <label htmlFor={ids.start}>Начало</label>
            <select
              id={ids.start}
              ref={startRef}
              data-autofocus
              value={values.start}
              onChange={(event) => change(withStart(values, event.target.value, context))}
              aria-invalid={errors.start ? true : undefined}
              aria-describedby={errors.start ? `${ids.start}-error` : undefined}
            >
              {renderOptions(starts, values.start)}
            </select>
            {errors.start && (
              <p id={`${ids.start}-error`} className="field__error">
                {errors.start}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor={ids.end}>Окончание</label>
            <select
              id={ids.end}
              ref={endRef}
              value={values.end}
              onChange={(event) => change({ ...values, end: event.target.value })}
              aria-invalid={errors.end ? true : undefined}
              aria-describedby={errors.end ? `${ids.end}-error` : `${ids.end}-hint`}
            >
              {renderOptions(ends, values.end)}
            </select>
            {errors.end ? (
              <p id={`${ids.end}-error`} className="field__error">
                {errors.end}
              </p>
            ) : (
              <p id={`${ids.end}-hint`} className="field__hint">
                {duration === null ? ' ' : `Длительность: ${formatDuration(duration)}`}
              </p>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor={ids.title}>
            Название <span className="field__optional">необязательно</span>
          </label>
          <input
            id={ids.title}
            ref={titleRef}
            type="text"
            value={values.title}
            maxLength={BOOKING_RULES.titleMaxLength}
            placeholder="Например, планёрка команды"
            autoComplete="off"
            onChange={(event) => change({ ...values, title: event.target.value })}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? `${ids.title}-error` : undefined}
          />
          {errors.title && (
            <p id={`${ids.title}-error`} className="field__error">
              {errors.title}
            </p>
          )}
        </div>

        <div className="form__actions">
          <button type="button" className="button" onClick={onClose} disabled={save.isPending}>
            Отмена
          </button>
          <button type="submit" className="button button--primary" aria-busy={save.isPending}>
            {save.isPending
              ? 'Сохраняем…'
              : mode.kind === 'edit'
                ? 'Сохранить изменения'
                : 'Забронировать'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
