import { describe, it, expect } from 'vitest';
import { nextJob, type JobItem } from './next-job';

describe('nextJob', () => {
  const now = new Date('2026-09-08T12:00:00Z');

  it('active beats later-assigned', () => {
    const jobs: JobItem[] = [
      {
        id: 'job-upcoming',
        status: 'assigned',
        scheduled_at: '2026-09-08T13:00:00Z',
      },
      {
        id: 'job-active',
        status: 'on_the_way',
        scheduled_at: '2026-09-08T14:00:00Z',
      },
    ];

    expect(nextJob(jobs, now)?.id).toBe('job-active');

    const inProgressJobs: JobItem[] = [
      {
        id: 'job-upcoming-2',
        status: 'assigned',
        scheduled_at: '2026-09-08T12:30:00Z',
      },
      {
        id: 'job-arrived',
        status: 'arrived',
        scheduled_at: '2026-09-08T15:00:00Z',
      },
    ];
    expect(nextJob(inProgressJobs, now)?.id).toBe('job-arrived');

    const inProgJobs: JobItem[] = [
      {
        id: 'job-upcoming-3',
        status: 'assigned',
        scheduled_at: '2026-09-08T12:30:00Z',
      },
      {
        id: 'job-in-progress',
        status: 'in_progress',
        scheduled_at: '2026-09-08T15:00:00Z',
      },
    ];
    expect(nextJob(inProgJobs, now)?.id).toBe('job-in-progress');
  });

  it('earliest upcoming: picks earliest assigned with scheduled_at >= now', () => {
    const jobs: JobItem[] = [
      {
        id: 'job-later',
        status: 'assigned',
        scheduled_at: '2026-09-08T15:00:00Z',
      },
      {
        id: 'job-sooner',
        status: 'assigned',
        scheduled_at: '2026-09-08T13:00:00Z',
      },
    ];

    expect(nextJob(jobs, now)?.id).toBe('job-sooner');
  });

  it('overdue fallback: picks earliest overdue assigned when no upcoming assigned exists', () => {
    const jobs: JobItem[] = [
      {
        id: 'job-overdue-older',
        status: 'assigned',
        scheduled_at: '2026-09-08T09:00:00Z',
      },
      {
        id: 'job-overdue-newer',
        status: 'assigned',
        scheduled_at: '2026-09-08T11:00:00Z',
      },
    ];

    expect(nextJob(jobs, now)?.id).toBe('job-overdue-older');
  });

  it('null on empty/completed-only', () => {
    expect(nextJob([], now)).toBeNull();

    const completedOnly: JobItem[] = [
      {
        id: 'job-done',
        status: 'completed',
        scheduled_at: '2026-09-08T10:00:00Z',
      },
      {
        id: 'job-cancelled',
        status: 'cancelled',
        scheduled_at: '2026-09-08T11:00:00Z',
      },
    ];

    expect(nextJob(completedOnly, now)).toBeNull();
  });
});
