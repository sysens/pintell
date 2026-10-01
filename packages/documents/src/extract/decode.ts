import { TextDecoder } from 'node:util';

function swapBytePairs(bytes: Uint8Array): Uint8Array {
  const swapped = new Uint8Array(bytes.length - (bytes.length % 2));
  for (let index = 0; index + 1 < bytes.length; index += 2) {
    swapped[index] = bytes[index + 1] ?? 0;
    swapped[index + 1] = bytes[index] ?? 0;
  }
  return swapped;
}

function decoderFor(label: string | null | undefined): TextDecoder {
  if (label !== null && label !== undefined && label !== '') {
    try {
      return new TextDecoder(label);
    } catch (error) {
      // An unknown label (a typo in a server's header) falls back to UTF-8,
      // which is what the bytes almost always are.
      if (!(error instanceof RangeError)) {
        throw error;
      }
    }
  }
  return new TextDecoder('utf-8');
}

/**
 * Decodes a plain-text payload.
 *
 * A byte-order mark wins over everything, because it is the one statement
 * about the encoding made by the file itself. Otherwise the declared charset
 * is used when it names a real encoding, and UTF-8 when it does not. Invalid
 * sequences become U+FFFD rather than an error: the document is shown with a
 * visible blemish instead of not at all, and nothing is guessed.
 */
export function decodeText(bytes: Uint8Array, charset?: string | null): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    // Swapped by hand: `utf-16be` depends on the ICU data a Node build ships with.
    return new TextDecoder('utf-16le').decode(swapBytePairs(bytes.subarray(2)));
  }
  return decoderFor(charset).decode(bytes);
}
