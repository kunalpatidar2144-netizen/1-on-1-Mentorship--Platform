import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils.js';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-0 active:scale-[0.985] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-55 disabled:translate-y-0 disabled:shadow-none cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(8,8,8,0.08)] hover:-translate-y-px hover:bg-[#1E1E1E] hover:shadow-[0_6px_16px_rgba(8,8,8,0.12)] dark:hover:bg-[#E2E2E6]',
        solid:
          'bg-[#080808] text-white shadow-[0_1px_2px_rgba(8,8,8,0.08)] hover:-translate-y-px hover:bg-[#1E1E1E] hover:shadow-[0_6px_16px_rgba(8,8,8,0.12)] dark:bg-[#F5F5F7] dark:text-[#080808] dark:hover:bg-[#E2E2E6]',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[0_1px_2px_rgba(220,38,38,0.12)] hover:-translate-y-px hover:bg-destructive/90 hover:shadow-sm',
        outline:
          'border border-border bg-card text-foreground shadow-[0_1px_2px_rgba(8,8,8,0.02)] hover:-translate-y-px hover:border-[#CFCFCF] hover:bg-secondary hover:shadow-[0_4px_12px_rgba(8,8,8,0.04)] dark:hover:border-[#3A3A44] dark:hover:bg-[#1A1A20]',
        secondary:
          'border border-border/70 bg-secondary text-secondary-foreground hover:-translate-y-px hover:bg-[#F2F2EE] dark:hover:bg-[#222229]',
        ghost:
          'text-muted-foreground hover:bg-secondary hover:text-foreground dark:hover:bg-[#1A1A20]',
        link:
          'text-foreground underline-offset-4 hover:underline active:scale-100',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-lg px-3.5 text-xs',
        lg: 'h-11 rounded-lg px-6 text-sm',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
