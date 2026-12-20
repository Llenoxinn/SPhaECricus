// SPhaECricus checks per git hook. Each returns a list of { message, fix }.
// Git data and file contents are input only: never passed to a shell.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { checkSpec, parseSpec } from '../lib/spec.mjs';
import { PROOF_SUBJECT } from '../lib/proof.mjs';

const MB = 1024 * 1024;
// Windows and macOS file systems ignore letter case, so names and paths are compared in lower case.
const SPEC_PATH = /(^|\/)docs\/specs\/[^/]+\/spec\.md$/i;

const AGENT_NAMES = new Set(['agents.md', 'claude.md', 'gemini.md']);
const AGENT_DIRS = new Set(['.claude', '.agents', '.remember', '.cursor', '.codex', '.gemini']);
const ENV_OK = new Set(['.env.example', '.env.sample', '.env.template']);

// A name or host right before /home/ or /Users/ makes it part of a URL or a longer path, not a home folder.
const HOME_PATHS = [/\b[A-Za-z]:[\\/]Users[\\/][A-Za-z0-9._-]+/i, /(?<![\w.-])\/(?:Users|home)\/[A-Za-z0-9._-]+/];
const SECRETS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bghp_[A-Za-z0-9]{36}\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
];

// For text from a file or message that a refusal quotes back: never show a secret or user name.
const HIDE = [...HOME_PATHS, ...SECRETS.map(([, re]) => re)].map((re) => new RegExp(re.source, `${re.flags}g`));
const redact = (text) => HIDE.reduce((t, re) => t.replace(re, '<hidden>'), text);

function gitBuf(args) {
  return execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * MB });
}

const GITLINK = '160000';

// Every staged path except deletions, typechanges included, with its new mode and blob.
// Raw -z records are ":<old mode> <new mode> <old sha> <new sha> <status>\0<path>\0".
function stagedFiles() {
  const fields = gitBuf(['diff', '--cached', '--raw', '-z', '--no-abbrev', '--no-renames', '--diff-filter=d'])
    .toString('utf8')
    .split('\0');
  const files = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [, mode, , sha] = fields[i].split(' ');
    files.push({ path: fields[i + 1], mode, sha });
  }
  return files;
}

function agentFileReason(path) {
  path = path.toLowerCase();
  const parts = path.split('/');
  const base = parts[parts.length - 1];
  if (AGENT_NAMES.has(base) || path === 'docs/devlog.md' || path.endsWith('/docs/devlog.md')) return 'an agent file';
  if (parts.slice(0, -1).some((p) => AGENT_DIRS.has(p))) return 'inside an agent folder';
  if ((base === '.env' || base.startsWith('.env.')) && !ENV_OK.has(base)) return 'an env file';
  return null;
}

// All blobs from one git process, not one per file: "<sha> <type> <size>\n<bytes>\n" each.
function readBlobs(shas) {
  const blobs = new Map();
  if (!shas.length) return blobs;
  const out = execFileSync('git', ['cat-file', '--batch'], {
    input: `${shas.join('\n')}\n`,
    stdio: ['pipe', 'pipe', 'ignore'],
    maxBuffer: Infinity,
  });
  for (let pos = 0; pos < out.length; ) {
    const end = out.indexOf(10, pos);
    const [sha, type, size] = out.subarray(pos, end).toString('latin1').split(' ');
    if (type === 'missing') {
      pos = end + 1;
      continue;
    }
    blobs.set(sha, out.subarray(end + 1, end + 1 + Number(size)));
    pos = end + 1 + Number(size) + 1;
  }
  return blobs;
}

function preCommit() {
  const problems = [];
  const files = [];
  for (const file of stagedFiles()) {
    const reason = agentFileReason(file.path);
    if (reason) {
      problems.push({
        message: `${file.path} is ${reason} and must stay local`,
        fix: `git rm --cached "${file.path}", and ignore it in ~/.config/git/ignore or .git/info/exclude (not .gitignore).`,
      });
    } else if (file.mode !== GITLINK) {
      files.push(file); // a submodule (gitlink) is skipped: its commit is not in this repo
    }
  }
  const blobs = readBlobs(files.map((f) => f.sha));
  for (const { path, sha } of files) {
    const content = blobs.get(sha) ?? Buffer.alloc(0);
    if (SPEC_PATH.test(path)) {
      for (const p of checkSpec(content.toString('utf8')).problems) {
        problems.push({ message: `${path}:${p.line ?? 1}: ${redact(p.message)}`, fix: p.fix });
      }
    }
    const binary = content.subarray(0, 8000).includes(0);
    if (binary) {
      if (content.length > MB) {
        problems.push({
          message: `${path} is a binary over 1 MB`,
          fix: `git rm --cached "${path}", or ask the owner first and commit it on its own.`,
        });
      }
      continue;
    }
    content
      .toString('utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (HOME_PATHS.some((re) => re.test(line))) {
          problems.push({
            message: `${path}:${i + 1} has an absolute home folder path`,
            fix: 'write a repo-relative path or $HOME instead.',
          });
        }
        for (const [kind, re] of SECRETS) {
          if (re.test(line)) {
            problems.push({
              message: `${path}:${i + 1} looks like a ${kind} (value not shown)`,
              fix: 'remove it, rotate the secret if it was real, and load it from an untracked .env instead.',
            });
          }
        }
      });
  }
  return problems;
}

