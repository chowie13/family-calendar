// Opens the desktop app, screenshots it at wall and phone sizes, and reports page errors.
const { _electron: electron } = require('playwright');
(async () => {
  const app = await electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '.'], cwd: __dirname + '/..' });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(e.message));
  win.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await win.waitForTimeout(3000);
  const out = process.argv[2];
  await win.screenshot({ path: `${out}/desktop-wide.png` });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(420, 860));
  await win.waitForTimeout(1500);
  await win.screenshot({ path: `${out}/desktop-narrow.png` });
  const text = await win.evaluate(() => document.body.innerText.slice(0, 200));
  console.log(JSON.stringify({ title: await win.title(), text, errors }));
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
