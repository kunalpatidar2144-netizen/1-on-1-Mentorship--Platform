import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Radio, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils.js';

const STATUS_MAP = {
  pending: {
    label: 'Pending',
    icon: Clock,
    textClass: 'text-[#777777] dark:text-[#9A9AA0]',
  },
  active: {
    label: 'Active',
    icon: Radio,
    textClass: 'text-[#080808] dark:text-[#DDF5F6]',
  },
  completed: {
    label: 'Completed',
    icon: CheckCircle2,
    textClass: 'text-[#525252] dark:text-[#9A9AA0]',
  },
  connected: {
    label: 'Synced',
    icon: CheckCircle2,
    textClass: 'text-[#15803D] dark:text-[#34D399]',
  },
  connecting: {
    label: 'Connecting',
    icon: Clock,
    textClass: 'text-[#777777] dark:text-[#9A9AA0]',
  },
  disconnected: {
    label: 'Reconnecting',
    icon: WifiOff,
    textClass: 'text-[#DC2626] dark:text-[#EF4444]',
  },
  error: {
    label: 'Error',
    icon: AlertCircle,
    textClass: 'text-[#DC2626] dark:text-[#EF4444]',
  },
};

export function StatusIndicator({ status, labelOverride, className }) {
  const config = STATUS_MAP[status] || STATUS_MAP.pending;
  const Icon = config.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0',
        config.textClass,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{labelOverride || config.label}</span>
    </span>
  );
}
