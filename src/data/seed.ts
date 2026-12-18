// Configuração inicial: áreas, pesos, rotina padrão e indicadores sugeridos.
// Apenas DEFINIÇÕES — nenhum valor é inventado; registros começam vazios.
import { store } from './store';

export const DEFAULT_START = '2026-11-29';

export interface AreaSeed { slug: string; name: string; weight: number; objective: string; inIndex: boolean }
export const AREA_SEEDS: AreaSeed[] = [
  { slug: 'saude', name: 'Saúde e condicionamento', weight: 15, inIndex: true, objective: 'Melhorar saúde, força, condicionamento, composição corporal e relação com o corpo.' },
  { slug: 'marca', name: 'Marca pessoal e conteúdo', weight: 10, inIndex: true, objective: 'Construir autoridade, audiência qualificada e oportunidades por meio da presença digital.' },
  { slug: 'negocio', name: 'Negócio digital e finanças', weight: 15, inIndex: true, objective: 'Construir um negócio digital lucrativo, escalável e compatível com a vida familiar.' },
  { slug: 'intelectual', name: 'Escrita do livro', weight: 10, inIndex: true, objective: 'Escrever o livro com constância e registrar as leituras e estudos que o sustentam.' },
  { slug: 'imagem', name: 'Imagem e autoestima', weight: 5, inIndex: true, objective: 'Cuidar da aparência no presente, desenvolver estilo pessoal e fortalecer a autoestima.' },
  { slug: 'familia', name: 'Família e relacionamento', weight: 20, inIndex: true, objective: 'Acompanhar a infância da Isabel e cultivar o relacionamento com Henrique, protegendo tempo de qualidade.' },
  { slug: 'carreira', name: 'Carreira', weight: 10, inIndex: true, objective: 'Entregar trabalho de excelência, evoluir e aumentar o poder de escolha na carreira.' },
  { slug: 'emocional', name: 'Saúde emocional', weight: 10, inIndex: true, objective: 'Desenvolver consciência emocional, autorregulação e uma relação sustentável com a ambição.' },
  { slug: 'tempo', name: 'Gestão do tempo', weight: 5, inIndex: true, objective: 'Usar o tempo de forma intencional, reduzindo consumo digital automático.' },
];

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
interface HabitSeed { area: string; name: string; time: string; duration: number; days: number[]; essential?: boolean; weight?: number; inIndex?: boolean; description?: string }
export const ROUTINE_SEEDS: HabitSeed[] = [
  { area: 'emocional', name: 'Acordar, beber água e meditar', time: '05:00', duration: 20, days: ALL, essential: true },
  { area: 'saude', name: 'Musculação e cardio ou recuperação programada', time: '05:20', duration: 70, days: ALL, description: 'Em dia de recuperação, marque como concluído se fez a recuperação planejada.' },
  { area: 'imagem', name: 'Banho, skincare, cabelo, roupa e café da manhã', time: '06:30', duration: 45, days: ALL },
  { area: 'familia', name: 'Tempo de qualidade com a família (manhã)', time: '07:15', duration: 45, days: ALL, essential: true },
  { area: 'negocio', name: 'Construção do negócio digital', time: '08:00', duration: 60, days: WEEKDAYS },
  { area: 'carreira', name: 'Trabalho (manhã)', time: '09:00', duration: 180, days: WEEKDAYS },
  { area: 'emocional', name: 'Almoço com pausa real', time: '12:00', duration: 30, days: WEEKDAYS, weight: 0.5 },
  { area: 'intelectual', name: 'Escrita do livro', time: '12:30', duration: 30, days: WEEKDAYS },
  { area: 'carreira', name: 'Trabalho (tarde)', time: '13:00', duration: 300, days: WEEKDAYS },
  { area: 'familia', name: 'Encerrar o expediente e tempo com a família', time: '18:00', duration: 150, days: WEEKDAYS, essential: true },
  { area: 'intelectual', name: 'Leitura e pesquisa para o livro (ou descanso)', time: '20:30', duration: 30, days: ALL, weight: 0.5 },
  { area: 'familia', name: 'Tempo de qualidade com Henrique', time: '21:00', duration: 30, days: ALL, essential: true },
  { area: 'tempo', name: 'Reflexão, organização do dia seguinte e desaceleração', time: '21:30', duration: 30, days: ALL, essential: true },
  { area: 'saude', name: 'Dormir (antecipar quando necessário)', time: '22:00', duration: 420, days: ALL, essential: true },
  { area: 'tempo', name: 'Revisão semanal', time: '19:00', duration: 45, days: [0] },
  { area: 'negocio', name: 'Bloco criativo (opcional)', time: '09:00', duration: 120, days: [6], inIndex: false },
];

