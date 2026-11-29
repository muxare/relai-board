import allowlist from '../../nightshift/repos.json';

// Annotated because an empty list, which is valid, would be inferred as never[].
const repos: { name: string; maxIssuesPerNight: number }[] = allowlist.repos;

/** The repos the night shift may work in, fixed when the app is built. */
export const allowlistedRepos: string[] = repos.map((r) => r.name);

/** How many issues the night shift takes in one night across all repos. */
export const allowlistCapacity: number = repos.reduce(
  (sum, r) => sum + r.maxIssuesPerNight,
  0,
);
