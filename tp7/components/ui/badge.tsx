// Componente reutilizable de etiqueta/badge (shadcn/ui) con variantes por estado y severidad
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
        secondary: 'border-slate-700 bg-slate-800/80 text-slate-200',
        destructive: 'border-red-500/30 bg-red-500/15 text-red-300',
        warning: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
        info: 'border-sky-500/30 bg-sky-500/15 text-sky-300',
        outline: 'border-slate-700 bg-transparent text-slate-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.ComponentProps<'span'>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