export const BUSINESS_WEEK: Record<string, string> = {
  '1': 'Análise de métricas e planejamento de conteúdo',
  '2': 'Roteiros e gravação em lote',
  '3': 'Edição e programação de publicações',
  '4': 'Desenvolvimento de produtos e plataforma',
  '5': 'Criação, publicação e análise de testes de anúncios',
  '6': 'Bloco criativo opcional',
  '0': 'Descanso, família e revisão semanal',
};

const SCALE = { '1': 'Muito baixo', '2': 'Baixo', '3': 'Moderado', '4': 'Bom', '5': 'Muito bom' };
const SCALE_LOAD = { '1': 'Nenhum', '2': 'Leve', '3': 'Moderado', '4': 'Alto', '5': 'Muito alto' };
interface MetricSeed { area: string; name: string; unit?: string; kind: 'execution' | 'result' | 'quality'; type?: 'number' | 'scale' | 'duration'; frequency?: 'daily' | 'weekly' | 'monthly' | 'occasional'; aggregation?: 'sum' | 'avg' | 'last' | 'max' | 'min'; target?: number; direction?: 'up' | 'down'; inIndex?: boolean; labels?: Record<string, string> }
export const METRIC_SEEDS: MetricSeed[] = [
  { area: 'saude', name: 'Minutos de musculação', unit: 'min', kind: 'execution', type: 'duration' },
  { area: 'saude', name: 'Minutos de cardio', unit: 'min', kind: 'execution', type: 'duration' },
  { area: 'saude', name: 'Passos', unit: 'passos', kind: 'execution' },
  { area: 'saude', name: 'Peso corporal', unit: 'kg', kind: 'result', frequency: 'occasional', aggregation: 'last', direction: 'down' },
  { area: 'saude', name: 'Energia física', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'saude', name: 'Confiança corporal', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'marca', name: 'Publicações', unit: 'posts', kind: 'execution', target: 2, inIndex: true },
  { area: 'marca', name: 'Roteiros escritos', unit: 'roteiros', kind: 'execution' },
  { area: 'marca', name: 'Horas de produção de conteúdo', unit: 'h', kind: 'execution' },
  { area: 'marca', name: 'Seguidores (Instagram)', unit: 'seguidores', kind: 'result', frequency: 'occasional', aggregation: 'last' },
  { area: 'marca', name: 'Clareza da mensagem', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'negocio', name: 'Horas no negócio', unit: 'h', kind: 'execution' },
  { area: 'negocio', name: 'Criativos testados', unit: 'criativos', kind: 'execution', frequency: 'weekly' },
  { area: 'negocio', name: 'Faturamento bruto', unit: 'R$', kind: 'result', frequency: 'monthly' },
  { area: 'negocio', name: 'Receita líquida pessoal do negócio', unit: 'R$', kind: 'result', frequency: 'monthly' },
  { area: 'negocio', name: 'Despesas pessoais mensais', unit: 'R$', kind: 'result', frequency: 'monthly' },
  { area: 'negocio', name: 'Confiança na oferta', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'intelectual', name: 'Páginas escritas', unit: 'páginas', kind: 'execution' },
  { area: 'intelectual', name: 'Minutos de escrita', unit: 'min', kind: 'execution', type: 'duration' },
  { area: 'intelectual', name: 'Páginas lidas para o livro', unit: 'páginas', kind: 'execution' },
  { area: 'intelectual', name: 'Fluidez da escrita', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'intelectual', name: 'Capítulos concluídos', unit: 'capítulos', kind: 'result', frequency: 'weekly' },
  { area: 'imagem', name: 'Me arrumei intencionalmente', unit: 'dia', kind: 'execution' },
  { area: 'imagem', name: 'Confiança na própria imagem', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'familia', name: 'Refeições sem celular', unit: 'refeições', kind: 'execution' },
  { area: 'familia', name: 'Momentos de brincadeira com Isabel', unit: 'momentos', kind: 'execution' },
  { area: 'familia', name: 'Trabalho que invadiu horário familiar', unit: 'min', kind: 'execution', direction: 'down' },
  { area: 'familia', name: 'Presença percebida', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'carreira', name: 'Entregas concluídas', unit: 'entregas', kind: 'execution' },
  { area: 'carreira', name: 'Horas de trabalho focado', unit: 'h', kind: 'execution' },
  { area: 'carreira', name: 'Horas fora do expediente', unit: 'h', kind: 'execution', direction: 'down' },
  { area: 'carreira', name: 'Nível de sobrecarga', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE_LOAD, direction: 'down' },
  { area: 'emocional', name: 'Minutos de meditação', unit: 'min', kind: 'execution', type: 'duration' },
  { area: 'emocional', name: 'Horas de lazer', unit: 'h', kind: 'execution' },
  { area: 'emocional', name: 'Autocompaixão', kind: 'quality', type: 'scale', aggregation: 'avg', labels: SCALE },
  { area: 'tempo', name: 'Tempo total de tela', unit: 'h', kind: 'execution', direction: 'down' },
  { area: 'tempo', name: 'Tempo em redes sociais (consumo)', unit: 'h', kind: 'execution', direction: 'down' },
  { area: 'tempo', name: 'Tempo em deslocamento', unit: 'h', kind: 'execution' },
];

