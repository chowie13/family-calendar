// The only thing the app's page gets from the computer: its own SQLite database, through
// synchronous messages to the main process. No other access to Node.js or files.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('familyCalendarDesktop', {
  sql(op, sql, params) {
    const res = ipcRenderer.sendSync('fc-sql', op, sql, params ?? []);
    if (res && res.error) throw new Error(res.error);
    return res.value;
  },
});
