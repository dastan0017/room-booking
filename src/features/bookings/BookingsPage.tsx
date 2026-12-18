import { useEffect, useMemo, useState } from 'react';
import { isApiError } from '../../api';
import { buildDaySchedule, toDateKey } from '../../domain';
import type { Booking } from '../../domain';
import { PlusIcon, RefreshIcon } from '../../ui/icons';
import { BookingFormDialog } from './BookingFormDialog';
import { DateNavigation } from './DateNavigation';
import { DayTimeline, DayTimelineSkeleton } from './DayTimeline';
import { DeleteBookingDialog } from './DeleteBookingDialog';
import { formatBookingCount, formatBookingRange, formatDay, formatDuration } from './format';
import { useNow, useSelectedDate } from './hooks';
import { describeLoadFailure } from './messages';
import { useDayBookings } from './queries';

type OpenDialog =
  | { kind: 'create'; start: number }
  | { kind: 'edit'; booking: Booking }
  | { kind: 'delete'; booking: Booking }
  | null;

const NOTICE_LIFETIME_MS = 5000;

export function BookingsPage() {
  const [date, setDate] = useSelectedDate();
  const now = useNow();
  const today = toDateKey(now);
  const query = useDayBookings(date);

  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (notice === '') return;
    const timer = window.setTimeout(() => setNotice(''), NOTICE_LIFETIME_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const bookings = useMemo(() => query.data ?? [], [query.data]);
  const segments = useMemo(() => buildDaySchedule(date, bookings, now), [date, bookings, now]);

  const isPastDate = date < today;
  const firstFree = segments.find((segment) => segment.kind === 'free' && segment.bookable);
  const freeMinutes = segments.reduce(
    (total, segment) =>
      segment.kind === 'free' && !segment.past ? total + (segment.end - segment.start) : total,
    0,
  );
  const hasData = query.data !== undefined;
  const loadFailure = isApiError(query.error) ? query.error.failure : null;

  const closeDialog = () => setDialog(null);

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1 className="page__title">Переговорная</h1>
          <p className="page__lede">
            Рабочий день с 09:00 до 18:00. Бронь от 30 минут до 2 часов.
          </p>
        </div>
        <button
          type="button"
          className="button button--primary"
          disabled={!hasData || !firstFree}
          onClick={() => firstFree && setDialog({ kind: 'create', start: firstFree.start })}
        >
          <PlusIcon />
          Новая бронь
        </button>
      </header>

      <DateNavigation date={date} today={today} onChange={setDate} />

      <main className="day">
        <div className="day__heading">
          <h2 className="day__title">
            {formatDay(date)}
            {date === today && <span className="day__tag">сегодня</span>}
          </h2>
          <div className="day__meta">
            {hasData && (
              <p className="day__summary">
                {bookings.length === 0 ? 'Броней нет' : formatBookingCount(bookings.length)}
                {freeMinutes > 0 && `, свободно ${formatDuration(freeMinutes)}`}
              </p>
            )}
            <button
              type="button"
              className="icon-button icon-button--outlined"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              aria-label="Обновить расписание"
              title="Обновить расписание"
            >
              <RefreshIcon />
            </button>
          </div>
        </div>

        {query.isPending ? (
          <DayTimelineSkeleton />
        ) : !hasData ? (
          <div className="state" role="alert">
            <p className="state__title">Расписание не загрузилось</p>
            <p>{describeLoadFailure(loadFailure)}</p>
            <button type="button" className="button button--primary" onClick={() => void query.refetch()}>
              Повторить
            </button>
          </div>
        ) : (
          <>
            {query.isError && (
              <p className="banner banner--warning" role="alert">
                Не удалось обновить расписание, показаны данные с прошлой загрузки.
              </p>
            )}
            {isPastDate ? (
              <p className="banner">Этот день уже прошёл. Брони можно только посмотреть.</p>
            ) : bookings.length === 0 ? (
              <p className="banner">
                На этот день броней нет. Выберите свободное время в расписании или нажмите «Новая
                бронь».
              </p>
            ) : !firstFree ? (
              <p className="banner">На этот день свободного времени не осталось.</p>
            ) : null}
            <DayTimeline
              date={date}
              segments={segments}
              now={now}
              onCreate={(start) => setDialog({ kind: 'create', start })}
              onEdit={(booking) => setDialog({ kind: 'edit', booking })}
              onDelete={(booking) => setDialog({ kind: 'delete', booking })}
            />
          </>
        )}
      </main>

      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && (
        <BookingFormDialog
          date={date}
          mode={dialog}
          bookings={bookings}
          now={now}
          onClose={closeDialog}
          onSaved={(booking) => {
            closeDialog();
            setNotice(
              dialog.kind === 'edit'
                ? `Изменения сохранены: ${formatBookingRange(booking)}`
                : `Забронировано: ${formatBookingRange(booking)}`,
            );
          }}
        />
      )}

      {dialog?.kind === 'delete' && (
        <DeleteBookingDialog
          booking={dialog.booking}
          onClose={closeDialog}
          onDeleted={(booking) => {
            closeDialog();
            setNotice(`Бронь удалена: ${formatBookingRange(booking)}`);
          }}
        />
      )}

      <p className="notice" role="status" data-visible={notice !== ''}>
        {notice}
      </p>
    </div>
  );
}
