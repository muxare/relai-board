import allowlist from '../../nightshift/repos.json';

// Annotated because an empty list, which is valid, would be inferred as never[].
const repos: { name: string }[] = allowlist.repos;

/** The repos the night shift may work in, fixed when the app is built. */
export const allowlistedRepos: string[] = repos.map((r) => r.name);
