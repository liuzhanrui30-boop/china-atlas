// Catch likely private keys and long payment numbers before optional online requests.
// This is a best-effort reminder, never proof that text is safe to send.
export function looksPrivate(text:string){
  return /(?:\bsk-[\da-z_-]{15,}|[a-f\d]{64}|(?:\d[ -]?){13,19}|\b[A-Z]{1,2}\d{7,9}\b|[\u0000-\u0008\u000B\u000C\u000E-\u001F])/i.test(text.normalize('NFKC'));
}
