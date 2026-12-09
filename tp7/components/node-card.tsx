'use client';

import {
  Clock,
  Gauge,
  Minus,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { NetworkNode, NodeStatus, NodeTrend } from '@/lib/types';

interface NodeCardProps {
  node: NetworkNode;
}

// Configuración visual (etiqueta, badge, color del punto y borde) según el estado del nodo
const STATUS_CONFIG: Record<
  NodeStatus,
  {
    label: string;
    badgeVariant: BadgeProps['variant'];
    dotClass: string;
    cardBorderClass: string;
  }
> = {
  online: {
    label: 'En línea',
    badgeVariant: 'default',
    dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.75)]',
    cardBorderClass: 'border-slate-800/90 hover:border-emerald-500/35',
  },
  degraded: {
    label: 'Degradado',
    badgeVariant: 'warning',
    dotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.75)]',
    cardBorderClass: 'border-amber-500/30 hover:border-amber-500/50',
  },
  offline: {
    label: 'Caído',
    badgeVariant: 'destructive',
    dotClass: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]',
    cardBorderClass: 'border-red-500/40 hover:border-red-500/60',
  },
};

// Configuración visual (etiqueta, color e ícono) según la tendencia de latencia del nodo
const TREND_CONFIG: Record<
  NodeTrend,
  {
    label: string;
    textClass: string;
    Icon: typeof TrendingDown;
  }
> = {
  improving: {
    label: 'Mejorando',
    textClass: 'text-emerald-400',
    Icon: TrendingDown,
  },
  worsening: {
    label: 'Empeorando',
    textClass: 'text-red-400',
    Icon: TrendingUp,
  },
  stable: {
    label: 'Estable',
    textClass: 'text-slate-400',
    Icon: Minus,
  },
};

const timeFormatter = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

// Convierte el timestamp de última actualización a formato horario 'HH:mm:ss' (24 h)
function formatTimestamp(epochMs: number): string {
  return timeFormatter.format(new Date(epochMs));
}

// Tarjeta individual que muestra estado, latencia, conexiones, tendencia y última actualización de un nodo
export function NodeCard({ node }: NodeCardProps) {
  const statusInfo = STATUS_CONFIG[node.status];
  const trendInfo = TREND_CONFIG[node.trend];
  const TrendIcon = trendInfo.Icon;

  return (
    <Card
      className={cn(
        'gap-3 bg-slate-900/85 transition-colors',
        statusInfo.cardBorderClass
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-1">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span
              className={cn('size-2.5 shrink-0 rounded-full', statusInfo.dotClass)}
              aria-hidden="true"
            />
            <h3 className="truncate text-sm font-semibold text-slate-100">
              {node.name}
            </h3>
          </div>
          <p className="font-mono text-xs text-slate-500">{node.id}</p>
        </div>
        <Badge variant={statusInfo.badgeVariant}>{statusInfo.label}</Badge>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5">
          <div>
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Gauge className="size-3 text-slate-500" aria-hidden="true" />
              <span>Latencia</span>
            </div>
            <p
              className={cn(
                'mt-0.5 font-mono text-base font-semibold tabular-nums',
                node.latency > 300 ? 'text-amber-300' : 'text-slate-100'
              )}
            >
              {node.latency} ms
            </p>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Users className="size-3 text-slate-500" aria-hidden="true" />
              <span>Conexiones</span>
            </div>
            <p
              className={cn(
                'mt-0.5 font-mono text-base font-semibold tabular-nums',
                node.activeConnections < 50 ? 'text-sky-300' : 'text-slate-100'
              )}
            >
              {node.activeConnections} conexiones
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <div className={cn('flex items-center gap-1.5 font-medium', trendInfo.textClass)}>
            <TrendIcon className="size-3.5" aria-hidden="true" />
            <span>{trendInfo.label}</span>
          </div>

          <div className="flex items-center gap-1 font-mono text-slate-400 tabular-nums">
            <Clock className="size-3 text-slate-500" aria-hidden="true" />
            <span>{formatTimestamp(node.lastUpdated)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
