export const ROUTES = {
  login: '/login',
  signup: '/signup',
  book: '/book',
  booking: (id: string) => `/bookings/${id}`,
  bookingPattern: '/bookings/:id',
  myBookings: '/my-bookings',
  admin: '/admin',
  adminHistory: '/admin/history',
} as const;

/** Where each role lands after signing in. */
export const HOME_BY_ROLE = { user: ROUTES.book, admin: ROUTES.admin } as const;
