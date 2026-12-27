#!/usr/bin/env python3
"""AUROR's releases, run by .github/workflows/auror.yml.

  scripts/auror-release.py sync      merge Glasshouse's latest release into
                                     the checked-out main, or open a pull
                                     request for it when it does not merge clean
  scripts/auror-release.py version   set TVWEB_VERSION to the next AUROR
                                     version, when the server changed since the
                                     last AUROR release
  scripts/auror-release.py notes     write the release notes to dist/notes.md
  scripts/auror-release.py checks-failed
                                     open a pull request for a Glasshouse
                                     release that merged clean but failed the
                                     release checks

AUROR versions keep Glasshouse's major and minor and count AUROR's builds in
the patch from 101: 0.122.101, 0.122.102, then 0.123.101 once Glasshouse's
0.123 is merged. They stay three numbers, as a webOS package needs, and never
meet a Glasshouse version, whose patch is small.

Each command prints key=value lines for the workflow's outputs.
"""
import json
import os
from collections import OrderedDict
import re
import subprocess
import sys

UPSTREAM = 'rorygallagher2024/glasshouse'
# Another for test/test-auror-release.js.
UPSTREAM_URL = os.environ.get('AUROR_UPSTREAM_URL') or 'https://github.com/%s.git' % UPSTREAM
SYNC_BRANCH = 'sync/glasshouse-'
# Conflicts a run resolves itself: AUROR's own README, and the translations
# key by key. The rest are merged by hand.
OURS = ('README.md',)
STRINGS = re.compile(r'^server/assets/i18n/[a-z-]+\.json$')
TVWEB = 'server/tvweb.js'
VERSION_LINE = re.compile(r"^var TVWEB_VERSION = '([^']+)';$", re.M)
FIRST_BUILD = 101
# What a release puts on the TV: the server, and what else builds its package.
RELEASED = ('server', 'hbc', 'native')


def sh(*cmd):
    r = subprocess.run(cmd, text=True, capture_output=True)
    if r.returncode:
        sys.exit('%s failed:\n%s%s' % (' '.join(cmd), r.stdout, r.stderr))
    return r.stdout.strip()


def ok(*cmd):
    return subprocess.run(cmd, capture_output=True).returncode == 0


def out(**kv):
    for k, v in kv.items():
        print('%s=%s' % (k, v))


def parse(v):
    m = re.match(r'^v?(\d+)\.(\d+)\.(\d+)$', v or '')
    return tuple(int(x) for x in m.groups()) if m else None


def code_version():
    m = VERSION_LINE.search(open(TVWEB, encoding='utf-8').read())
    return m.group(1)


def set_code_version(v):
    src = open(TVWEB, encoding='utf-8').read()
    open(TVWEB, 'w', encoding='utf-8').write(VERSION_LINE.sub("var TVWEB_VERSION = '%s';" % v, src, count=1))


def auror_tags():
    """AUROR's own release tags here, newest first."""
    tags = [t for t in sh('git', 'tag', '-l', 'v*').split() if parse(t) and parse(t)[2] >= FIRST_BUILD]
    return sorted(tags, key=parse, reverse=True)


def latest_upstream():
    # A given tag instead, for a run by hand and test/test-auror-release.js.
    return os.environ.get('AUROR_GLASSHOUSE_TAG') or \
        json.loads(sh('gh', 'api', 'repos/%s/releases/latest' % UPSTREAM))['tag_name']


def resolve_version_conflicts(path):
    """Takes Glasshouse's side of conflicts that are only the version line; False if any other is left."""
    lines = open(path, encoding='utf-8').read().split('\n')
    res, i = [], 0
    while i < len(lines):
        if not lines[i].startswith('<<<<<<< '):
            res.append(lines[i])
            i += 1
            continue
        ours, theirs, j = [], [], i + 1
        while not lines[j].startswith('======='):
            ours.append(lines[j])
            j += 1
        j += 1
        while not lines[j].startswith('>>>>>>> '):
            theirs.append(lines[j])
            j += 1
        only_version = (len(ours) == 1 and len(theirs) == 1 and
                        VERSION_LINE.match(ours[0]) and VERSION_LINE.match(theirs[0]))
        if not only_version:
            return False
        res.extend(theirs)
        i = j + 1
    open(path, 'w', encoding='utf-8').write('\n'.join(res))
    return True


def stage(path, n):
    """A conflicted file's base (1), ours (2) or theirs (3), as ordered JSON; None where that side has none."""
    r = subprocess.run(['git', 'show', ':%d:%s' % (n, path)], capture_output=True, text=True)
    return json.loads(r.stdout, object_pairs_hook=OrderedDict) if r.returncode == 0 else None


