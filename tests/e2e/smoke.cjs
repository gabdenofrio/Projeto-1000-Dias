// Teste de fumaça em viewport de iPhone (modo local): onboarding → Hoje → registros → Dashboard → revisões.
const { chromium, devices } = require('playwright');
const out = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 14'], colorScheme: 'dark', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('dialog', (d) => d.accept());
  await p.goto('http://localhost:4173/');
  await p.getByText('Seu ponto de partida').waitFor();
  await p.screenshot({ path: `${out}/01-onboarding.png` });
  await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByRole('button', { name: 'Família', exact: true }).click();
  await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Peso (kg)').waitFor();
  await p.locator('input').first().fill('68,5');
  await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByPlaceholder('Ex.: Treinar musculação 4x por semana').fill('Treinar musculação 4x por semana');
  await p.getByRole('button', { name: /Começar/ }).click();
  // Ao entrar sem check-in feito, o app abre o check-in do dia
  await p.getByRole('heading', { name: 'Check-in do dia' }).waitFor({ timeout: 10000 });
  await p.getByRole('link', { name: 'Hoje' }).first().click();
  await p.getByText('Rotina e hábitos').waitFor({ timeout: 10000 });
  await p.screenshot({ path: `${out}/02-hoje-vazio.png`, fullPage: true });
  // Concluir os três primeiros hábitos
  const checks = p.getByRole('button', { name: 'Concluir' });
  for (let i = 0; i < 3; i++) { await checks.first().dispatchEvent('click'); await p.waitForTimeout(250); }
  // Registrar um hábito como não realizado pela folha detalhada
  await p.locator('li button.min-w-0').nth(3).dispatchEvent('click');
  await p.getByRole('button', { name: 'Não realizada' }).click();
  await p.getByRole('button', { name: 'Baixa energia', exact: true }).click();
  await p.getByRole('button', { name: 'Salvar', exact: true }).click();
  await p.waitForTimeout(400);
  await p.getByPlaceholder('Prioridade principal').fill('Finalizar página de vendas do Efeito Vitrine');
  await p.getByPlaceholder('Prioridade principal').press('Enter');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/03-hoje-registros.png`, fullPage: true });
  const ringText = await p.locator('svg + div').first().innerText();
  await p.getByRole('link', { name: 'Dashboard' }).click();
  await p.getByText('Os 1.000 dias').waitFor();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/04-dashboard.png`, fullPage: true });
  await p.goto('http://localhost:4173/revisoes');
  await p.getByText('O que fiz bem hoje?').waitFor();
  await p.screenshot({ path: `${out}/05-revisao.png`, fullPage: true });
  await p.goto('http://localhost:4173/area/saude');
  await p.getByText('Hábitos (últimos 30 dias)').waitFor();
  await p.screenshot({ path: `${out}/06-area.png`, fullPage: true });
  await p.goto('http://localhost:4173/configuracoes?aba=integracoes');
  await p.getByText('Apple Screen Time').waitFor();
  // Persistência após recarregar
  await p.goto('http://localhost:4173/');
  await p.getByText('Rotina e hábitos').waitFor();
  const doneCount = await p.getByRole('button', { name: 'Desmarcar' }).count();
  // Desktop (mesma sessão)
  await p.setViewportSize({ width: 1440, height: 1000 });
  await p.goto('http://localhost:4173/dashboard');
  await p.getByText('Os 1.000 dias').waitFor();
  await p.waitForTimeout(1000);
  await p.screenshot({ path: `${out}/07-dashboard-desktop.png`, fullPage: true });
  await p.goto('http://localhost:4173/');
  await p.getByText('Rotina e hábitos').waitFor();
  await p.screenshot({ path: `${out}/08-hoje-desktop.png`, fullPage: true });
  console.log(JSON.stringify({ ringText, doneAfterReload: doneCount, errors }, null, 1));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
