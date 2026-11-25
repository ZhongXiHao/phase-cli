import { describe, expect, it } from 'vitest';
import BoxPlugin from '../../plugins/shape-box/src/index.js';
import TreeStarPlugin from '../../plugins/tree-star/src/index.js';
import { InMemoryFileSystem } from '../support/InMemoryFileSystem.js';
import { TestKernel } from '../support/TestKernel.js';

/** 两个互不感知的树标签并存：`(box)` 与 `modified-star`；拼接顺序 = 注册（装配）顺序。 */
function session(...plugins: Array<BoxPlugin | TreeStarPlugin>) {
  const { run } = TestKernel.session(new InMemoryFileSystem(), ...plugins);
  run('init 800 600');
  run('create box n1 120 100 160 60 "处理数据"');
  run('create line arrow1 280 130 520 130');
  run('group flowchart n1 arrow1');
  run('save a.svg');
  run('set n1 fill #f5a623');
  return run('tree');
}

describe('box type label and modified-star together', () => {
  it('both labels on their own lines; on a shared line in registration order (box first, star last)', () => {
    expect(session(new BoxPlugin(), new TreeStarPlugin())).toEqual([
      'svg (800x600) *',
      '└── g#flowchart',
      '    ├── g#n1 (box)',
      '    │   ├── rect#n1-rect   x=120 y=100 w=160 h=60 fill=#f5a623 *',
      '    │   └── text#n1-label  (140,135) "处理数据"',
      '    └── line#arrow1        (280,130) -> (520,130)',
    ]);
  });

  it('a box line carries both labels when the box itself is new', () => {
    const { run } = TestKernel.session(new InMemoryFileSystem(), new BoxPlugin(), new TreeStarPlugin());
    run('init 10 10');
    run('create box n1 0 0 4 4 "a"');
    expect(run('tree')[1]).toBe('└── g#n1 (box) *');
  });

  it('installing them the other way round swaps the order; neither plugin changes', () => {
    const { run } = TestKernel.session(new InMemoryFileSystem(), new TreeStarPlugin(), new BoxPlugin());
    run('init 10 10');
    run('create box n1 0 0 4 4 "a"');
    expect(run('tree')[1]).toBe('└── g#n1 * (box)');
  });
});
