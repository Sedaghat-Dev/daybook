// What a right click on the title bar offers, drawn like the rest of the app.
import { t } from './i18n.js';
import { h } from './ui.js';

export function titleMenu() {
  let menu = null;
  const close = () => { menu?.remove(); menu = null; };

  addEventListener('contextmenu', (e) => {
    close();
    if (!e.target.closest?.('#top, .brand, #dragedge')) return;
    e.preventDefault();
    const full = innerWidth >= screen.availWidth - 4;
    // each item borrows the drawing from the window button that does the same
    const item = (action, name, more = '') => h('button', {
      type: 'button', role: 'menuitem', className: more,
      onclick: () => { close(); window.shell.window(action); },
    }, document.querySelector(`#controls [data-do="${action}"] svg`).cloneNode(true), t(name));
    menu = h('div', { className: 'winmenu', role: 'menu' },
      item('minimize', 'minimize'), item('maximize', full ? 'restore' : 'maximize'), item('close', 'close', 'last'));
    document.body.append(menu);
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(e.clientX, innerWidth - box.width - 8)}px`;
    menu.style.top = `${Math.min(e.clientY, innerHeight - box.height - 8)}px`;
  });
  addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) close(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('blur', close);
  addEventListener('resize', close);
}
