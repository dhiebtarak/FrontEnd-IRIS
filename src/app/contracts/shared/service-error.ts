/** Supports both IRIS service errors and ASP.NET validation ProblemDetails. */
export function serviceErrorMessages(error: unknown, fallback: string): string[] {
  const record = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const body = record(record(error)['error']);
  const fields = body['errors'];
  const values = Array.isArray(fields)
    ? fields
    : Object.values(record(fields)).flatMap((value) => (Array.isArray(value) ? value : [value]));
  const details = values.filter((value): value is string => typeof value === 'string');
  const message =
    typeof body['message'] === 'string'
      ? body['message']
      : typeof body['title'] === 'string'
        ? body['title']
        : fallback;
  return [...new Set([message, ...details])];
}

export function serviceErrorMessage(error: unknown, fallback: string): string {
  return serviceErrorMessages(error, fallback).join(' ');
}
