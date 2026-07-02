#!/usr/bin/env node
const url = process.env.PAPERCLIP_API_URL;
const key = process.env.PAPERCLIP_API_KEY;
const agent = process.env.PAPERCLIP_AGENT_ID;
const company = process.env.PAPERCLIP_COMPANY_ID;

async function main() {
  const action = process.argv[2] || 'me';
  let path;
  let method = 'GET';
  let body = null;
  const headers = { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (process.env.PAPERCLIP_RUN_ID) headers['X-Paperclip-Run-Id'] = process.env.PAPERCLIP_RUN_ID;

  switch (action) {
    case 'me':
      path = `/api/agents/me`;
      break;
    case 'inbox':
      path = `/api/companies/${company}/issues?assigneeAgentId=${agent}&status=todo,in_progress,blocked`;
      break;
    case 'issue':
      path = `/api/issues/${process.argv[3]}`;
      break;
    case 'comments':
      path = `/api/issues/${process.argv[3]}/comments`;
      break;
    case 'checkout':
      path = `/api/issues/${process.argv[3]}/checkout`;
      method = 'POST';
      body = JSON.stringify({ agentId: agent, expectedStatuses: ['todo', 'backlog', 'blocked', 'in_progress'] });
      break;
    case 'patch':
      path = `/api/issues/${process.argv[3]}`;
      method = 'PATCH';
      body = process.argv[4];
      break;
    case 'comment':
      path = `/api/issues/${process.argv[3]}/comments`;
      method = 'POST';
      body = process.argv[4];
      break;
    case 'raw':
      path = process.argv[3];
      method = process.argv[4] || 'GET';
      body = process.argv[5] || null;
      break;
    default:
      console.error('Unknown action:', action);
      process.exit(2);
  }

  const res = await fetch(`${url}${path}`, { method, headers, body });
  const text = await res.text();
  console.log(`[${res.status}] ${method} ${path}`);
  console.log(text);
}

main().catch((e) => { console.error(e); process.exit(1); });
