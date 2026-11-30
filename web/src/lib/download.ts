// Hands a downloaded blob to the browser as a file.
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked a second later: some WebKit versions abort a download whose URL is revoked at once.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
