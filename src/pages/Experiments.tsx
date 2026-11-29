import { Card, Note, PageHeader } from '@/components/ui';

const FIELDS = ['Área da vida', 'Problema identificado', 'Hipótese', 'Variável testada', 'Baseline', 'Indicador principal e secundários', 'Meta', 'Início e encerramento', 'Investimento', 'Resultado, limitações e aprendizados', 'Decisão'];
const STATUS = ['Backlog', 'Planejado', 'Em andamento', 'Em análise', 'Validado', 'Invalidado', 'Inconclusivo'];

export default function Experiments() {
  return (
    <div>
      <PageHeader eyebrow="Fase 3" title="Laboratório de experimentos" subtitle="Testes de ganchos, formatos, ofertas, anúncios, horários e rotinas, com hipótese, baseline e decisão." />
      <Note>Este módulo ainda não está disponível. Ele será construído na Fase 3, junto com o calendário editorial e os dados de conteúdo e vendas, para que cada experimento possa ser ligado aos indicadores reais.</Note>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card title="Cada experimento terá">
          <ul className="space-y-1.5 text-sm text-muted">{FIELDS.map((f) => <li key={f}>· {f}</li>)}</ul>
        </Card>
        <Card title="Status">
          <div className="flex flex-wrap gap-1.5">{STATUS.map((s) => <span key={s} className="chip">{s}</span>)}</div>
          <p className="mt-4 text-sm text-muted">As análises vão mostrar volume de dados e fatores externos, e nunca vão apresentar correlação como causa.</p>
          <p className="mt-2 text-sm text-muted">Até lá, você pode registrar ideias de experimentos no Diário.</p>
        </Card>
      </div>
    </div>
  );
}
