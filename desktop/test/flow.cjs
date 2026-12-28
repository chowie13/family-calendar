// Desktop, on its real SQLite database: a shared device with a child's task and a repeating
// appointment. Checks ticking without a PIN, moving one repeat to next week, and deleting.
// Set FAMILY_CALENDAR_APP to test a packaged build instead of the source.
const { _electron: electron } = require('playwright');
const fs = require('fs');
const out = process.argv[2];
const dbFile = `${out}/desktop-flow.db`;
for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(f, { force: true });
const packaged = process.env.FAMILY_CALENDAR_APP;
const launch = () => electron.launch({ executablePath: packaged || require('electron'), args: packaged ? ['--no-sandbox'] : ['--no-sandbox', '.'], cwd: __dirname + '/..', env: { ...process.env, FAMILY_CALENDAR_DB: dbFile } });
const checks = {};
(async () => {
  const errors = [];
  const app = await launch();
  const win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  win.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const click = (t) => win.getByText(t, { exact: true }).last().click();
  const settle = () => win.waitForTimeout(400);
  const addToday = () => win.getByRole('button', { name: `Add on ${new Date().toDateString()}` }).click();
  const open = (name) => win.getByRole('button', { name, exact: true }).first().click();
  const close = () => win.getByLabel('Close', { exact: true }).click();
  // The place, as the details screen shows it.
  const placeOf = async (name) => {
    await open(name);
    const n = await win.getByText('Hall', { exact: true }).count();
    await close();
    await settle();
    return n;
  };
  const cards = (name) => win.getByRole('button', { name, exact: true }).count();
  const setup = async (mode) => {
    await win.getByLabel('Family name').fill('Test');
    await win.getByLabel('Your name').fill('Greg');
    await win.getByLabel('PIN', { exact: true }).fill('2468');
    await win.getByLabel('PIN again').fill('2468');
    await click(mode);
    await click('Create family');
    await win.waitForTimeout(1500);
  };
  const unlock = async () => {
    await click('Parent PIN');
    await win.getByLabel('PIN', { exact: true }).fill('2468');
    await click('Unlock');
    await win.waitForTimeout(1500);
  };
  await win.waitForTimeout(2000);
  await setup('Shared (Stationary)');
  await unlock();

  // A second parent can't take the same PIN; a child is added.
  await click('People');
  await click('Add person');
  await win.getByLabel('Name', { exact: true }).fill('Sam');
  await click('Parent');
  await win.getByLabel('PIN', { exact: true }).fill('2468');
  await click('Save');
  await win.waitForTimeout(1200);
  checks.samePinRefused = (await win.getByText('Pick a different PIN.').count()) === 1;
  await click('Child');
  await win.getByLabel('Name', { exact: true }).fill('Emma');
  await click('Save');
  await settle();
  await click('Close');

  // A parent gives Emma a task, then locks.
  await addToday();
  await click('Task (to-do)');
  await win.getByLabel('Title').fill('Feed the cat');
  await click('Emma');
  await click('Save');
  await settle();

  // A weekly appointment; one of them moves to the next day, the next week keeps its day.
  await addToday();
  await win.getByLabel('Title').fill('Piano');
  await click('Weekly');
  await click('Save');
  await settle();
  await win.getByLabel('Next', { exact: true }).click();
  await settle();
  checks.repeatsNextWeek = (await cards('Piano')) === 1;
  await win.getByRole('button', { name: 'Piano', exact: true }).click();
  checks.detailsFirst = (await win.getByLabel('Title').count()) === 0 && (await win.getByText('The whole family').count()) === 1;
  await click('Edit');
  await win.getByLabel('Place').fill('Hall');
  await click('Save');
  await click('This one only');
  await settle();
  checks.oneChanged = (await placeOf('Piano')) === 1;
  await win.getByLabel('Next', { exact: true }).click();
  await settle();
  checks.othersUnchanged = (await cards('Piano')) === 1 && (await placeOf('Piano')) === 0;
  await win.getByRole('button', { name: 'Piano', exact: true }).click();
  await click('Delete');
  await click('This and the following ones');
  await settle();
  checks.followingDeleted = (await cards('Piano')) === 0;
  await click('Today');
  await settle();
  checks.earlierKept = (await cards('Piano')) === 1;

  // Locked again: the child ticks their task without a PIN, but can't change it.
  await click('Greg · Lock');
  await click('All');
  await settle();
  const box = win.getByRole('checkbox', { name: /Feed the cat/ });
  await box.click();
  await settle();
  checks.childTicked = (await win.getByRole('checkbox', { name: 'Feed the cat: done' }).count()) === 1;
  await win.getByRole('button', { name: 'Feed the cat', exact: true }).click();
  checks.childCantEdit = (await win.getByText('Edit', { exact: true }).count()) === 0;
  await win.screenshot({ path: `${out}/flow-child.png` });
  await click('Mark not done');
  await settle();
  await win.getByLabel('Close', { exact: true }).click();
  await settle();
  checks.childUnticked = (await win.getByRole('checkbox', { name: 'Feed the cat: not done' }).count()) === 1;
  await win.screenshot({ path: `${out}/flow-end.png` });
  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  console.log(JSON.stringify({ checks, errors }));
  await app.close();
  process.exit(failed.length || errors.length ? 1 : 0);
})().catch((e) => { console.error('FAILED', JSON.stringify(checks), e.message.split('\n').slice(0, 3).join(' | ')); process.exit(1); });
