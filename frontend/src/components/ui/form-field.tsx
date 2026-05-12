import * as React from 'react';
import { cn } from '@/lib/utils';
import { Label } from './label';

interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: string;
}

// Generic field wrapper that handles label / error / hint layout for react-hook-form
// controlled inputs. Keep it dumb — caller provides the actual input.
export function FormField({
  label,
  htmlFor,
  required,
  error,
  hint,
  className,
  children,
  ...rest
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)} {...rest}>
      {label && (
        <Label htmlFor={htmlFor}>
          {label}
          {required && <span className="ml-0.5 text-destructive">*</span>}
        </Label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
