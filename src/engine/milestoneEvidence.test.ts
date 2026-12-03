import { describe, expect, it } from 'vitest';
import { milestoneLimits } from './milestoneEvidence.ts';
import type { Combat } from './combat.ts';
import type { LandmarkVisit } from './landmark.ts';
import type { LogEntry } from './types.ts';

const combat = (createdAt: string, outcome: string, status = 'ended') => ({ createdAt, outcome, status }) as Combat;
const visit = (startedAt: string, landmarkId: string, revealed: string[]) => ({ startedAt, landmarkId, revealed }) as LandmarkVisit;
const council = (timestamp: string) => ({ timestamp, payload: { council: 'won' } }) as unknown as LogEntry;

describe('milestoneLimits', () => {
  const args = {
    since: '2026-12-02T00:00:00Z',
    combats: [
      combat('2026-12-01T10:00:00Z', 'victory'), // before the last rest
      combat('2026-12-02T10:00:00Z', 'victory'),
      combat('2026-12-02T11:00:00Z', 'the Company has fallen'),
      combat('2026-12-02T12:00:00Z', '', 'in-progress'),
      combat('2026-12-02T13:00:00Z', 'the foes fled'),
    ],
    visits: [visit('2026-12-01T09:00:00Z', 'old', ['a']), visit('2026-12-02T09:00:00Z', 'fields', ['x', 'y', 'z'])],
    landmarks: [],
    log: [council('2026-12-01T09:30:00Z'), council('2026-12-02T09:30:00Z')],
  };

  it('counts only what the record shows since the last rest', () => {
    const l = milestoneLimits(args);
    expect(l['Survive a dangerous combat']).toMatchObject({ recorded: 2, max: 2 });
    expect(l['Participate in a Council']).toMatchObject({ recorded: 1, max: 1 });
    expect(l['Reveal a significant location or discovery']).toMatchObject({ recorded: 4, max: 4 });
  });

  it('leaves what only the player can judge to them, once a rest', () => {
    const l = milestoneLimits(args);
    expect(l['Achieve a notable personal goal']).toMatchObject({ recorded: null, max: 1 });
    expect(l['Overcome a tricky obstacle']).toMatchObject({ recorded: null, max: 1 });
  });

  it('counts everything when there has been no rest yet', () => {
    expect(milestoneLimits({ ...args, since: null })['Survive a dangerous combat'].max).toBe(3);
  });
});
