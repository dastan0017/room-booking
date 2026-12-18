import { useState } from 'react';
import { isValidDateKey, toDateKey } from '../domain';
import type { DemoControls } from './demo';

/** The page keeps the selected day in the URL, so the panel needs no access to its state. */
function currentDate(): string {
  const value = new URLSearchParams(window.location.search).get('date');
  return value !== null && isValidDateKey(value) ? value : toDateKey(new Date());
}

export function DemoPanel({ controls }: { controls: DemoControls }) {
  const [message, setMessage] = useState('');

  return (
    <details className="demo">
      <summary>Демо-режим: как проверить конфликт и ошибку</summary>
      <p>
        Бэкенда нет: запросы перехватывает MSW, данные лежат в localStorage этого браузера. Вторая
        вкладка работает с тем же «сервером».
      </p>
      <div className="demo__actions">
        <button
          type="button"
          className="button"
          onClick={() => {
            const booking = controls.bookAsColleague(currentDate());
            setMessage(
              booking
                ? `Коллега занял ${booking.start}–${booking.end}. Страница об этом не знает: попробуйте забронировать это время, сервер ответит 409.`
                : 'На выбранный день свободных слотов нет.',
            );
          }}
        >
          Занять слот за спиной интерфейса
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            controls.failNextList();
            setMessage('Следующая загрузка расписания вернёт 500. Нажмите «Обновить расписание» или смените день.');
          }}
        >
          Сломать следующую загрузку
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            controls.reset();
            window.location.reload();
          }}
        >
          Сбросить демо-данные
        </button>
      </div>
      <p className="demo__message" role="status">
        {message}
      </p>
    </details>
  );
}
