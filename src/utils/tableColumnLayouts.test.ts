import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TABLE_COLUMN_ORDERS,
  normalizeTableLayout,
  getVisibleColumnIds,
  toggleColumnVisibility,
  reorderColumnIds,
  showAllColumnsLayout,
  normalizeAllTableLayouts,
  resolveTableLayout,
} from './tableColumnLayouts';

test('normalizeTableLayout fills missing defaults and deduplicates ids', () => {
  const defaultOrder = ['a', 'b', 'c', 'd'];
  const normalized = normalizeTableLayout(
    { order: ['c', 'c', 'invalid', 'a'], hidden: ['b', 'invalid', 'b'] },
    defaultOrder
  );

  assert.deepEqual(normalized.order, ['c', 'a', 'b', 'd']);
  assert.deepEqual(normalized.hidden, ['b']);
});

test('normalizeTableLayout supports legacy array format and guarantees at least one visible column', () => {
  const defaultOrder = ['a', 'b', 'c'];
  const legacy = normalizeTableLayout(['b', 'a'], defaultOrder);
  assert.deepEqual(legacy.order, ['b', 'a', 'c']);
  assert.deepEqual(legacy.hidden, []);

  const allHidden = normalizeTableLayout(
    { order: ['a', 'b', 'c'], hidden: ['a', 'b', 'c'] },
    defaultOrder
  );
  const visible = getVisibleColumnIds(allHidden, defaultOrder);
  assert.equal(visible.length, 1);
  assert.equal(visible[0], 'a');
});

test('toggleColumnVisibility hides and shows columns while preventing zero visible columns', () => {
  const defaultOrder = ['col1', 'col2', 'col3'];
  let layout = normalizeTableLayout(null, defaultOrder);

  layout = toggleColumnVisibility(layout, 'col2', defaultOrder);
  assert.deepEqual(getVisibleColumnIds(layout, defaultOrder), ['col1', 'col3']);

  layout = toggleColumnVisibility(layout, 'col1', defaultOrder);
  assert.deepEqual(getVisibleColumnIds(layout, defaultOrder), ['col3']);

  // Attempting to hide the last remaining column ('col3') is blocked
  layout = toggleColumnVisibility(layout, 'col3', defaultOrder);
  assert.deepEqual(getVisibleColumnIds(layout, defaultOrder), ['col3']);

  // Unhiding restores col2
  layout = toggleColumnVisibility(layout, 'col2', defaultOrder);
  assert.deepEqual(getVisibleColumnIds(layout, defaultOrder), ['col2', 'col3']);
});

test('reorderColumnIds preserves hidden flags across reordering and showAll clears hidden list', () => {
  const defaultOrder = ['a', 'b', 'c'];
  let layout = normalizeTableLayout({ order: ['a', 'b', 'c'], hidden: ['b'] }, defaultOrder);
  layout = reorderColumnIds(layout, ['c', 'b', 'a'], defaultOrder);

  assert.deepEqual(layout.order, ['c', 'b', 'a']);
  assert.deepEqual(layout.hidden, ['b']);
  assert.deepEqual(getVisibleColumnIds(layout, defaultOrder), ['c', 'a']);

  const shown = showAllColumnsLayout(layout, defaultOrder);
  assert.deepEqual(shown.order, ['c', 'b', 'a']);
  assert.deepEqual(shown.hidden, []);
});

test('normalizeAllTableLayouts validates table keys and filters unknown tables', () => {
  const normalized = normalizeAllTableLayouts({
    tc_master: { order: ['buyer', 'piNumber'], hidden: ['model'] },
    unknown_table: { order: ['x'], hidden: [] },
  });

  assert.ok(normalized.tc_master);
  assert.equal((normalized as Record<string, unknown>).unknown_table, undefined);
  assert.equal(normalized.tc_master!.order[0], 'buyer');
  assert.equal(normalized.tc_master!.order[1], 'piNumber');
  assert.ok(normalized.tc_master!.hidden.includes('model'));

  const leadTimeResolved = resolveTableLayout(normalized, 'tc_leadtime');
  assert.deepEqual(leadTimeResolved.order, [...DEFAULT_TABLE_COLUMN_ORDERS.tc_leadtime]);
  assert.deepEqual(leadTimeResolved.hidden, []);
});
