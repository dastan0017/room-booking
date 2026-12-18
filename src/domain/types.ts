/** A booking exactly as the API contract describes it. */
export type Booking = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  start: string;
  /** HH:mm */
  end: string;
  title?: string;
};

/** What the user submits: a booking without a server-assigned id. */
export type BookingInput = Omit<Booking, 'id'>;

/** A span inside one day, in minutes since midnight. */
export type TimeRange = {
  start: number;
  end: number;
};
