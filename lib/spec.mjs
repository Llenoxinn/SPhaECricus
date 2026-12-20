// Parses a spec.md and returns the problems found. File text is data only:
// it is never passed to a shell or evaluated.

export function parseSpec(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const spec = { status: null, base: null, triggers: null, sections: new Map(), acs: [], lines };
  let section = null;
  lines.forEach((line, i) => {
    const n = i + 1;
    const header = line.match(/^(Status|Base|Triggers):\s*(.*?)\s*$/);
    if (header && !section) spec[header[1].toLowerCase()] = header[2];
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    if (h2) {
      section = h2[1].toLowerCase();
      spec.sections.set(section, n);
      return;
    }
    if (section === 'acceptance criteria' && /^- /.test(line)) {
      const m = line.match(/^- AC-(\d+): \S/);
      spec.acs.push({ id: m ? `AC-${m[1]}` : null, line: n, text: line });
    }
  });
  return spec;
}

export function checkSpec(text) {
  const spec = parseSpec(text);
  const problems = [];
  const approved = spec.status?.toLowerCase() === 'approved';

  if (approved) {
    spec.lines.forEach((line, i) => {
      if (/^\s*OPEN:/.test(line)) {
        problems.push({
          line: i + 1,
          message: 'an approved spec still has an open question',
          fix: 'answer the question in the spec, delete the OPEN: line, then re-run.',
        });
      }
    });
  }

  for (const name of REQUIRED_SECTIONS) {
    if (!spec.sections.has(name.toLowerCase())) {
      problems.push({ line: 1, message: `missing section "## ${name}"`, fix: `add a "## ${name}" section.` });
    }
  }

  if (approved && spec.acs.length === 0) {
    problems.push({
      line: spec.sections.get('acceptance criteria') ?? 1,
      message: 'the spec is approved but has no criteria',
      fix: 'add at least one "- AC-1: Given ..., when ..., then ..." line under "## Acceptance criteria".',
    });
  }

  const seen = new Map();
  for (const ac of spec.acs) {
    if (!ac.id) {
      problems.push({
        line: ac.line,
        message: `criterion line is not shaped "- AC-<number>: ...": ${ac.text}`,
        fix: 'start the line with "- AC-<number>: " or move it out of the bullet list.',
      });
    } else if (seen.has(ac.id)) {
      problems.push({
        line: ac.line,
        message: `${ac.id} is used twice (first on line ${seen.get(ac.id)})`,
        fix: 'give the criterion an unused number; never reuse a retired one.',
      });
    } else {
      seen.set(ac.id, ac.line);
    }
  }

  const triggers = (spec.triggers ?? 'none').trim().toLowerCase();
  if (triggers && triggers !== 'none' && !spec.sections.has('threat model')) {
    problems.push({
      line: spec.lines.findIndex((l) => l.startsWith('Triggers:')) + 1,
      message: `Triggers is "${spec.triggers}" but there is no "## Threat model" section`,
      fix: 'add a "## Threat model" section (protect, from whom, trust boundary), or set Triggers: none.',
    });
  }

  if (!approved && spec.acs.length > MAX_ACS) {
    problems.push({
      line: spec.sections.get('acceptance criteria'),
      message: `${spec.acs.length} criteria, more than ${MAX_ACS}`,
      fix: `split into two specs of at most ${MAX_ACS} criteria each.`,
    });
  }

  return { spec, problems };
}

export const MAX_ACS = 15;
const REQUIRED_SECTIONS = ['Goal', 'Acceptance criteria', 'Out of scope'];
