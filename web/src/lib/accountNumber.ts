// "•••• 1234": enough to tell accounts apart without showing the full number.
export function maskAccountNumber(accountNumber: string): string {
  return `•••• ${accountNumber.slice(-4)}`;
}

// "1000 2000 3000 4821": groups of four are easier to read aloud and compare.
export function groupAccountNumber(accountNumber: string): string {
  return accountNumber.replace(/(.{4})(?=.)/g, '$1 ');
}

// Same rule as the API: 16 digits, no leading zero, Luhn check digit last.
export function isValidAccountNumber(accountNumber: string): boolean {
  if (!/^[1-9]\d{15}$/.test(accountNumber)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    // From the right of the payload, every second digit (starting with the last one) is doubled.
    let d = Number(accountNumber[14 - i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(accountNumber[15]);
}
