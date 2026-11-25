import { beforeEach, describe, expect, it } from 'vitest';
import { FakeBoxPlugin } from '../../../tests/support/FakeBoxPlugin.js';
import { InMemoryFileSystem } from '../../../tests/support/InMemoryFileSystem.js';
import { TestKernel } from '../../../tests/support/TestKernel.js';
import StatsPlugin from '../src/index.js';

let run: (line: string) => string[];

beforeEach(() => {
  ({ run } = TestKernel.session(new InMemoryFileSystem(), new StatsPlugin(), new FakeBoxPlugin()));
});

describe('stats', () => {
  it('an empty document', () => {
    run('init');
    expect(run('stats')).toEqual(['(total 0, containers 0)']);
  });

  it('counts leaves by type in first-seen depth-first order; g counts only as a container', () => {
    run('init');
    run('create text t1 0 0 "a"');
    run('create g g1');
    run('create rect r1 0 0 1 1 in g1');
    run('create g g2 in g1');
    run('create circle c1 0 0 1 in g2');
    run('create rect r2 0 0 1 1');
    run('create text t2 0 0 "b"');
    run('create rect r3 0 0 1 1 in g2');
    expect(run('stats')).toEqual(['text: 2  rect: 3  circle: 1  (total 6, containers 2)']);
  });

  it('follows the current child order after z-order changes', () => {
    run('init');
    run('create rect r 0 0 1 1');
    run('create circle c 0 0 1');
    expect(run('stats')).toEqual(['rect: 1  circle: 1  (total 2, containers 0)']);
    run('front r');
    expect(run('stats')).toEqual(['circle: 1  rect: 1  (total 2, containers 0)']);
  });

  it('a composite shape counts as a container and its parts count as leaves (no knowledge of the type needed)', () => {
    run('init');
    run('create fbox n1 0 0 10 10 "a"');
    run('create circle dot 0 0 1 in n1');
    expect(run('stats')).toEqual(['rect: 1  text: 1  circle: 1  (total 3, containers 1)']);
  });

  it('is read-only: it does not enter the undo stack', () => {
    run('init');
    run('create rect r 0 0 1 1');
    run('stats');
    expect(run('undo')).toEqual(['rect#r removed']);
    expect(run('undo')).toEqual(['error: nothing to undo']);
  });

  it('needs a document and takes no arguments', () => {
    expect(run('stats')).toEqual(["error: no document. use 'init' or 'read' first"]);
    run('init');
    expect(run('stats x')).toEqual(['error: usage: stats']);
  });

  it('is listed in help when loaded; unknown when not loaded', () => {
    expect(run('help').at(-1)).toMatch(/^ {2}stats +count leaf shapes by type, and containers$/);
    const plain = TestKernel.session(new InMemoryFileSystem());
    expect(plain.run('stats')).toEqual(["error: unknown command: stats (type 'help' for commands)"]);
  });
});
