'use client';

import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { LatencyDataPoint, NetworkNode } from '@/lib/types';

interface LatencyChartProps {
  data: LatencyDataPoint[];
  nodes: NetworkNode[];
}

// Serie y color fijo asignado a cada uno de los 5 nodos en el gráfico
const NODE_SERIES = [
  { key: 'node-1', fallbackName: 'Node-US-East', color: '#10b981' },
  { key: 'node-2', fallbackName: 'Node-EU-West', color: '#3b82f6' },
  { key: 'node-3', fallbackName: 'Node-Asia-Pacific', color: '#f59e0b' },
  { key: 'node-4', fallbackName: 'Node-SA-Brazil', color: '#ec4899' },
  { key: 'node-5', fallbackName: 'Node-AU-Sydney', color: '#8b5cf6' },
] as const;

interface CustomTooltipPayloadItem {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<CustomTooltipPayloadItem>;
}

// Tooltip personalizado en español que muestra la latencia de cada nodo al pasar el cursor
function CustomLatencyTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-slate-700/90 bg-slate-950/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur-md">
      <p className="mb-1.5 border-b border-slate-800 pb-1 font-mono font-semibold text-slate-200 tabular-nums">
        Hora: {String(label ?? '')}
      </p>
      <ul className="space-y-1">
        {payload.map((entry) => (
          <li
            key={String(entry.dataKey ?? entry.name)}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: entry.color ?? '#94a3b8' }}
              />
              <span>{String(entry.name ?? '')}</span>
            </span>
            <span className="font-mono font-semibold text-slate-100 tabular-nums">
              {entry.value ?? 0} ms
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Gráfico de líneas Recharts con los últimos 20 puntos de latencia de los 5 nodos
export function LatencyChart({ data, nodes }: LatencyChartProps) {
  // Evita renderizar ResponsiveContainer antes del montaje en el DOM del cliente
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const nodeNameById = new Map(nodes.map((node) => [node.id, node.name]));

  return (
    <Card className="border-slate-800/90 bg-slate-900/85">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="size-4 text-emerald-400" aria-hidden="true" />
            <span>Latencia de Red en Tiempo Real (ms)</span>
          </CardTitle>
          <CardDescription>Últimos 20 puntos de datos</CardDescription>
        </div>
        <span className="rounded-md border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-xs text-slate-400 tabular-nums">
          {data.length} / 20 muestras
        </span>
      </CardHeader>

      <CardContent>
        <div className="h-[340px] w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart
                data={data}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="timeLabel"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={{ stroke: '#334155' }}
                  axisLine={{ stroke: '#334155' }}
                />
                <YAxis
                  domain={[0, 500]}
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={{ stroke: '#334155' }}
                  axisLine={{ stroke: '#334155' }}
                  width={56}
                  unit=" ms"
                />
                <Tooltip content={<CustomLatencyTooltip />} />
                <Legend
                  wrapperStyle={{
                    fontSize: '12px',
                    color: '#cbd5e1',
                    paddingTop: '8px',
                  }}
                />
                {NODE_SERIES.map((series) => (
                  <Line
                    key={series.key}
                    type="monotone"
                    dataKey={series.key}
                    name={nodeNameById.get(series.key) ?? series.fallbackName}
                    stroke={series.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-lg border border-slate-800/70 bg-slate-950/60 text-sm text-slate-400">
              Cargando gráfico de latencia...
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
