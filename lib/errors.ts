export type ConvertErrorKind =
  | "invalid_url"
  | "unreachable"
  | "extraction_failed";

export class ConvertError extends Error {
  readonly kind: ConvertErrorKind;

  constructor(kind: ConvertErrorKind, message?: string) {
    super(message ?? kind);
    this.name = "ConvertError";
    this.kind = kind;
  }
}
