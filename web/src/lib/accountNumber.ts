// "•••• 1234": enough to tell accounts apart without showing the full number.
export function maskAccountNumber(accountNumber: string): string {
  return `•••• ${accountNumber.slice(-4)}`;
}
