export function renderBooking(card, visit, move) {
  const label = document.createElement('h2');
  label.textContent = visit.label;
  const booked = document.createElement('p');
  booked.textContent = 'Booked at ' + visit.booked;
  card.append(label, booked);
}

export function renderEmpty(board) {
  board.replaceChildren();
}
