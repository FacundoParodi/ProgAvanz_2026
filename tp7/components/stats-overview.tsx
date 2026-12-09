'use client';

import { Activity, Bell, Network, Server } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { NetworkStats } from '@/lib/types';

interface StatsOverviewProps {
  stats: NetworkStats;
}

// Panel superior que muestra las 4 métricas globales de la red (nodos, latencia, conexiones y alarmas)
export function StatsOverview({ stats }: StatsOverviewProps) {
  const allNodesActive = stats.activeNodes === stats.totalNodes;
  const highLatency = stats.averageLatency > 300;
  const hasAlarms = stats.activeAlarmsCount > 0;

  return (
    <section
      aria-label="Resumen de métricas de la red"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <Card className="border-slate-800/90 bg-slate-900/85">
        <CardHeader className="flex flex-row items-center justify-between pb-1">
          <CardTitle className="text-sm font-medium text-slate-400">
            Nodos Activos
          </CardTitle>
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg border',
              allNodesActive
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
            )}
          >
            <Server className="size-4" aria-hidden="true" />
          </span>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold tracking-tight text-slate-50 tabular-nums">
            {stats.activeNodes} / {stats.totalNodes}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {allNodesActive
              ? 'Todos los nodos operativos'
              : `${stats.totalNodes - stats.activeNodes} nodo(s) fuera de línea`}
          </p>
        </CardContent>
      </Card>

      <Card className="border-slate-800/90 bg-slate-900/85">
        <CardHeader className="flex flex-row items-center justify-between pb-1">
          <CardTitle className="text-sm font-medium text-slate-400">
            Latencia Promedio
          </CardTitle>
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg border',
              highLatency
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-400'
            )}
          >
            <Activity className="size-4" aria-hidden="true" />
          </span>
        </CardHeader>
        <CardContent>
          <div
            className={cn(
              'text-2xl font-bold tracking-tight tabular-nums',
              highLatency ? 'text-amber-300' : 'text-slate-50'
            )}
          >
            {stats.averageLatency} ms
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {highLatency ? 'Por encima del umbral óptimo' : 'Rango nominal de red'}
          </p>
        </CardContent>
      </Card>

      <Card className="border-slate-800/90 bg-slate-900/85">
        <CardHeader className="flex flex-row items-center justify-between pb-1">
          <CardTitle className="text-sm font-medium text-slate-400">
            Total de Conexiones
          </CardTitle>
          <span className="flex size-8 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-400">
            <Network className="size-4" aria-hidden="true" />
          </span>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold tracking-tight text-slate-50 tabular-nums">
            {stats.totalConnections}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Sesiones activas distribuidas
          </p>
        </CardContent>
      </Card>

      <Card
        className={cn(
          'border-slate-800/90 bg-slate-900/85',
          hasAlarms && 'border-amber-500/40'
        )}
      >
        <CardHeader className="flex flex-row items-center justify-between pb-1">
          <CardTitle className="text-sm font-medium text-slate-400">
            Alarmas Activas
          </CardTitle>
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg border',
              hasAlarms
                ? 'border-red-500/35 bg-red-500/15 text-red-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            )}
          >
            <Bell className="size-4" aria-hidden="true" />
          </span>
        </CardHeader>
        <CardContent>
          <div
            className={cn(
              'text-2xl font-bold tracking-tight tabular-nums',
              hasAlarms ? 'text-amber-300' : 'text-emerald-400'
            )}
          >
            {stats.activeAlarmsCount}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {hasAlarms ? 'Condiciones activas en supervisión' : 'Sin alarmas activas'}
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
