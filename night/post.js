// Asks our service. Whatever happens to it, your job goes on.
const HOME = 'https://driftsure.pages.dev', PATIENCE = 40_000, TRIES = 3;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** way: for example /v1/speed. what: what cannot be judged otherwise. good: is this an answer? */
export function post({ env, fetch, way, what, good }) {
  const home = (env.INPUT_SERVICE || HOME).replace(/\/$/, ''); let pass;

  /** GitHub's signed note about which repository this is. */
  async function ask() {
    const [url, token] = [env.ACTIONS_ID_TOKEN_REQUEST_URL, env.ACTIONS_ID_TOKEN_REQUEST_TOKEN];
    if (!url || !token) throw Object.assign(new Error(`This job may not say who it is, so nobody could judge ${what}. Add "id-token: write" to its "permissions:". Pull requests from forks never have this right; they are looked at after merging.`), { final: true });
    const answer = await fetch(`${url}&audience=${encodeURIComponent(home)}`, { headers: { authorization: `bearer ${token}` }, signal: AbortSignal.timeout(PATIENCE) });
    if (!answer.ok) throw new Error(`GitHub did not hand out a pass (${answer.status}).`);
    return (await answer.json()).value;
  }
  return async (body) => {
    for (let i = 1; ; i++) {
      try {
        const answer = await fetch(home + way, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await (pass ??= ask())}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(PATIENCE) });
        const said = await answer.json().catch(() => ({}));
        if (answer.ok && good(said)) return said;
        throw Object.assign(new Error(said.error ?? `The service answered ${answer.status}.`), { final: answer.status >= 400 && answer.status < 500 && answer.status !== 429 });
      } catch (error) {
        if (error.final || i === TRIES) throw error;
        pass = undefined; await wait(+(env.SERVICE_PAUSE ?? 2000) * i);
      }
    }
  };
}
/** Why there is no answer, in one line. */
export const reason = (error, what) => (error.name === 'TimeoutError' || error instanceof TypeError ? `The service that judges ${what} cannot be reached.` : error.message).replace(/[\r\n]+/g, ' ');
