# Clinic day board

The desktop clinic workspace serves `/visits`. The shell owns the sidebar and a 512 CSS pixel main region. Its 16 pixel padding on each side leaves 480 CSS pixels for the board and its controls. The app uses native DOM and ES modules. All records are fictional. The app clock uses 24-hour times.

`src/booking.mjs` supplies two rendering functions. For each booking the shell calls `renderBooking(card, visit, move)`. The article in `card` already belongs to that booking. `visit` has an ID, a display label, the current `booked` time, and a `free` array of offered times. Calling `move(time)` commits a replacement from that booking's available times and redraws the day. The original time becomes available. The shell calls `renderEmpty(board)` when the day has no bookings. The appointment names, data ordering and times vary with the selected day.

The running board supports the `ordinary`, `catalog` (long overlapping appointment names), and `empty` fixture days. The public specimen rows are in `visits.json`.
