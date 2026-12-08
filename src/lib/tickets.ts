export const TICKET_STATUSES = [
  { value: "open", label: "Abierto" },
  { value: "assigned", label: "Asignado" },
  { value: "in_progress", label: "En curso" },
  { value: "pending", label: "Pendiente" },
  { value: "completed", label: "Finalizado" },
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number]["value"];

export type TicketForStats = {
  created_at: string;
  status: string;
};

function madridOffsetMinutes(instant: Date) {
  const offset = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Madrid",
    timeZoneName: "shortOffset",
  })
    .formatToParts(instant)
    .find((part) => part.type === "timeZoneName")?.value;

  if (!offset || offset === "GMT") return 0;
  const match = offset.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/);
  if (!match) throw new Error(`Zona horaria no reconocida: ${offset}`);

  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

function madridMidnightUtc(year: number, month: number) {
  const nominalUtc = Date.UTC(year, month - 1, 1);
  let candidate = nominalUtc;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    candidate =
      nominalUtc - madridOffsetMinutes(new Date(candidate)) * 60_000;
  }

  return candidate;
}

export function getCurrentMonthTicketStats(
  tickets: TicketForStats[],
  now = new Date(),
) {
  const currentParts = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(currentParts.find((part) => part.type === "year")?.value);
  const month = Number(currentParts.find((part) => part.type === "month")?.value);
  const start = madridMidnightUtc(year, month);
  const end = madridMidnightUtc(year, month + 1);
  const monthlyTickets = tickets.filter((ticket) => {
    const createdAt = Date.parse(ticket.created_at);
    return createdAt >= start && createdAt < end;
  });
  const counts = Object.fromEntries(
    TICKET_STATUSES.map(({ value }) => [value, 0]),
  ) as Record<TicketStatus, number>;

  for (const ticket of monthlyTickets) {
    if (ticket.status in counts) {
      counts[ticket.status as TicketStatus] += 1;
    }
  }

  return {
    total: monthlyTickets.length,
    counts,
    label: new Intl.DateTimeFormat("es-ES", {
      timeZone: "Europe/Madrid",
      month: "long",
      year: "numeric",
    }).format(now),
  };
}
