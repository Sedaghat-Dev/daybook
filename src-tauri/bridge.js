() => {
  const invoke = (command, args) => window.__TAURI_INTERNALS__.invoke(command, args);

  let seq = 0;
  window.disk = {
    // read straight from the file, and waited for, before the page goes on
    load: () => {
      const request = new XMLHttpRequest();
      request.open('GET', 'http://daybook.localhost/journal', false);
      request.send();
      return JSON.parse(request.responseText);
    },
    save: (data) => {
      seq = Math.max(seq + 1, Date.now());
      invoke('save', { json: JSON.stringify(data), seq });
    },
  };

  window.shell = {
    theme: (name) => invoke('theme', { name }),
    window: (action) => invoke('window_action', { action }),
    ready: () => invoke('ready'),
    reminder: (reminder) => invoke('reminder', { reminder }),
    reminderAllowed: () => invoke('reminder_allowed'),
    lockAvailable: () => invoke('lock_available'),
    unlock: (why) => invoke('unlock', { why }),
    syncEnabled: (on) => invoke('sync_enabled', { on }),
    syncInfo: () => invoke('sync_info'),
    syncRequest: () => invoke('sync_request'),
    onSynced: (callback) => window.__TAURI__.event.listen('synced', (e) => callback(e.payload)),
  };

  // no browser menu or browser shortcuts: this is an app
  // the top row and the app's name drag the window, as its title bar would
  addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !e.target.closest?.('#top, .brand, #dragedge') || e.target.closest('button, input, textarea, .winmenu, #progress')) return;
    e.preventDefault();
    invoke('window_action', { action: e.detail === 2 ? 'maximize' : 'drag' });
  });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (['F3', 'F5', 'F7', 'F12'].includes(e.key) || (e.ctrlKey && !e.altKey && /^[fghjoprsu]$/i.test(e.key))) e.preventDefault();
  }, true);
}
