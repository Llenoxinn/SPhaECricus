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
  const approved = spec.status === 'approved';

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
