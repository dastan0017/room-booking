import { isApiError } from '../../api';
import type { Booking } from '../../domain';
import { Dialog } from '../../ui/Dialog';
import { describeBooking, formatDay } from './format';
import { describeSaveFailure } from './messages';
import { useDeleteBooking } from './queries';

type DeleteBookingDialogProps = {
  booking: Booking;
  onClose: () => void;
  onDeleted: (booking: Booking) => void;
};

export function DeleteBookingDialog({ booking, onClose, onDeleted }: DeleteBookingDialogProps) {
  const remove = useDeleteBooking(booking.date);
  const failure = isApiError(remove.error) ? remove.error.failure : null;

  const handleDelete = () => {
    remove.mutate(booking.id, {
      onSuccess: () => onDeleted(booking),
      onError: (error) => {
        // Somebody already removed it: the user's goal is reached either way.
        if (isApiError(error) && error.failure.kind === 'not-found') onDeleted(booking);
      },
    });
  };

  return (
    <Dialog title="Удалить бронь?" onClose={onClose} busy={remove.isPending}>
      <div className="form">
        <p>
          {describeBooking(booking)}, {formatDay(booking.date)}. Время снова станет свободным.
        </p>

        <div role="alert" className="form__alert-slot">
          {remove.isError && (
            <p className="banner banner--danger">
              {failure
                ? describeSaveFailure(failure)
                : 'Не удалось удалить бронь. Попробуйте ещё раз.'}
            </p>
          )}
        </div>

        <div className="form__actions">
          <button
            type="button"
            className="button"
            onClick={onClose}
            disabled={remove.isPending}
            data-autofocus
          >
            Отмена
          </button>
          <button
            type="button"
            className="button button--danger"
            onClick={handleDelete}
            disabled={remove.isPending}
            aria-busy={remove.isPending}
          >
            {remove.isPending ? 'Удаляем…' : 'Удалить бронь'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
