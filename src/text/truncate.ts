export function truncate(
  input: string,
  maxLength: number,
  options?: { ellipsis?: string },
): string {
  const ellipsis = options?.ellipsis ?? '...';
  const ellipsisLength = Array.from(ellipsis).length;
  if (!Number.isInteger(maxLength) || maxLength <= 0 || maxLength < ellipsisLength) {
    throw new RangeError(
      `maxLength must be a positive integer of at least ${ellipsisLength}`,
    );
  }

  const chars = Array.from(input);
  if (chars.length <= maxLength) {
    return input;
  }

  const budget = maxLength - ellipsisLength;
  for (let i = budget; i > 0; i--) {
    if (/\s/u.test(chars[i] ?? '')) {
      const prefix = chars.slice(0, i).join('').trimEnd();
      if (prefix !== '') {
        return prefix + ellipsis;
      }
      break;
    }
  }
  return chars.slice(0, budget).join('') + ellipsis;
}
