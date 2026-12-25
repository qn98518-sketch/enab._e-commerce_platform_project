export function positiveInt(value, label, max) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max)
    throw new Error(`${label} must be an integer between 1 and ${max}`);
  return number;
}

export function localUrl(value) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password
  )
    throw new Error("Use a credential-free loopback URL for the local test");
  return url;
}

export function percentile(values, rank) {
  if (!values.length) return null;
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length * rank) - 1];
}
