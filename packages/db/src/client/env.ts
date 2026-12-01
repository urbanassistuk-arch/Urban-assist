export { authCookieName, readPublicEnv } from '../env';
// readServerEnv lives in ../server-env (server-only guarded) — do not
// re-export it here; ./browser imports this module from client components.
