/**
 * Global setup: request every route once so the development servers compile them before the
 * journeys start (a first compile can take longer than a test's patience).
 */
const routes = [
  'http://localhost:3000/login',
  'http://localhost:3000/',
  'http://localhost:3000/platform',
  'http://localhost:3000/platform/audit',
  'http://localhost:3000/i/greenfield',
  'http://localhost:3000/i/greenfield/people',
  'http://localhost:3000/design-system',
  'http://localhost:3001/login',
  'http://localhost:3001/',
  'http://localhost:3001/i/greenfield',
  'http://localhost:3001/i/greenfield/results',
  'http://localhost:3001/design-system',
  'http://localhost:3002/',
  'http://localhost:3002/design-system',
  'http://localhost:3002/design-system/player',
];

export default async function warmUp() {
  for (const url of routes) {
    const response = await fetch(url);
    if (!response.ok && response.status !== 404) {
      throw new Error(`Warm-up request to ${url} failed with ${response.status}`);
    }
  }
}
