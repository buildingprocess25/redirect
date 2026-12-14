/** Galat yang boleh dikirim ke browser apa adanya (pengganti AuthError di API SPARTA). */
export class HandbookError extends Error {
  readonly statusCode: number
  readonly code: string

  constructor(message: string, statusCode: number, code: string) {
    super(message)
    this.name = "HandbookError"
    this.statusCode = statusCode
    this.code = code
  }
}
