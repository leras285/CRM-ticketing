import { ClipboardCheck, Clock3, ListTodo } from "lucide-react";
import { TICKET_STATUSES, type TicketStatus } from "@/lib/tickets";

const icons = {
  total: ListTodo,
  active: Clock3,
  complete: ClipboardCheck,
};

export default function TicketMetrics({
  stats,
}: {
  stats: {
    total: number;
    counts: Record<TicketStatus, number>;
    label: string;
  };
}) {
  return (
    <section aria-label={`Resumen de tickets de ${stats.label}`} className="metrics-grid">
      <MetricCard
        accent="metric-green"
        icon={icons.total}
        label="Creados este mes"
        value={stats.total}
      />
      {TICKET_STATUSES.map((status) => (
        <MetricCard
          accent={`metric-${status.value}`}
          icon={status.value === "completed" ? icons.complete : icons.active}
          key={status.value}
          label={status.label}
          value={stats.counts[status.value]}
        />
      ))}
    </section>
  );
}

function MetricCard({
  accent,
  icon: Icon,
  label,
  value,
}: {
  accent: string;
  icon: typeof icons.total;
  label: string;
  value: number;
}) {
  return (
    <article className={`metric-card ${accent}`}>
      <span className="metric-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <span className="metric-value">{value}</span>
      <span className="metric-label">{label}</span>
    </article>
  );
}