export async function seedDefaults(opts: { startDate: string; areaWeights?: Record<string, number>; objectives?: Record<string, string>; includeRoutine: boolean }) {
  const areas = await store.insert<{ id: string; slug: string }>(
    'life_areas',
    AREA_SEEDS.map((a, i) => ({
      slug: a.slug, name: a.name, active: true, weight: opts.areaWeights?.[a.slug] ?? a.weight, in_index: a.inIndex, sort_order: i,
      objective: opts.objectives?.[a.slug] || a.objective,
    })),
  );
  const areaId = Object.fromEntries(areas.map((a) => [a.slug, a.id]));

  if (opts.includeRoutine) {
    const habits = await store.insert<{ id: string }>(
      'habits',
      ROUTINE_SEEDS.map((h, i) => ({
        area_id: areaId[h.area], name: h.name, description: h.description ?? null, weight: h.weight ?? 1,
        is_essential: !!h.essential, counts_in_index: h.inIndex ?? true, sort_order: i, archived_at: null,
      })),
    );
    await store.insert(
      'habit_schedules',
      ROUTINE_SEEDS.map((h, i) => ({ habit_id: habits[i].id, days_of_week: h.days, planned_time: h.time, duration_min: h.duration, valid_from: opts.startDate })),
    );
  }

  await store.insert(
    'metric_definitions',
    METRIC_SEEDS.map((m, i) => ({
      area_id: areaId[m.area], name: m.name, unit: m.unit ?? null, kind: m.kind, value_type: m.type ?? 'number',
      scale_labels: m.labels ?? null, frequency: m.frequency ?? 'daily', aggregation: m.aggregation ?? 'sum',
      target_value: m.target ?? null, target_direction: m.direction ?? 'up', in_coherence_index: !!m.inIndex, sort_order: i, active: true, weight: 1,
    })),
  );
  return areaId;
}
