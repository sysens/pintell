import type { ComponentProps } from 'react';

import { cn } from '../lib/cn.js';
import { fieldClasses } from './input.js';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldClasses, 'flex field-sizing-content min-h-20 py-2', className)}
      {...props}
    />
  );
}