def merge_strings(path):
    """A translations file merged key by key; False when a key changed on both sides another way."""
    base, ours, theirs = stage(path, 1) or OrderedDict(), stage(path, 2), stage(path, 3)
    if ours is None or theirs is None:
        return False
    # Glasshouse's order, with AUROR's own keys after the key they follow in AUROR's.
    order, mine = list(theirs), list(ours)
    # One Glasshouse dropped goes too, unless AUROR had changed it.
    for i, k in enumerate(mine):
        if k in theirs or (k in base and ours[k] == base[k]):
            continue
        prev = next((mine[j] for j in range(i - 1, -1, -1) if mine[j] in order), None)
        order.insert(order.index(prev) + 1 if prev else 0, k)
    merged = OrderedDict()
    for k in order:
        b, o, t = base.get(k), ours.get(k), theirs.get(k)
        if o == t or t == b:
            v = o
        elif o == b:
            v = t
        elif o and t and o.get('from') == t.get('from'):
            v = o                         # one English, AUROR's translation of it
        elif o and t and b and o.get('from') == b.get('from'):
            v = t                         # the English changed upstream: its translation
        elif o and t is None:
            v = o                         # changed by AUROR, dropped by Glasshouse
        else:
            return False
        if v is not None:
            merged[k] = v
    with open(path, 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(' %s: %s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False))
                                    for k, v in merged.items()) + '\n}\n')
    return True


def resolve(conflicted):
    """Resolves the conflicts a run can; the files left for a hand merge."""
    left = []
    for f in conflicted:
        if f == TVWEB and resolve_version_conflicts(TVWEB):
            pass
        elif f in OURS:
            sh('git', 'checkout', '--ours', '--', f)
        elif STRINGS.match(f) and merge_strings(f):
            pass
        else:
            left.append(f)
            continue
        sh('git', 'add', '--', f)
    return left


def sync_prs():
    """The sync pull requests, open or not: [{number, headRefName, state, mergedAt}]."""
    prs = json.loads(sh('gh', 'pr', 'list', '--state', 'all', '--limit', '100',
                        '--json', 'number,headRefName,state,mergedAt') or '[]')
    return [p for p in prs if p['headRefName'].startswith(SYNC_BRANCH)]


def close_superseded(tag):
    """Sync pull requests for an older Glasshouse release: the newer one has them."""
    new = parse(tag)
    for p in sync_prs():
        old = parse(p['headRefName'][len(SYNC_BRANCH):])
        if p['state'] != 'OPEN' or not old or not new or old >= new:
            continue
        sh('gh', 'pr', 'close', str(p['number']), '--comment', 'Superseded by Glasshouse %s.' % tag)
        ok('git', 'push', 'origin', '--delete', p['headRefName'])


def sync():
    tag = latest_upstream()
    sh('git', 'fetch', '--no-tags', UPSTREAM_URL, 'refs/tags/%s:refs/glasshouse/%s' % (tag, tag))
    ref = 'refs/glasshouse/' + tag
    close_superseded(tag)
    if ok('git', 'merge-base', '--is-ancestor', ref, 'HEAD'):
        return out(sync='current', glasshouse=tag)
    merged = ok('git', 'merge', '--no-ff', '--no-edit', '-m', 'Merge Glasshouse %s' % tag, ref)
    if not merged:
        left = resolve(sh('git', 'diff', '--name-only', '--diff-filter=U').split())
        if left:
            sh('git', 'merge', '--abort')
            return out(sync=open_sync_pr(tag, ref, conflict_body(tag, left)), glasshouse=tag)
        sh('git', 'commit', '--no-edit')
    out(sync='merged', glasshouse=tag)


def conflict_body(tag, files):
    return ('Glasshouse %s does not merge into main on its own: these files changed on both sides.\n\n%s\n\n'
            'Merge it by hand into main, keeping AUROR\'s changes. Once main has it, the next run publishes '
            'an AUROR release.' % (tag, '\n'.join('- `%s`' % f for f in files)))


def open_sync_pr(tag, ref, body):
    """A pull request from sync/glasshouse-<tag> at ref: 'conflict', or 'closed' when one was closed unmerged."""
    branch = SYNC_BRANCH + tag
    prs = [p for p in sync_prs() if p['headRefName'] == branch]
    # Closed without merging, by someone who chose to: not opened again.
    if any(p['state'] == 'CLOSED' and not p['mergedAt'] for p in prs) and not any(p['state'] == 'OPEN' for p in prs):
        print('the pull request for Glasshouse %s was closed unmerged: not opened again' % tag, file=sys.stderr)
        return 'closed'
    # A branch already there may carry the merge done by hand: left as it is.
    if not sh('git', 'ls-remote', 'origin', 'refs/heads/' + branch):
        sh('git', 'push', 'origin', '%s:refs/heads/%s' % (ref, branch))
    if not any(p['state'] == 'OPEN' for p in prs):
        sh('gh', 'pr', 'create', '--base', 'main', '--head', branch, '--title', 'Merge Glasshouse %s' % tag, '--body', body)
    return 'conflict'


