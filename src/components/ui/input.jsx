import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils.js';

export const Input = React.forwardRef(({ className, type = 'text', ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-lg border border-input bg-card dark:bg-[#121216] px-3.5 py-2 text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 ease-out file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground hover:border-[#CCCCCC] dark:hover:border-[#3E3E4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/15 focus-visible:border-primary aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/30 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export const PasswordInput = React.forwardRef(({ className, disabled, value, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false);
  const hasValue = String(value ?? '').length > 0;

  React.useEffect(() => {
    if (!hasValue && visible) {
      setVisible(false);
    }
  }, [hasValue, visible]);

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={visible ? 'text' : 'password'}
        value={value}
        disabled={disabled}
        className={cn('pr-10', className)}
        {...props}
      />
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
        <AnimatePresence>
          {hasValue && (
            <motion.button
              key="password-visibility-toggle"
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => setVisible((prev) => !prev)}
              disabled={disabled}
              aria-label={visible ? 'Hide password' : 'Show password'}
              aria-pressed={visible}
              title={visible ? 'Hide password' : 'Show password'}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-secondary hover:text-foreground dark:hover:bg-[#1E1E26] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              {visible ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export const Textarea = React.forwardRef(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        'flex min-h-[96px] w-full rounded-lg border border-input bg-card dark:bg-[#121216] px-3.5 py-2.5 text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 ease-out placeholder:text-muted-foreground hover:border-[#CCCCCC] dark:hover:border-[#3E3E4A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/15 focus-visible:border-primary aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/30 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = 'Textarea';
