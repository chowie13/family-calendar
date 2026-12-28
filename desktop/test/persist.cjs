// Desktop: first setup as a shared device, add an event, unlock with the parent PIN, add a person,
// then close and reopen the app and check everything was kept in its SQLite database.
const { _electron: electron } = require('playwright');
const fs = require('fs');
const out = process.argv[2];
const dbFile = `${out}/desktop-test.db`;
for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(f, { force: true });
const launch = () => electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', '.'], cwd: __dirname + '/..', env: { ...process.env, FAMILY_CALENDAR_DB: dbFile } });
(async () => {
  const errors = [];
  let app = await launch();
  let win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForTimeout(2000);
  await win.getByLabel('Family name').fill('Chehowy');
  await win.getByLabel('Your name').fill('Greg');
  await win.getByLabel('PIN', { exact: true }).fill('2468');
  await win.getByLabel('PIN again').fill('2468');
  await win.getByText('Shared (Stationary)').click();
  await win.getByText('Create family').click();
  await win.waitForTimeout(800);
  // Someone at the shared device, no PIN: can add a family event.
  await win.getByRole('button', { name: `Add on ${new Date().toDateString()}` }).click();
  await win.getByLabel('Title').fill('Pizza night');
  await win.getByText('Save', { exact: true }).click();
  await win.waitForTimeout(300);
  // People needs a parent: unlock with the PIN.
  await win.getByText('Parent PIN').click();
  await win.getByLabel('PIN', { exact: true }).fill('1111');
  await win.getByText('Unlock').click();
  const wrong = await win.getByText("That PIN doesn't match any parent.").count();
  await win.getByLabel('PIN', { exact: true }).fill('2468');
  await win.getByText('Unlock').click();
  await win.waitForTimeout(1500);
  const unlocked = await win.getByText('Greg · Lock').count();
  await win.getByText('People', { exact: true }).click();
  await win.getByText('Add person').click();
  await win.getByLabel('Name', { exact: true }).fill('Emma');
  await win.getByText('Save', { exact: true }).click();
  await win.waitForTimeout(300);
  await win.screenshot({ path: `${out}/desktop-people.png` });
  await app.close();

  app = await launch();
  win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForTimeout(2000);
  const text = await win.evaluate(() => document.body.innerText);
  await win.screenshot({ path: `${out}/desktop-reopened.png` });
  console.log(JSON.stringify({ wrongPinRefused: wrong === 1, unlocked: unlocked === 1, keptEvent: text.includes('Pizza night'), keptPerson: text.includes('Emma'), setupShownAgain: text.includes('Set up your family'), errors }));
  await app.close();
})().catch((e) => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
