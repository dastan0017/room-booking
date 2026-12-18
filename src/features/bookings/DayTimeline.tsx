import type { CSSProperties } from 'react';
import { BOOKING_RULES, formatTime, minutesOfDay, toDateKey } from '../../domain';
import type { Booking, BookingSegment, DaySegment, FreeSegment } from '../../domain';
import { EditIcon, PlusIcon, TrashIcon } from '../../ui/icons';
import { formatBookingRange, formatDay, formatRange } from './format';

type DayTimelineProps = {
  date: string;
  segments: readonly DaySegment[];
  now: Date;
  onCreate: (start: number) => void;
  onEdit: (booking: Booking) => void;
  onDelete: (booking: Booking) => void;
};

const { dayStart, dayEnd, step } = BOOKING_RULES;

/** Height of a segment in grid rows; the stylesheet multiplies it by the row height. */
const rows = (minutes: number): CSSProperties => ({ '--rows': minutes / step }) as CSSProperties;

const gridTimes = Array.from({ length: (dayEnd - dayStart) / step }, (_, index) => dayStart + index * step);

/** The printed time scale on the left. Purely visual: every segment announces its own time. */
export function TimeScale() {
  return (
    <div className="sheet__scale" aria-hidden="true">
      {gridTimes.map((time) => (
        <span key={time} className={time % 60 === 0 ? 'sheet__time sheet__time--hour' : 'sheet__time'}>
          {formatTime(time)}
        </span>
      ))}
    </div>
  );
}

function FreeSlot({ segment, onCreate }: { segment: FreeSegment; onCreate: (start: number) => void }) {
  if (segment.bookable) {
    return (
      <button
        type="button"
        className="slot slot--free"
        onClick={() => onCreate(segment.start)}
        aria-label={`Свободно с ${formatTime(segment.start)}. Забронировать`}
      >
        <span className="slot__state">Свободно</span>
        <span className="slot__action">
          <PlusIcon />
          Забронировать
        </span>
      </button>
    );
  }
  return (
    <div className={segment.past ? 'slot slot--past' : 'slot'}>
      <span className="visually-hidden">{formatRange(segment)}: </span>
      <span className="slot__state">{segment.past ? 'Прошло' : 'Меньше 30 минут'}</span>
    </div>
  );
}

function BookingBlock({
  segment,
  running,
  onEdit,
  onDelete,
}: {
  segment: BookingSegment;
  running: boolean;
  onEdit: (booking: Booking) => void;
  onDelete: (booking: Booking) => void;
}) {
  const { booking, started } = segment;
  const range = formatBookingRange(booking);
  return (
    <div className={started ? 'booking booking--started' : 'booking'}>
      <div className="booking__info">
        <span className="booking__time">{range}</span>
        <span className={booking.title ? 'booking__title' : 'booking__title booking__title--empty'}>
          {booking.title ?? 'Без названия'}
        </span>
        {started && <span className="booking__flag">{running ? 'Идёт сейчас' : 'Завершена'}</span>}
      </div>
      {!started && (
        <div className="booking__actions">
          <button
            type="button"
            className="icon-button"
            onClick={() => onEdit(booking)}
            aria-label={`Изменить бронь ${range}`}
            title="Изменить"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            className="icon-button icon-button--danger"
            onClick={() => onDelete(booking)}
            aria-label={`Удалить бронь ${range}`}
            title="Удалить"
          >
            <TrashIcon />
          </button>
        </div>
      )}
    </div>
  );
}

export function DayTimeline({ date, segments, now, onCreate, onEdit, onDelete }: DayTimelineProps) {
  const isToday = date === toDateKey(now);
  const nowMinutes = minutesOfDay(now);
  const showNowLine = isToday && nowMinutes >= dayStart && nowMinutes <= dayEnd;

  return (
    <div className="sheet">
      <TimeScale />
      <div className="sheet__track">
        <ol className="sheet__segments" aria-label={`Расписание на ${formatDay(date)}`}>
          {segments.map((segment) => (
            <li
              key={`${segment.kind}-${segment.start}`}
              className="sheet__segment"
              style={rows(segment.end - segment.start)}
            >
              {segment.kind === 'free' ? (
                <FreeSlot segment={segment} onCreate={onCreate} />
              ) : (
                <BookingBlock
                  segment={segment}
                  running={isToday && nowMinutes < segment.end}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              )}
            </li>
          ))}
        </ol>
        {showNowLine && (
          <div className="sheet__now" style={rows(nowMinutes - dayStart)} aria-hidden="true">
            <span className="sheet__now-label">сейчас {formatTime(nowMinutes)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Same footprint as the real timeline, so nothing jumps when data arrives. */
export function DayTimelineSkeleton() {
  return (
    <div className="sheet sheet--loading" role="status" aria-busy="true">
      <TimeScale />
      <div className="sheet__track">
        <span className="visually-hidden">Загружаем расписание…</span>
      </div>
    </div>
  );
}
