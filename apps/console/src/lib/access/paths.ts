import type { ConsoleModule } from '@pintell/contracts';

export const SIGN_IN_PATH = '/sign-in';
export const NO_ACCESS_PATH = '/no-access';

/** The no-access page, naming the module that was refused when there is one. */
export function noAccessPath(module?: ConsoleModule): string {
  return module === undefined
    ? NO_ACCESS_PATH
    : `${NO_ACCESS_PATH}?${new URLSearchParams({ module }).toString()}`;
}
