// @vitest-environment jsdom
/**
 * The page against the BookingsApi interface. A hand-written double stands in
 * for the backend, which is the same seam a real API would plug into.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { ApiError } from '../../api';
import type { BookingsApi } from '../../api';
import { shiftDateKey, toDateKey } from '../../domain';
import type { Booking, BookingInput } from '../../domain';

const TOMORROW = shiftDateKey(toDateKey(new Date()), 1);

const booking = (id: string, start: string, end: string, title?: string): Booking => ({
  id,
  date: TOMORROW,
  start,
  end,
  ...(title === undefined ? {} : { title }),
});

/** An in-memory backend whose contents the test can change behind the UI's back. */
function createFakeBackend(initial: Booking[] = []) {
  let bookings = [...initial];
  const api = {
    list: vi.fn(async (date: string) => bookings.filter((item) => item.date === date)),
    create: vi.fn(async (input: BookingInput) => {
      const created: Booking = { id: `new-${bookings.length + 1}`, ...input };
      bookings = [...bookings, created];
      return created;
    }),
    update: vi.fn(async (id: string, changes: Partial<BookingInput>) => {
      const current = bookings.find((item) => item.id === id);
      if (!current) throw new ApiError({ kind: 'not-found' });
      const updated = { ...current, ...changes };
      bookings = bookings.map((item) => (item.id === id ? updated : item));
      return updated;
    }),
    remove: vi.fn(async (id: string) => {
      bookings = bookings.filter((item) => item.id !== id);
    }),
  } satisfies BookingsApi;

  return {
    api,
    setBookings(next: Booking[]) {
      bookings = [...next];
    },
  };
}

const dialog = () => within(screen.getByRole('dialog'));

