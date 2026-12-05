import test from 'node:test';
import assert from 'node:assert/strict';
import { dateGroupLabel, groupHistoryByDate } from '../src/utils/examHistoryStorage';

test('exam history groups by the real date, not the label saved at the time', () => {
  const now = new Date(2026, 11, 5, 9);
  assert.equal(dateGroupLabel(new Date(2026, 11, 5, 1).toISOString(), now), 'Hôm nay (05/12/2026)');
  assert.equal(dateGroupLabel(new Date(2026, 11, 4, 23).toISOString(), now), 'Hôm qua (04/12/2026)');
  assert.equal(dateGroupLabel(new Date(2026, 10, 1).toISOString(), now), 'Ngày 01/11/2026');
  const old = { date: new Date(2026, 10, 1).toISOString(), dateGroup: 'Hôm nay (01/11/2026)' } as any;
  assert.deepEqual(Object.keys(groupHistoryByDate([old], now)), ['Ngày 01/11/2026']);
});
