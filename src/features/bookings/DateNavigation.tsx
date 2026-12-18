import { isValidDateKey, shiftDateKey } from '../../domain';
import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons';

type DateNavigationProps = {
  date: string;
  today: string;
  onChange: (date: string) => void;
};

export function DateNavigation({ date, today, onChange }: DateNavigationProps) {
  return (
    <nav className="date-nav" aria-label="Выбор даты">
      <button
        type="button"
        className="icon-button icon-button--outlined"
        onClick={() => onChange(shiftDateKey(date, -1))}
        aria-label="Предыдущий день"
      >
        <ChevronLeftIcon />
      </button>
      <label className="visually-hidden" htmlFor="selected-date">
        Дата
      </label>
      <input
        id="selected-date"
        className="date-nav__input"
        type="date"
        value={date}
        // Clearing the field yields an empty string: keep the current day instead.
        onChange={(event) => {
          if (isValidDateKey(event.target.value)) onChange(event.target.value);
        }}
      />
      <button
        type="button"
        className="icon-button icon-button--outlined"
        onClick={() => onChange(shiftDateKey(date, 1))}
        aria-label="Следующий день"
      >
        <ChevronRightIcon />
      </button>
      <button type="button" className="button" onClick={() => onChange(today)} disabled={date === today}>
        Сегодня
      </button>
    </nav>
  );
}