beforeAll(() => {
  // jsdom may lack the modal methods; opening and closing is all the tests need.
  const proto = HTMLDialogElement.prototype;
  proto.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

beforeEach(() => {
  window.history.replaceState(null, '', `/?date=${TOMORROW}`);
});

afterEach(cleanup);

describe('loading the day', () => {
  it('announces loading, then shows the schedule', async () => {
    const { api } = createFakeBackend([booking('a', '10:00', '11:00', 'Планёрка')]);
    render(<App api={api} />);

    expect(screen.getByText('Загружаем расписание…')).toBeInTheDocument();
    expect(await screen.findByText('Планёрка')).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledWith(TOMORROW, expect.anything());
  });

  it('invites to book when the day is empty', async () => {
    const { api } = createFakeBackend();
    render(<App api={api} />);

    expect(await screen.findByText(/На этот день броней нет/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Свободно с/ })).toHaveLength(18);
  });

  it('shows an error with a retry that recovers', async () => {
    const user = userEvent.setup();
    const { api } = createFakeBackend();
    api.list.mockRejectedValueOnce(new ApiError({ kind: 'unknown', status: 500 }));
    render(<App api={api} />);

    expect(await screen.findByText('Расписание не загрузилось')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Повторить' }));

    expect(await screen.findByText(/На этот день броней нет/)).toBeInTheDocument();
  });
});

describe('creating a booking', () => {
  it('sends the chosen slot and confirms', async () => {
    const user = userEvent.setup();
    const { api } = createFakeBackend();
    render(<App api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Свободно с 10:00. Забронировать' }));
    await user.type(dialog().getByLabelText(/Название/), 'Синк');
    await user.click(dialog().getByRole('button', { name: 'Забронировать' }));

    expect(await screen.findByText('Забронировано: 10:00–11:00')).toBeInTheDocument();
    expect(api.create).toHaveBeenCalledWith({
      date: TOMORROW,
      start: '10:00',
      end: '11:00',
      title: 'Синк',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Синк')).toBeInTheDocument();
  });

  it('on a 409 explains, refreshes the list and keeps what the user typed', async () => {
    const user = userEvent.setup();
    const backend = createFakeBackend();
    render(<App api={backend.api} />);

    // The UI believes 10:00 is free...
    await user.click(await screen.findByRole('button', { name: 'Свободно с 10:00. Забронировать' }));
    await user.type(dialog().getByLabelText(/Название/), 'Синк');

    // ...but somebody else has just taken it.
    const taken = booking('theirs', '10:00', '11:00', 'Чужая встреча');
    backend.setBookings([taken]);
    backend.api.create.mockRejectedValueOnce(
      new ApiError({ kind: 'conflict', conflictsWith: taken }),
    );
    await user.click(dialog().getByRole('button', { name: 'Забронировать' }));

    // A clear message...
    const alert = await dialog().findByRole('alert');
    expect(alert).toHaveTextContent('Это время только что заняли: 10:00–11:00 «Чужая встреча»');
    // ...the list behind the form is fresh...
    expect(screen.getByText('Чужая встреча')).toBeInTheDocument();
    // ...and nothing the user entered is lost.
    expect(dialog().getByLabelText(/Название/)).toHaveValue('Синк');
    expect(dialog().getByLabelText('Начало')).toHaveValue('10:00');
    expect(dialog().getByLabelText('Окончание')).toHaveValue('11:00');
    expect(dialog().getByLabelText('Начало')).toBeInvalid();

    // Picking another time clears the message and the retry goes through.
    await user.selectOptions(dialog().getByLabelText('Начало'), '11:00');
    expect(dialog().getByRole('alert')).toBeEmptyDOMElement();
    await user.click(dialog().getByRole('button', { name: 'Забронировать' }));

    expect(await screen.findByText('Забронировано: 11:00–12:00')).toBeInTheDocument();
    expect(backend.api.create).toHaveBeenLastCalledWith({
      date: TOMORROW,
      start: '11:00',
      end: '12:00',
      title: 'Синк',
    });
  });

  it('keeps the form open and the data intact when the network fails', async () => {
    const user = userEvent.setup();
    const { api } = createFakeBackend();
    render(<App api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Свободно с 14:00. Забронировать' }));
    await user.type(dialog().getByLabelText(/Название/), 'Ретро');
    api.create.mockRejectedValueOnce(new ApiError({ kind: 'network' }));
    await user.click(dialog().getByRole('button', { name: 'Забронировать' }));

    expect(await dialog().findByRole('alert')).toHaveTextContent('Нет связи с сервером');
    expect(dialog().getByLabelText(/Название/)).toHaveValue('Ретро');
  });

  it('does not offer times taken by other bookings', async () => {
    const user = userEvent.setup();
    const { api } = createFakeBackend([booking('a', '10:00', '11:00')]);
    render(<App api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Свободно с 09:00. Забронировать' }));

    const starts = within(dialog().getByLabelText('Начало'));
    expect(starts.getByRole('option', { name: '10:00 (занято)' })).toBeDisabled();
    expect(starts.getByRole('option', { name: '11:00' })).toBeEnabled();

    // 09:00 to 10:00 touches the next booking, which is allowed; 10:30 would overlap.
    const ends = within(dialog().getByLabelText('Окончание'));
    expect(dialog().getByLabelText('Окончание')).toHaveValue('10:00');
    expect(ends.getByRole('option', { name: '10:00' })).toBeEnabled();
    expect(ends.getByRole('option', { name: '10:30 (занято)' })).toBeDisabled();
  });
});

describe('changing and removing a booking', () => {
  it('edits without conflicting with itself', async () => {
    const user = userEvent.setup();
    const { api } = createFakeBackend([booking('a', '10:00', '11:00', 'Планёрка')]);
    render(<App api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Изменить бронь 10:00–11:00' }));
    expect(dialog().getByLabelText('Начало')).toHaveValue('10:00');
    expect(dialog().getByLabelText('Начало')).toBeValid();

    await user.selectOptions(dialog().getByLabelText('Окончание'), '11:30');
    await user.click(dialog().getByRole('button', { name: 'Сохранить изменения' }));

    expect(await screen.findByText('Изменения сохранены: 10:00–11:30')).toBeInTheDocument();
    expect(api.update).toHaveBeenCalledWith('a', {
      date: TOMORROW,
      start: '10:00',
      end: '11:30',
      title: 'Планёрка',
    });
  });

  it('deletes only after confirmation', async () => {
    const user = userEvent.setup();
    const { api } = createFakeBackend([booking('a', '10:00', '11:00', 'Планёрка')]);
    render(<App api={api} />);

    await user.click(await screen.findByRole('button', { name: 'Удалить бронь 10:00–11:00' }));
    expect(api.remove).not.toHaveBeenCalled();
    await user.click(dialog().getByRole('button', { name: 'Удалить бронь' }));

    expect(await screen.findByText('Бронь удалена: 10:00–11:00')).toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledWith('a');
    expect(screen.queryByText('Планёрка')).not.toBeInTheDocument();
  });
});
