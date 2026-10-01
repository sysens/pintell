import type { ExecutionContext, Type } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/internal';

/** A route handler reference; only used as a metadata key. */
export type Handler = (this: void, ...args: never[]) => void;

/** An HTTP `ExecutionContext` for guard and interceptor tests. */
export function httpContext(
  request: object,
  controller: Type,
  handler: Handler,
  reply: object = {},
): ExecutionContext {
  const context = new ExecutionContextHost([request, reply], controller, handler);
  context.setType('http');
  return context;
}
