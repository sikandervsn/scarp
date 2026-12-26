// The few things the add-on needs from GitHub: which commit is measured, and writing a comment.

/** Of people only the user name is stored, which is public anyway: no names and no mail addresses. */
const who = (name) => name && { committer: { username: name } };

/** What was measured: { sha, commit, pull }. `pull` is the number of the pull request, if it is one. */
export async function measured({ env, event, api, ref }) {
  const repository = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}`;
  if (!ref && event.head_commit) {
    const { id, message, timestamp, url, committer, author } = event.head_commit;
    return { sha: id, commit: { id, message, timestamp, url, ...who(committer?.username ?? author?.username) } };
  }
  if (!ref && event.pull_request) {
    const { number, title, head, html_url: url } = event.pull_request;
    return { sha: head.sha, pull: number, commit: { id: head.sha, message: title, timestamp: head.repo?.updated_at, url: `${url}/commits/${head.sha}`, ...who(event.pull_request.user?.login) } };
  }
  const sha = ref || env.GITHUB_SHA;
  const found = api && (await api('GET', `/commits/${encodeURIComponent(sha)}`, null, { may: true }));
  if (found?.sha) return { sha: found.sha, commit: { id: found.sha, message: found.commit.message, timestamp: found.commit.committer?.date, url: found.html_url, ...who((found.committer ?? found.author)?.login) } };
  return { sha, commit: { id: sha, message: '', url: `${repository}/commit/${sha}` } };
}

/** Talks to the web service of GitHub for this repository. */
export const talk = ({ env, token, fetch }) => async (method, where, body, { may } = {}) => {
  const url = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}${where}`;
  const answer = await fetch(url, { method, headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'scarp' }, ...(body && { body: JSON.stringify(body) }) });
  if (answer.ok) return answer.json();
  if (may) return null;
  const why = answer.status === 403 || answer.status === 404 ? ' The job may need "permissions:" with "contents: write" for comments on commits, or "pull-requests: write" for comments on pull requests.' : '';
  throw new Error(`GitHub answered ${answer.status} to ${method} ${where}.${why}`);
};

/** Anybody can write our sign into a comment. Only a program or somebody who may change the project counts as us. */
export const trusted = (x) => x.user?.type === 'Bot' || ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(x.author_association);

/** On a commit: a new comment. On a pull request: one comment that is kept up to date. `sign`: how our own comment is recognised. */
export async function tell(api, { sha, pull }, body, sign) {
  if (!pull) return api('POST', `/commits/${sha}/comments`, { body });
  const old = (await api('GET', `/issues/${pull}/comments?per_page=100`, null, { may: true })) ?? [], ours = Array.isArray(old) && old.find((c) => c.body?.startsWith(sign) && trusted(c));
  return ours ? api('PATCH', `/issues/comments/${ours.id}`, { body }) : api('POST', `/issues/${pull}/comments`, { body });
}
