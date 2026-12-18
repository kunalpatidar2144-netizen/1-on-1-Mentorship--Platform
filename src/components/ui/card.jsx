import * as React from 'react';
import { cn } from '@/lib/utils.js';

export const Card = React.forwardRef(({ className, interactive = false, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'rounded-2xl border border-border bg-card text-card-foreground shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,background-color,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
      interactive
        ? 'hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.055)] dark:hover:border-[#363640] dark:hover:shadow-[0_10px_28px_rgba(0,0,0,0.4)]'
        : 'hover:border-[#DEDEDE] dark:hover:border-[#303039]',
      className
    )}
    {...props}
  />
));
Card.displayName = 'Card';

export const CardHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />
));
CardHeader.displayName = 'CardHeader';

export const CardTitle = React.forwardRef(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn('font-display text-lg font-semibold leading-snug tracking-tight text-foreground', className)}
    {...props}
  />
));
CardTitle.displayName = 'CardTitle';

export const CardDescription = React.forwardRef(({ className, ...props }, ref) => (
  <p ref={ref} className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />
));
CardDescription.displayName = 'CardDescription';

export const CardContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('p-6 pt-0', className)} {...props} />
));
CardContent.displayName = 'CardContent';

export const CardFooter = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('flex items-center p-6 pt-0', className)} {...props} />
));
CardFooter.displayName = 'CardFooter';
