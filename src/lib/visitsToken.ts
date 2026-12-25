// Anything else in the setting counts as not set.
export const readVisitsToken = (value?: string) =>
  value && /^[0-9a-f]{32}$/.test(value.trim()) ? value.trim() : null;
