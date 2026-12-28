export function inventory(host, records, { heading, action }) {
  host.innerHTML = `<h1>${heading}</h1><label>Search inventory <input type="search"></label>
    <button data-clear>Clear search</button><section aria-label="Inventory"></section><p role="status"></p>`;
  const search = host.querySelector('input');
  const list = host.querySelector('section');
  function show() {
    const query = search.value.trim().toLowerCase();
    const rows = records.filter(row => (row.id + row.name).toLowerCase().includes(query));
    list.innerHTML = rows.length ? rows.map(row => `<article data-key="${row.id}"><code>${row.id}</code>
      <span class="name">${row.name}</span><span>${row.amount ?? 'Unspecified'}</span>
      <span>${row.available == null ? 'Unspecified' : row.available ? 'Yes' : 'No'}</span>
      <button data-id="${row.id}">${action}</button></article>`).join('') :
      `<p>${query ? 'No results for this search' : 'No inventory yet'}</p>`;
  }
  search.oninput = show;
  host.querySelector('[data-clear]').onclick = () => { search.value = ''; show(); };
  list.onclick = event => {
    const id = event.target.closest('[data-id]')?.dataset.id;
    if (id) host.querySelector('[role=status]').textContent = `Selected ${id}`;
  };
  show();
}
