// How long what nobody uses any more stays. The privacy page (apps/web, i18n/legal-pages.ts) says
// these numbers: change both together.

// A guest has no password: once its session is over (30 days after the last visit) nobody can open
// the account again, and it goes with everything it studied.
export const GUEST_IDLE_DAYS = 30
// A password link works for one hour; the rows only serve the limit of links an hour.
export const PASSWORD_LINK_KEPT_DAYS = 7
// Which evenings a reminder went out, to never send two on the same day.
export const REMINDER_RECORD_KEPT_DAYS = 90
// What students asked the course's assistant (without who asked), and how many questions each made a day.
export const ASSISTANT_QUESTION_KEPT_DAYS = 90
// The buyer's e-mail of a product nobody linked to a course: it waits for the link to deliver the code.
export const SALE_EMAIL_WAIT_DAYS = 7
// What broke on the site, counted from the last time it did.
export const APP_ERROR_KEPT_DAYS = 90
