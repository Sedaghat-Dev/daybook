(saved) => {
  const invoke = (command, args) => window.__TAURI_INTERNALS__.invoke(command, args);

  window.disk = {
    // the copy in sessionStorage is the newer one if this window is ever reloaded
    load: () => JSON.parse(sessionStorage.getItem('journal') ?? JSON.stringify(saved)),
    save: (data) => {
      const json = JSON.stringify(data);
      sessionStorage.setItem('journal', json);
      invoke('save', { json });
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

  // the top row and the app's name drag the window, as its title bar would
  addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !e.target.closest?.('#top, .brand, #dragedge') || e.target.closest('button, input, textarea')) return;
    e.preventDefault();
    invoke('window_action', { action: e.detail === 2 ? 'maximize' : 'drag' });
  });
  // no browser menu or browser shortcuts: this is an app
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'F5' || e.key === 'F7' || (e.ctrlKey && /^[rpfgj]$/i.test(e.key))) e.preventDefault();
  }, true);
}
