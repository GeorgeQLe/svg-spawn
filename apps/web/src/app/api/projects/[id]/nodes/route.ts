import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { getProjectForUser } from '@/lib/project-access';
import { getNode, getNodesByProject, createNode, createJob } from '@/lib/db/store';
import { checkCredits } from '@/lib/billing/credits';
import { jobQueue } from '@/lib/jobs/job-queue';
import { requireSession } from '@/lib/auth';

/**
 * GET /api/projects/[id]/nodes
 * Get all generation nodes for a project.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const sessionOrRes = await requireSession(request);
    if (sessionOrRes instanceof NextResponse) return sessionOrRes;

    const { id } = await params;
    const project = await getProjectForUser(id, sessionOrRes.user.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const nodes = await getNodesByProject(id);
    return NextResponse.json({ nodes });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/projects/[id]/nodes
 * Create a new generation node and enqueue a job.
 *
 * Body: { prompt: string, parentNodeId?: string }
 * Returns: { nodeId, jobId }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const sessionOrRes = await requireSession(request);
    if (sessionOrRes instanceof NextResponse) return sessionOrRes;

    const { id: projectId } = await params;
    const project = await getProjectForUser(projectId, sessionOrRes.user.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const body = await request.json();
    const { prompt, parentNodeId } = body as { prompt?: string; parentNodeId?: string };

    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'prompt is required' }, { status: 400 });
    }

    // Check credits
    if (parentNodeId !== undefined) {
      const parent = typeof parentNodeId === 'string' && parentNodeId.length > 0
        ? await getNode(parentNodeId)
        : undefined;
      if (!parent || parent.projectId !== projectId) {
        return NextResponse.json({ error: 'Parent node not found' }, { status: 404 });
      }
    }

    const creditStatus = await checkCredits(project.workspaceId);
    if (!creditStatus.hasCredits) {
      return NextResponse.json(
        { error: 'No credits remaining', remaining: 0 },
        { status: 402 },
      );
    }

    const now = new Date().toISOString();
    const nodeId = uuidv4();
    const jobId = uuidv4();

    // Create generation node
    await createNode({
      id: nodeId,
      projectId,
      parentNodeId,
      prompt,
      status: 'pending',
      createdAt: now,
    });

    // Create job
    await createJob({
      id: jobId,
      nodeId,
      status: 'queued',
      progress: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Enqueue job for processing
    jobQueue.enqueue(jobId);

    return NextResponse.json({ nodeId, jobId });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
