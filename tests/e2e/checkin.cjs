// Check-in diário em viewport de iPhone (modo local): responde o formulário e confere que alimenta Hoje, Dashboard e Diário.
const { chromium, devices } = require('playwright');
const out = process.argv[2] || '.';
const base = 'http://localhost:4173';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 14'], colorScheme: 'light', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(base + '/');
  await p.getByText('Seu ponto de partida').waitFor();
  for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByRole('button', { name: /Começar/ }).click();
  await p.getByRole('heading', { name: 'Check-in do dia' }).waitFor({ timeout: 10000 });
  await p.screenshot({ path: `${out}/c1-checkin-topo.png` });
  const groups = (name) => p.getByRole('group', { name });
  // Como foi o dia
  await p.getByRole('group').filter({ hasText: 'Energia' }).first().getByRole('button', { name: '4', exact: true }).click();
  await p.getByRole('group').filter({ hasText: 'Humor' }).first().getByRole('button', { name: '5', exact: true }).click();
  await p.getByPlaceholder('ex.: 7,5').fill('7,5');
  // Rotina
  await groups('Acordar, beber água e meditar').getByRole('button', { name: 'Fiz', exact: true }).click();
  await groups('Musculação e cardio ou recuperação programada').getByRole('button', { name: 'Em parte' }).click();
  await groups('Tempo de qualidade com a família (manhã)').getByRole('button', { name: 'Não fiz' }).click();
  // Números
  await p.getByLabel(/^Passos/).fill('8500');
  await p.getByLabel(/^Páginas escritas/).fill('20');
  await p.getByRole('group').filter({ hasText: 'Presença percebida' }).first().getByRole('button', { name: '4', exact: true }).click();
  // Fechamento
  await p.getByLabel('O que fiz bem hoje?').fill('Treinei mesmo cansada');
  await p.getByLabel(/^Diário livre/).fill('Dia corrido, mas bom.');
  await p.screenshot({ path: `${out}/c2-checkin-preenchido.png`, fullPage: true });
  await p.getByRole('button', { name: /Salvar check-in/ }).click();
  await p.getByText('Check-in salvo').waitFor();
  await p.screenshot({ path: `${out}/c3-salvo.png` });
  // Reabrir: valores voltam preenchidos
  await p.reload();
  await p.getByRole('heading', { name: 'Check-in do dia' }).waitFor();
  await p.waitForTimeout(500);
  const passos = await p.getByLabel(/^Passos/).inputValue();
  const fizPressed = await groups('Acordar, beber água e meditar').getByRole('button', { name: 'Fiz', exact: true }).getAttribute('aria-pressed');
  // Editar sem duplicar
  await p.getByLabel(/^Passos/).fill('9000');
  await p.getByRole('button', { name: /Salvar check-in/ }).click();
  await p.getByText('Check-in salvo').waitFor();
  const obs = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('metric_observations'))) || '[]'));
  // Hoje
  await p.getByRole('link', { name: 'Hoje' }).first().click();
  await p.getByText('Rotina e hábitos').waitFor();
  await p.waitForTimeout(500);
  const ring = await p.locator('svg + div').first().innerText();
  const cta = await p.getByText('Check-in feito').count();
  await p.screenshot({ path: `${out}/c4-hoje.png`, fullPage: true });
  // Diário
  await p.goto(base + '/diario');
  await p.waitForTimeout(600);
  const diary = await p.getByText('Dia corrido, mas bom.').count();
  // Dashboard
  await p.goto(base + '/dashboard');
  await p.getByText('Os 1.000 dias').waitFor();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/c5-dashboard.png`, fullPage: true });
  console.log(JSON.stringify({ passos, fizPressed, passosObs: obs.filter((o) => o.source === 'checkin').map((o) => o.value), ring, cta, diary, errors }));
  await b.close();
})();
