// Sends the browser to another site. Kept apart so tests can replace it.
export function leaveSite(address: string): void {
  window.location.assign(address);
}
