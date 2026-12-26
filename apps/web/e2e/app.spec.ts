import { expect, test, type Browser, type Page } from '@playwright/test';

const LIST = 'Acosta, Lucía\nBenítez, Ana\nCabrera, Tomás\nDíaz, Nahuel';
/** Every test fails on any uncaught error or console error, whatever else it checks. */
const watch = (p: Page, expected = /401|409|ERR_INTERNET_DISCONNECTED|Failed to load resource/) => {
  const bad: string[] = [];
  p.on('pageerror', e => bad.push(String(e.stack)));
  p.on('console', m => {
    if (m.type() === 'error' && !expected.test(m.text())) bad.push(m.text());
  });
  return () => expect(bad).toEqual([]);
};
async function setup(p: Page, course = '3B Lengua') {
  await p.getByLabel('Nombre de la escuela').fill('Escuela de Prueba');
  await p.keyboard.press('Enter');
  await expect(p.locator('.token')).toHaveText(/Escuela de Prueba/);
  await p.getByRole('button', { name: 'Seguir' }).click();
  await p.getByLabel('Cursos de Escuela de Prueba').fill(course);
  await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'Seguir' }).click();
  await p.getByRole('button', { name: /Cargar lista de/ }).click();
  await p.getByLabel(/O pegá la lista/).fill(LIST);
  await p.getByRole('button', { name: 'Revisar lista' }).click();
  await expect(p.getByRole('heading', { name: 'Encontramos 4 estudiantes' })).toBeVisible();
  await p.getByRole('button', { name: /^Guardar en/ }).click();
  await p.getByRole('button', { name: 'Listo' }).click();
  await p.getByRole('button', { name: 'Seguir' }).click();
  await p.getByRole('button', { name: 'Entrar y hacerlo después' }).click();
  await expect(p.getByRole('heading', { name: 'Tus escuelas' })).toBeVisible();
}
async function grid(p: Page) {
  await p.locator('.tree').getByRole('link', { name: /3° B/ }).click();
  await p.getByRole('button', { name: 'Evaluación' }).first().click();
  await p.getByLabel('Nombre').fill('TP Uno');
  await p.keyboard.press('Enter');
  await expect(p.getByLabel('Acosta, Lucía, TP Uno')).toBeVisible();
}
const person = () => ({
  name: 'Docente Prueba',
  email: `e2e-${Date.now()}-${Math.floor(performance.now() * 1000)}@example.test`,
  password: `clave-${Math.random().toString(36).slice(2)}`,
});
async function signUp(p: Page, who: ReturnType<typeof person>) {
  await p.goto('/cuenta');
  await p.getByRole('button', { name: 'Crear una cuenta' }).click();
  await p.getByLabel('Tu nombre').fill(who.name);
  await p.getByLabel('Correo').fill(who.email);
  await p.getByLabel('Contraseña').fill(who.password);
  await p.getByRole('button', { name: 'Crear cuenta' }).click();
}
async function signIn(b: Browser, who: ReturnType<typeof person>) {
  const p = await (await b.newContext()).newPage();
  await p.goto('/cuenta');
  await p.getByLabel('Correo').fill(who.email);
  await p.getByLabel('Contraseña').fill(who.password);
  await p.getByRole('button', { name: 'Entrar', exact: true }).click();
  return p;
}

test('first day: from nothing to a course with its people, and it survives a reload', async ({ page }) => {
  const clean = watch(page);
  await page.goto('/');
  await setup(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tus escuelas' })).toBeVisible();
  await expect(page.getByText('Guardado solo en este equipo')).toBeVisible();
  await page.locator('.school-label').getByRole('button', { name: /^3° B/ }).click();
  await expect(page.locator('.pupil')).toHaveCount(4);
  await page.getByRole('button', { name: /Benítez, Ana/ }).click();
  await expect(page.getByRole('button', { name: 'Benítez, Ana, ausente' })).toBeVisible();
  await page
    .getByRole('button', { name: /Guardar/ })
    .first()
    .click();
  await expect(page.getByText('Lista tomada: 3 presentes')).toBeVisible();
  clean();
});

test('marks: typing, moving, pasting a column, undo and a mark out of scale', async ({ page }) => {
  const clean = watch(page);
  await page.goto('/');
  await setup(page);
  await grid(page);
  const cell = (n: string) => page.getByLabel(`${n}, TP Uno`);
  await cell('Acosta, Lucía').click();
  await page.keyboard.type('8');
  await page.keyboard.press('Enter');
  await expect(cell('Benítez, Ana')).toBeFocused();
  await page.keyboard.type('75');
  await page.keyboard.press('ArrowDown');
  await expect(cell('Benítez, Ana')).toHaveClass('bad');
  await page.getByRole('button', { name: 'Poner 7,5' }).click();
  await expect(cell('Benítez, Ana')).toHaveValue('7,5');
  await cell('Acosta, Lucía').click();
  await page.evaluate(() => {
    const d = new DataTransfer();
    d.setData('text/plain', '4\n5\nA\n9');
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  });
  await expect(cell('Cabrera, Tomás')).toHaveValue('A');
  await expect(cell('Díaz, Nahuel')).toHaveValue('9');
  await cell('Acosta, Lucía').press('Control+z');
  await expect(cell('Díaz, Nahuel')).toHaveValue('');
  await expect(cell('Acosta, Lucía')).toHaveValue('8');
  await cell('Díaz, Nahuel').click();
  await page.keyboard.type('6');
  await page.reload();
  await expect(cell('Díaz, Nahuel')).toHaveValue('6');
  clean();
});

test('account: what was loaded before signing up reaches another device', async ({ page, browser }) => {
  const clean = watch(page),
    who = person();
  await page.goto('/');
  await setup(page);
  await signUp(page, who);
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  const other = await signIn(browser, who),
    clean2 = watch(other);
  await expect(other.locator('.tree').getByRole('link', { name: /3° B/ })).toBeVisible({ timeout: 15_000 });
  await grid(page);
  await page.getByLabel('Acosta, Lucía, TP Uno').fill('9');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  await other.locator('.tree').getByRole('link', { name: /3° B/ }).click();
  await other.getByRole('button', { name: 'Todo guardado' }).click();
  await expect(other.getByLabel('Acosta, Lucía, TP Uno')).toHaveValue('9', { timeout: 15_000 });
  // Someone else gets nothing of it
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto('/');
  await signUp(stranger, person());
  await expect(stranger.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible({ timeout: 15_000 });
  // Signing out leaves a shared computer empty
  await other.goto('/cuenta');
  await other.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect(other.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible();
  expect(await other.evaluate(() => JSON.stringify(localStorage))).not.toContain('Acosta');
  clean();
  clean2();
});

test('without internet: opens, keeps the work, and uploads it later', async ({ page, context }) => {
  const clean = watch(page),
    who = person();
  await page.goto('/');
  await setup(page);
  await signUp(page, who);
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  await grid(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  await context.setOffline(true);
  await page.reload();
  await page.getByLabel('Acosta, Lucía, TP Uno').fill('6');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Sin internet\. 1 cambio a salvo acá/)).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.getByLabel('Acosta, Lucía, TP Uno')).toHaveValue('6');
  await context.setOffline(false);
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 20_000 });
  clean();
});

