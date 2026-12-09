'use client';

import {
  Activity,
  AlertTriangle,
  Cable,
  Info,
  OctagonAlert,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { AlarmSeverity, NetworkEvent } from '@/lib/types';

interface EventLogProps {
  events: NetworkEvent[];
}

const timeFormatter = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

// Formatea el timestamp del evento a hora local 'HH:mm:ss' (24 h)
function formatEventTime(timestamp: number): string {
  return timeFormatter.format(new Date(timestamp));
}

// Devuelve la etiqueta en español y variante de color del badge según severidad o tipo de evento
function getEventBadge(event: NetworkEvent): {
  label: string;
  variant: BadgeProps['variant'];
  className?: string;
} {
  if (event.type === 'ALARM') {
    const severityMap: Record<
      AlarmSeverity,
      { label: string; variant: BadgeProps['variant'] }
    > = {
      critical: { label: 'Crítico', variant: 'destructive' },
      warning: { label: 'Advertencia', variant: 'warning' },
      info: { label: 'Info', variant: 'info' },
    };
    return severityMap[event.data.severity];
  }

  switch (event.type) {
    case 'NODE_STATUS_CHANGE':
      return {
        label: 'Estado',
        variant: 'secondary',
        className: 'border-slate-700 bg-slate-800/90 text-slate-200',
      };
    case 'LATENCY_UPDATE':
      return {
        label: 'Latencia',
        variant: 'outline',
        className: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
      };
    case 'CONNECTION_CHANGE':
      return {
        label: 'Conexiones',
        variant: 'outline',
        className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      };
  }
}

// Renderiza un ícono distintivo de lucide-react según la severidad de alarma o tipo de evento
function renderEventIcon(event: NetworkEvent) {
  if (event.type === 'ALARM') {
    switch (event.data.severity) {
      case 'critical':
        return (
          <OctagonAlert className="size-4 shrink-0 text-red-400" aria-hidden="true" />
        );
      case 'warning':
        return (
          <AlertTriangle
            className="size-4 shrink-0 text-amber-400"
            aria-hidden="true"
          />
        );
      case 'info':
        return <Info className="size-4 shrink-0 text-sky-400" aria-hidden="true" />;
    }
  }

  switch (event.type) {
    case 'NODE_STATUS_CHANGE':
      return (
        <RefreshCw className="size-4 shrink-0 text-violet-400" aria-hidden="true" />
      );
    case 'LATENCY_UPDATE':
      return (
        <Activity className="size-4 shrink-0 text-cyan-400" aria-hidden="true" />
      );
    case 'CONNECTION_CHANGE':
      return (
        <Cable className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />
      );
  }
}

// Registro scrolleable de los últimos 50 eventos (invierte una copia para mostrar los más recientes arriba)
export function EventLog({ events }: EventLogProps) {
  const orderedEvents = [...events].reverse();

  return (
    <Card className="border-slate-800/90 bg-slate-900/85">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Terminal className="size-4 text-sky-400" aria-hidden="true" />
            <span>Registro de Eventos</span>
          </CardTitle>
          <CardDescription>Últimos 50 eventos</CardDescription>
        </div>
        <span className="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-xs text-slate-400 tabular-nums">
          {orderedEvents.length} / 50
        </span>
      </CardHeader>

      <CardContent>
        <div className="h-[340px] overflow-y-auto pr-1">
          {orderedEvents.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-lg border border-slate-800/70 bg-slate-950/60 text-sm text-slate-400">
              Esperando eventos del simulador Kafka...
            </div>
          ) : (
            <ul className="space-y-2" aria-label="Lista de eventos de red">
              {orderedEvents.map((event) => {
                const badge = getEventBadge(event);
                const isCritical =
                  event.type === 'ALARM' && event.data.severity === 'critical';
                const isWarning =
                  event.type === 'ALARM' && event.data.severity === 'warning';

                return (
                  <li
                    key={event.id}
                    className={cn(
                      'flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-xs transition-colors',
                      isCritical && 'border-red-500/35 bg-red-950/20',
                      isWarning && 'border-amber-500/30 bg-amber-950/15'
                    )}
                  >
                    <div className="mt-0.5">{renderEventIcon(event)}</div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatEventTime(event.timestamp)}
                          </span>
                          <span className="font-semibold text-slate-200">
                            {event.nodeName}
                          </span>
                        </div>
                        <Badge variant={badge.variant} className={badge.className}>
                          {badge.label}
                        </Badge>
                      </div>

                      <p className="leading-relaxed text-slate-300">
                        {event.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
