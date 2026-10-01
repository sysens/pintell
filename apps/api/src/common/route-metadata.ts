import type { ExecutionContext } from '@nestjs/common';
import type { Reflector, ReflectableDecorator } from '@nestjs/core';

/**
 * A decorator's value on the handler, else on its controller. Typed with
 * `undefined` because an undecorated route has none (Nest's own signature omits it).
 */
export function routeMetadata<Value>(
  reflector: Reflector,
  decorator: ReflectableDecorator<Value>,
  context: ExecutionContext,
): Value | undefined {
  return reflector.getAllAndOverride(decorator, [context.getHandler(), context.getClass()]);
}