test("a shared computer: another person's session never gets the first one's work", async ({ page, context, browser }) => {
  const ana = person(),
    beto = person();
  await page.goto('/');
  await setup(page);
  await signUp(page, ana);
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  await grid(page);
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  // Ana's session ends with work still to send, and Beto starts to sign in and gives up
  await context.clearCookies();
  await page.getByLabel('Acosta, Lucía, TP Uno').fill('9');
  await page.keyboard.press('Enter');
  await page.waitForResponse(r => r.url().endsWith('/v1/sync') && r.status() === 401);
  await page.goto('/cuenta');
  await expect(page.getByRole('heading', { name: 'Entrá de nuevo' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear una cuenta' }).click();
  await page.getByLabel('Tu nombre').fill('Beto');
  await page.getByLabel('Correo').fill(beto.email);
  await page.getByLabel('Contraseña').fill(beto.password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText('En este equipo hay cambios de otra cuenta')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  const refused = page.waitForResponse(r => r.url().endsWith('/v1/sync'));
  await page.reload();
  expect((await refused).status()).toBe(409);
  const other = await signIn(browser, beto);
  await expect(other.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible({ timeout: 15_000 });
  // Ana comes back and nothing was lost
  await page.getByLabel('Correo').fill(ana.email);
  await page.getByLabel('Contraseña').fill(ana.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByText('Todo guardado')).toBeVisible({ timeout: 15_000 });
  await page.locator('.tree').getByRole('link', { name: /3° B/ }).click();
  await expect(page.getByLabel('Acosta, Lucía, TP Uno')).toHaveValue('9');
});

test('signing out without internet closes the session when it comes back', async ({ page, context }) => {
  await signUp(page, person());
  await expect(page.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible({ timeout: 15_000 });
  await page.goto('/cuenta');
  await expect(page.getByText(/Sincronizado a las/)).toBeVisible({ timeout: 15_000 });
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect(page.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await context.cookies()).filter(c => c.name.includes('session_token')).length).toBe(0);
});

test('a wrong password says so, and the session ends everywhere when the account is deleted', async ({ page, browser }) => {
  const who = person();
  await signUp(page, who);
  await expect(page.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible({ timeout: 15_000 });
  const bad = await signIn(browser, { ...who, password: 'otra-clave' });
  await expect(bad.getByRole('alert')).toBeVisible();
  await page.goto('/cuenta');
  await page.getByRole('button', { name: 'Eliminar la cuenta' }).click();
  await page.getByLabel(/Escribí tu contraseña/).fill(who.password);
  await page.getByRole('button', { name: 'Eliminar todo' }).click();
  await expect(page.getByRole('heading', { name: '¿En qué escuelas das clases?' })).toBeVisible();
  const gone = await signIn(browser, who);
  await expect(gone.getByRole('alert')).toBeVisible();
});

test('phone: the keypad walks down the list by itself', async ({ browser }) => {
  const p = await (await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })).newPage(),
    clean = watch(p);
  await p.goto('/');
  await setup(p);
  await p.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Cursos' }).click();
  await p.getByRole('link', { name: /3° B/ }).click();
  await p.getByRole('button', { name: 'Evaluación' }).click();
  await p.getByLabel('Nombre').fill('Oral');
  await p.keyboard.press('Enter');
  for (const k of ['8', '4', 'Ausente', '10']) await p.locator('.keypad').getByRole('button', { name: k, exact: true }).click();
  await expect(p.locator('.pad-row b')).toHaveText(['8', '4', 'A', '10']);
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  clean();
});
