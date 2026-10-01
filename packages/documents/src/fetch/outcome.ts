import type { DocumentFormat, DocumentStatus } from '@pintell/contracts';

/** Refused before (or instead of) reading a body. A settled answer: retrying changes nothing. */
export type RejectReason =
  | 'invalid_url'
  | 'unsupported_scheme'
  | 'credentials_in_url'
  | 'port_not_allowed'
  | 'forbidden_address'
  | 'too_many_redirects'
  | 'too_large';

/** The host could not give us the document this time. Worth another attempt later. */
export type UnreachableReason =
  | 'dns_failure'
  | 'connect_failed'
  | 'timeout'
  | 'http_error'
  | 'empty_body'
  | 'redirect_without_location'
  | 'network_error';

export interface FetchedDocument {
  readonly kind: 'ok';
  readonly bytes: Uint8Array;
  /** The `Content-Type` header as sent, or `null`. Recorded, never used to decide the format. */
  readonly contentType: string | null;
  /** The URL that finally served the bytes, after redirects. */
  readonly finalUrl: string;
  readonly status: number;
  readonly sha256: string;
  /** Decided from the bytes; `null` when no extractor reads them (the bytes are still the asset). */
  readonly format: DocumentFormat | null;
}

/** A sign-in wall or "request access" page where a document was expected. */
export interface AccessDeniedOutcome {
  readonly kind: 'access_denied';
  readonly finalUrl: string;
  readonly status: number;
  readonly detail: string;
}

export interface UnreachableOutcome {
  readonly kind: 'unreachable';
  readonly reason: UnreachableReason;
  readonly status?: number;
  readonly detail: string;
}

export interface RejectedOutcome {
  readonly kind: 'rejected';
  readonly reason: RejectReason;
  readonly detail: string;
}

export type FetchOutcome =
  FetchedDocument | AccessDeniedOutcome | UnreachableOutcome | RejectedOutcome;

/**
 * The document status an outcome records. A fetched document may still become
 * `no_text` once extraction has looked at it; that is the extractor's call.
 */
export function statusForOutcome(outcome: FetchOutcome): DocumentStatus {
  switch (outcome.kind) {
    case 'ok':
      return 'fetched';
    case 'access_denied':
      return 'access_denied';
    case 'unreachable':
      return 'unreachable';
    case 'rejected':
      return 'rejected';
  }
}
