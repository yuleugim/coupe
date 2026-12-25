// What Coupe notes about an error, in the browser and in the Worker. Messages can
// quote what someone typed or saved, so they are never kept as they are: known ones
// are replaced by a text from this list, and others are left out. The place in the
// code is enough to find those.
const knownReasons: [RegExp, string][] = [
  [/^Cannot (read|set) propert|^can't access property|is (null|undefined)$|(null|undefined) is not an object/, "Used a property of null or undefined"],
  [/is not a function/, "Called something that is not a function"],
  [/is not defined$|^Can't find variable/, "Used a name that is not defined"],
  [/before initialization|uninitialized variable/, "Used a variable before it was set"],
  [/is not iterable/, "Went through something that is not a list"],
  [/Maximum call stack|too much recursion/, "Called itself too often"],
  [/Invalid time value|invalid date/i, "Invalid date"],
  [/JSON/, "Invalid JSON"],
  [/quota/i, "Storage is full"],
  [/'(removeChild|insertBefore)' on 'Node'|Node\.(removeChild|insertBefore)|object can not be found here/, "Something else changed the page, such as a translator"],
];
const reactError = /Minified React error #(\d{1,4})/;
const errorNames = [
  "Error",
  "TypeError",
  "ReferenceError",
  "RangeError",
  "SyntaxError",
  "AggregateError",
  "NotFoundError",
  "QuotaExceededError",
  "SecurityError",
  "InvalidStateError",
  "NotAllowedError",
];
// Enough to get past the frames of React and the router.
const maxPlaces = 10;

export interface ErrorDetails {
  error: string;
  reason?: string;
  // Such as "index-B8IFTi1M.js:12:3456", the innermost first.
  places: string[];
}

function findReason(message: string): string | undefined {
  const react = reactError.exec(message);
  if (react) return `React error #${react[1]}`;
  return knownReasons.find(([pattern]) => pattern.test(message))?.[1];
}

export const isErrorName = (value: unknown) => errorNames.includes(value as string);
export const isReason = (value: unknown) =>
  typeof value === "string" &&
  (/^React error #\d{1,4}$/.test(value) || knownReasons.some(([, reason]) => reason === value));
export const isPlace = (value: unknown) =>
  typeof value === "string" && /^[\w-]{1,60}\.js:\d{1,7}:\d{1,7}$/.test(value);
export const isPlaces = (value: unknown) =>
  Array.isArray(value) && value.length > 0 && value.length <= maxPlaces && value.every(isPlace);

// Only files whose address starts with `folder` count, when it is given.
export function describeError(cause: unknown, folder = ""): ErrorDetails {
  if (!(cause instanceof Error)) return { error: "Error", places: [] };
  const places = [...(cause.stack ?? "").matchAll(/([^\s(@]*?)([\w-]+\.js:\d+:\d+)/g)]
    .filter(([, address]) => address.startsWith(folder))
    .map(([, , place]) => place)
    .filter(isPlace);
  const reason = findReason(cause.message);
  return {
    error: isErrorName(cause.name) ? cause.name : "Error",
    ...(reason && { reason }),
    places: places.slice(0, maxPlaces),
  };
}
