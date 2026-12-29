// The model sends 0 to 999 when the user didn't ask about ages. Taken as they are, those would leave
// out everyone without a birth date.
export function toAgeCriteria(minAge?: number, maxAge?: number) {
  return {
    minAge: minAge !== undefined && minAge > 0 ? minAge : null,
    maxAge: maxAge !== undefined && maxAge > 0 && maxAge < 120 ? maxAge : null,
  };
}

export function formatAges({ minAge, maxAge }: ReturnType<typeof toAgeCriteria>) {
  if (minAge !== null && maxAge !== null) return `${minAge} to ${maxAge}`;
  if (minAge !== null) return `${minAge} and up`;
  return maxAge !== null ? `Up to ${maxAge}` : "All";
}
