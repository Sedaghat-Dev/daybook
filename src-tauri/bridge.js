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
    syncEnabled: (on) => invoke('sync_enabled', { on }),
    syncInfo: () => invoke('sync_info'),
    syncRequest: () => invoke('sync_request'),
    syncBackground: (on) => invoke('sync_background', { on }),
    onSynced: (callback) => window.__TAURI__.event.listen('synced', (e) => callback(e.payload)),
  };

  // no browser menu or browser shortcuts: this is an app
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (['F3', 'F5', 'F7', 'F12'].includes(e.key) || (e.ctrlKey && !e.altKey && /^[fghjoprsu]$/i.test(e.key))) e.preventDefault();
  }, true);
}
