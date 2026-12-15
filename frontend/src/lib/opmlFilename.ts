const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Feed backup file name, e.g. "komorebi-15-Dec-26.opml" (local date). */
export function opmlFilename(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const year = String(date.getFullYear() % 100).padStart(2, '0');
  return `komorebi-${day}-${MONTHS[date.getMonth()]}-${year}.opml`;
}
