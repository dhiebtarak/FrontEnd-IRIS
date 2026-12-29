/** Extract only public API validation messages, including ASP.NET field-error dictionaries. */
export function serviceErrorMessages(
  error: unknown,
  fallback = 'The request failed. Your entered information is preserved.',
): string[] {
  const response = error as {
    status?: number;
    error?: { message?: string; title?: string; errors?: unknown };
  };
  const flatten = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : Array.isArray(value)
        ? value.flatMap(flatten)
        : value && typeof value === 'object'
          ? Object.values(value).flatMap(flatten)
          : [];
  return [
    ...new Set(
      [
        response?.error?.message || response?.error?.title || fallback,
        ...flatten(response?.error?.errors),
        ...(response?.status === 409
          ? ['Reload the contract before retrying a conflicting update.']
          : []),
      ].filter(Boolean),
    ),
  ];
}

export function serviceErrorMessage(error: unknown, fallback: string): string {
  return serviceErrorMessages(error, fallback).join(' ');
}
