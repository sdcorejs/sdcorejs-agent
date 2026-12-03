export function mount(host, records) {
  host.innerHTML = `<h1>Inventory</h1>
    <div class="toolbar"><button class="toolbar-action" type="button">Sort A–Z</button></div>
    <ul aria-label="Inventory items"></ul>`;
  const list = host.querySelector('ul');
  const sort = host.querySelector('.toolbar-action');
  let sorted = false;

  function render() {
    const items = [...records];
    if (sorted) items.sort((a, b) => a.name.localeCompare(b.name));
    list.replaceChildren(...items.map(record => {
      const row = document.createElement('li');
      row.textContent = record.name;
      return row;
    }));
  }

  sort.addEventListener('click', () => {
    sorted = !sorted;
    render();
  });
  render();
}
