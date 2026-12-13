// Which way the "mirror panel" turns when the page changes: forward goes deeper into the site
// (Home -> Reflect -> a lecturer), back goes the other way. Used by the click handler and the template.
export function rank(path: string): number {
  if (path === '/') return 0;
  if (path.startsWith('/lecturers/')) return 2;
  return 1; // Reflect, About, Login...
}

export function directionFor(from: string, to: string): 'forward' | 'back' {
  return rank(to) >= rank(from) ? 'forward' : 'back';
}