def checks_failed():
    """Glasshouse merged clean, but a check failed: the merge goes up for a hand fix."""
    tag = os.environ['GLASSHOUSE_TAG']
    run = '%s/%s/actions/runs/%s' % (os.environ.get('GITHUB_SERVER_URL', 'https://github.com'),
                                     os.environ.get('GITHUB_REPOSITORY', ''), os.environ.get('GITHUB_RUN_ID', ''))
    body = ('Glasshouse %s merges into main, but the release checks failed on the merge: %s\n\n'
            'Fix it on this branch and merge it into main; the next run publishes an AUROR release.' % (tag, run))
    open_sync_pr(tag, 'HEAD', body)


def next_version(code, last):
    c = parse(code)
    if not last:
        return code if c[2] >= FIRST_BUILD else '%d.%d.%d' % (c[0], c[1], FIRST_BUILD)
    l = parse(last)
    if c[2] >= FIRST_BUILD and c > l:
        return code                      # set by hand in a pull request
    if c[:2] > l[:2]:
        return '%d.%d.%d' % (c[0], c[1], FIRST_BUILD)
    return '%d.%d.%d' % (l[0], l[1], l[2] + 1)


def version():
    tags = auror_tags()
    last = tags[0] if tags else None
    if last and ok('git', 'diff', '--quiet', last, 'HEAD', '--', *RELEASED):
        return out(release='none', version=last.lstrip('v'))
    nxt = next_version(code_version(), last.lstrip('v') if last else None)
    if nxt != code_version():
        set_code_version(nxt)
        sh('git', 'commit', '-q', '-m', 'AUROR v%s' % nxt, '--', TVWEB)
    out(release='yes', version=nxt)


def merged_upstream(prev):
    """The newest Glasshouse release main has and AUROR's release `prev` did not, or None."""
    sh('git', 'fetch', '-q', '--no-tags', UPSTREAM_URL, 'refs/tags/v*:refs/glasshouse/v*')
    since = ['--no-merged', prev] if prev else []
    refs = sh('git', 'for-each-ref', '--format=%(refname:lstrip=2)', '--merged', 'HEAD', *since, 'refs/glasshouse/')
    return max((r for r in refs.split() if parse(r)), key=parse, default=None)


def upstream_summary(tag):
    """What a Glasshouse release's notes say above "## Details"; '' where GitHub does not answer."""
    r = subprocess.run(['gh', 'api', 'repos/%s/releases/tags/%s' % (UPSTREAM, tag), '--jq', '.body'],
                       capture_output=True, text=True)
    m = re.search(r'^##[ \t]+Details[ \t]*$', r.stdout, re.M) if r.returncode == 0 else None
    return r.stdout[:m.start()].strip() if m else ''


def notes():
    """A summary for people on the sofa above "## Details", which the TV's updater shows."""
    ver = code_version()
    tags = auror_tags()
    prev = next((t for t in tags if t.lstrip('v') != ver), None)
    rng = '%s..HEAD' % prev if prev else 'HEAD'
    # Glasshouse's own commits are its release's to describe, not AUROR's.
    glasshouse = merged_upstream(prev)
    subjects = [s for s in sh('git', 'log', '--no-merges', '--format=%s', rng, '--not', '--glob=refs/glasshouse/*',
                              '--', *RELEASED).split('\n')
                if s and not s.startswith('AUROR v')]
    summary = []
    if glasshouse:
        summary.append('Glasshouse %s, with AUROR on top.' % glasshouse)
        said = upstream_summary(glasshouse)
        if said:
            summary.append(said)
    if subjects and not glasshouse:
        summary.append('AUROR: ' + '; '.join(subjects[:3]) + ('; and more.' if len(subjects) > 3 else '.'))
    elif subjects:
        summary.append('Also from AUROR: ' + '; '.join(subjects[:3]) + '.')
    if not summary:
        summary.append('AUROR v%s.' % ver)
    details = ['## Details', '']
    details += ['- %s' % s for s in subjects] or ['- Glasshouse merged; no AUROR change.']
    os.makedirs('dist', exist_ok=True)
    with open('dist/notes.md', 'w', encoding='utf-8') as f:
        f.write('\n\n'.join(summary) + '\n\n' + '\n'.join(details) + '\n')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd not in ('sync', 'version', 'notes', 'checks-failed'):
        sys.exit(__doc__)
    {'sync': sync, 'version': version, 'notes': notes, 'checks-failed': checks_failed}[cmd]()
