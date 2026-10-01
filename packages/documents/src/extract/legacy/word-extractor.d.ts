/** The part of `word-extractor` (MIT, no bundled types) the DOC extractor calls. */
declare module 'word-extractor' {
  interface TextOptions {
    /** Replaces curly quotes and similar with ASCII; the default is true. */
    readonly filterUnicode?: boolean;
  }

  interface TextboxOptions extends TextOptions {
    readonly includeBody?: boolean;
    readonly includeHeadersAndFooters?: boolean;
  }

  interface WordDocument {
    getBody(options?: TextOptions): string;
    getFootnotes(options?: TextOptions): string;
    getEndnotes(options?: TextOptions): string;
    getTextboxes(options?: TextboxOptions): string;
  }

  class WordExtractor {
    /** Always given a Buffer: a string is read as a file path. */
    extract(source: Buffer): Promise<WordDocument>;
  }

  export = WordExtractor;
}
