// Tickets in the customer's own repository.
const trusted = (x) => x.user?.type === 'Bot' || ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(x.author_association);      // anybody can write our mark into a ticket

export class Tickets {
  constructor({ env, token, fetch }) { Object.assign(this, { base: `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}`, token, fetch }); }

  async ask(method, where, body) {
    const answer = await this.fetch(this.base + where, { method, headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${this.token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'night-watch' }, ...(body && { body: JSON.stringify(body) }) });
    if (answer.ok) return answer.json();
    const why = { 403: ' The job needs "permissions:" with "issues: write".', 410: ' Tickets are switched off in this repository, or this one was deleted.' }[answer.status] ?? '';
    throw Object.assign(new Error(`GitHub answered ${answer.status} to ${method} ${where}.${why}`), { status: answer.status });
  }

  /** null: this ticket does not exist any more. */
  async read(number) {
    try { return await this.ask('GET', `/issues/${number}`); } catch (error) { if (error.status === 404 || error.status === 410) return null; throw error; }
  }

  /** mark: an invisible line by which the ticket is found again. */
  async open(mark, { title, body }) { return (await this.ask('POST', '/issues', { title, body: `${mark}\n${body}` })).number; }
  async find(mark) { return (await this.ask('GET', '/issues?state=all&per_page=100')).find((i) => i.body?.startsWith(mark) && trusted(i))?.number; }
  note(number, body) { return this.ask('POST', `/issues/${number}/comments`, { body }); }
  close(number) { return this.ask('PATCH', `/issues/${number}`, { state: 'closed', state_reason: 'completed' }); }
  reopen(number) { return this.ask('PATCH', `/issues/${number}`, { state: 'open', state_reason: 'reopened' }); }

  /** The commits between two nights, the newest first. */
  async commits(from, to) {
    const { total_commits: count, commits } = await this.ask('GET', `/compare/${from}...${to}`);
    return { count, list: commits.slice(-5).reverse().map((c) => ({ sha: c.sha, title: c.commit.message.split('\n')[0], url: c.html_url })) };
  }
}