const SUBJECT = /^(feat|fix|docs|test|refactor|chore)(\([^()\s]+\))?!?: \S/;
const GIT_MADE = /^(Merge |Revert "|(fixup|squash|amend)! )/;
const AI_TRAILER = /^co-authored-by:.*\b(claude|anthropic|antigravity|gemini|copilot|cursor|codex|openai|chatgpt|gpt)\b/im;

function gitConfig(key) {
  try {
    return gitBuf(['config', '--get', key]).toString('utf8').trim();
  } catch {
    return '';
  }
}

// Comment lines start with core.commentString or core.commentChar (default #). With "auto"
// git picks one of these, so any of them may start a comment line.
function commentMarks() {
  const mark = gitConfig('core.commentString') || gitConfig('core.commentChar') || '#';
  return mark === 'auto' ? [...'#;@!$%^&|:'] : [mark];
}

// The message as git will store it: comment lines dropped, everything from the scissors line cut.
function readMessage(file) {
  const marks = commentMarks();
  const kept = [];
  for (const line of readFileSync(file, 'utf8').replace(/\r\n?/g, '\n').split('\n')) {
    if (marks.some((m) => line === `${m} ------------------------ >8 ------------------------`)) break;
    if (!marks.some((m) => line.startsWith(m))) kept.push(line);
  }
  return kept.join('\n').trim();
}

// A test(AC-n) commit on feat/<feature> must name a criterion in docs/specs/<feature>/spec.md.
// Skipped in repos without docs/specs/ and on branches not named feat/<feature>.
function proofAgainstSpec(id) {
  const top = gitBuf(['rev-parse', '--show-toplevel']).toString('utf8').trim();
  if (!existsSync(join(top, 'docs', 'specs'))) return [];
  let branch = '';
  try {
    branch = gitBuf(['symbolic-ref', '--short', 'HEAD']).toString('utf8').trim();
  } catch {
    return [];
  }
  const feature = branch.match(/^feat\/(.+)$/)?.[1];
  if (!feature) return [];
  const rel = `docs/specs/${feature}/spec.md`;
  const path = join(top, ...rel.split('/'));
  if (!existsSync(path)) {
    return [{ message: `${id} is claimed but ${rel} does not exist`, fix: `write and approve ${rel} first, or name the branch after its spec folder.` }];
  }
  const ids = parseSpec(readFileSync(path, 'utf8')).acs.map((a) => a.id);
  if (ids.includes(id)) return [];
  return [{ message: `${rel} has no ${id}`, fix: `use a criterion that exists (${ids.join(', ') || 'none yet'}), or add ${id} to the spec with approval first.` }];
}

function commitMsg({ args }) {
  const message = readMessage(args[0]);
  const subject = message.split('\n')[0];
  const problems = [];
  if (!GIT_MADE.test(subject) && !SUBJECT.test(subject)) {
    problems.push({
      message: `subject is not a Conventional Commit: "${redact(subject)}"`,
      fix: 'start it with feat:, fix:, docs:, test:, refactor: or chore:, with an optional (scope), e.g. "fix(auth): handle empty email".',
    });
  }
  const proofId = subject.match(PROOF_SUBJECT)?.[1];
  if (proofId) problems.push(...proofAgainstSpec(proofId));
  if (AI_TRAILER.test(message)) {
    problems.push({
      message: 'the message has a Co-Authored-By trailer for an AI tool',
      fix: 'delete that trailer line; commits carry no tool attribution.',
    });
  }
  return problems;
}

const isZero = (sha) => /^0+$/.test(sha);

// The remote's HEAD; for a push by URL, which has no remote name, origin's; else main.
function defaultBranch(remote) {
  for (const name of new Set([remote, 'origin'])) {
    try {
      const ref = gitBuf(['symbolic-ref', `refs/remotes/${name}/HEAD`]).toString('utf8').trim();
      return ref.slice(`refs/remotes/${name}/`.length);
    } catch {
      // no HEAD known for this remote
    }
  }
  return 'main';
}

function isAncestor(older, newer) {
  try {
    gitBuf(['merge-base', '--is-ancestor', older, newer]);
    return true;
  } catch {
    return false; // also when the remote commit is not in this clone
  }
}

// stdin holds one "<local ref> <local sha> <remote ref> <remote sha>" line per pushed ref.
function prePush({ args, input }) {
  const main = defaultBranch(args[0]);
  const problems = [];
  for (const line of input.split('\n').filter(Boolean)) {
    const [, localSha, remoteRef, remoteSha] = line.split(' ');
    if (!remoteRef.startsWith('refs/heads/') || isZero(remoteSha)) continue;
    const branch = remoteRef.slice('refs/heads/'.length);
    if (branch === main) {
      problems.push({
        message: `this pushes straight to the default branch "${main}"`,
        fix: 'push a <type>/<name> branch instead and open a pull request.',
      });
    } else if (!isZero(localSha) && !isAncestor(remoteSha, localSha)) {
      problems.push({
        message: `this push is not a fast-forward of "${branch}" and would overwrite commits on the remote`,
        fix: `git fetch, then merge the remote "${branch}" into yours and push without force.`,
      });
    }
  }
  return problems;
}

export const checks = {
  'pre-commit': preCommit,
  'commit-msg': commitMsg,
  'pre-push': prePush,
};
