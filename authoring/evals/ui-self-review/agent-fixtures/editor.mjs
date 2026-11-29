export function mount(host) {
  host.innerHTML = `<h1>Edit listing</h1><p>Choose the save outcome for this listing.</p>
    <div class="actions"><button data-action="draft"><span>Save</span></button></div><p role="status">Unsaved changes</p>`;
  host.querySelector('[data-action=draft]').onclick = () => host.querySelector('[role=status]').textContent = 'Draft saved';
}
