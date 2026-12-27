import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { createJob, createNode, getNodesByProject, resetStore } from '@/lib/db/store';
import { jobQueue } from '@/lib/jobs/job-queue';
import { GET as project } from '@/app/api/projects/[id]/route';
import { GET as nodes, POST as generate } from '@/app/api/projects/[id]/nodes/route';
import { GET as node } from '@/app/api/projects/[id]/nodes/[nodeId]/route';
import { GET as download } from '@/app/api/export/[nodeId]/route';
import { GET as job } from '@/app/api/jobs/[id]/route';
import { seedJobNode } from './workspace-fixtures';
import { DEV_SESSION, VALID_SVG } from './helpers';

vi.mock('@/lib/auth', () => ({ requireSession: vi.fn() }));
vi.mock('@/lib/env', () => ({ getEnvConfig: () => ({ authDisabled: true, maxCreditsFree: 10 }) }));
vi.mock('@/lib/jobs/job-queue', () => ({ jobQueue: { enqueue: vi.fn() } }));

const request = (parentNodeId?: string) =>
  new NextRequest('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify({ prompt: 'Test', parentNodeId }),
  });
const params = { params: Promise.resolve({ id: 'proj-1', nodeId: 'complete' }) };

describe('workspace boundaries', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await resetStore();
    await seedJobNode();
    const now = new Date().toISOString();
    await createNode({
      id: 'complete',
      projectId: 'proj-1',
      prompt: 'Test',
      status: 'completed',
      animatedSvg: VALID_SVG,
      createdAt: now,
    });
    await createJob({
      id: 'job-1',
      nodeId: 'complete',
      status: 'completed',
      progress: 100,
      createdAt: now,
      updatedAt: now,
    });
    vi.mocked(requireSession).mockResolvedValue({ user: { ...DEV_SESSION.user, id: 'another' } });
  });

  it.each([
    ['project', () => project(request(), params)],
    ['node listing', () => nodes(request(), params)],
    ['generation', () => generate(request(), params)],
    ['node detail', () => node(request(), params)],
    ['export', () => download(request(), params)],
    ['job', () => job(request(), { params: Promise.resolve({ id: 'job-1' }) })],
  ] as const)('returns 404 for an unrelated %s', async (_label, call) => {
    expect((await call()).status).toBe(404);
    expect(jobQueue.enqueue).not.toHaveBeenCalled();
    expect(await getNodesByProject('proj-1')).toHaveLength(2);
  });

  it('requires the requested node to belong to the route project', async () => {
    vi.mocked(requireSession).mockResolvedValue(DEV_SESSION);
    const response = await node(request(), {
      params: Promise.resolve({ id: 'other', nodeId: 'complete' }),
    });
    expect(response.status).toBe(404);
  });

  it.each(['unknown', 'other-parent'])(
    'requires a parent from the same project (%s)',
    async (id) => {
      vi.mocked(requireSession).mockResolvedValue(DEV_SESSION);
      await createNode({
        id: 'other-parent',
        projectId: 'other',
        prompt: 'Test',
        status: 'completed',
        createdAt: new Date().toISOString(),
      });
      expect((await generate(request(id), params)).status).toBe(404);
      expect(jobQueue.enqueue).not.toHaveBeenCalled();
      expect(await getNodesByProject('proj-1')).toHaveLength(2);
    },
  );
});
