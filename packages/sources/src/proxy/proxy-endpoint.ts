import { isIP } from 'node:net';

/** One proxy a request can leave through: where to connect and how to authenticate. */
export interface ProxyEndpoint {
  readonly host: string;
  readonly port: number;
  readonly username: string;
  readonly password: string;
}

/** The pool or one of its providers cannot serve. The message never carries a secret. */
export class ProxyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProxyError';
  }
}

/**
 * The exit address a proxy stands for. A proxy listed by IP address is one exit
 * whatever its port (Webshare). A gateway host name binds a different exit to
 * each port (Decodo: `dc.decodo.com:10001`, `:10002`, …), so there the port is
 * part of the identity.
 */
export function exitKey(proxy: Pick<ProxyEndpoint, 'host' | 'port'>): string {
  return isIP(proxy.host) === 0 ? `${proxy.host}:${proxy.port}` : proxy.host;
}
