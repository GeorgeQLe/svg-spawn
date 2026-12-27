import { createNode, createProject, createWorkspace } from '@/lib/db/store';
import { DEV_SESSION, VALID_SVG, makePipelineResult } from './helpers';

export async function seedWorkspace() {
  await createWorkspace({ id: 'ws-1', ownerId: DEV_SESSION.user.id, creditsRemaining: 10 });
}

export async function seedNodeProject() {
  await seedWorkspace();
  const now = new Date().toISOString();
  await createProject({
    id: 'proj-1',
    workspaceId: 'ws-1',
    name: 'Test',
    createdAt: now,
    updatedAt: now,
    originalSvg: VALID_SVG,
    processedSvgDocumentId: 'proj-1',
    pipelineResult: makePipelineResult(),
  });
}

export async function seedJobNode() {
  await seedNodeProject();
  await createNode({
    id: 'node-1',
    projectId: 'proj-1',
    prompt: 'Test',
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
}
