import { getNode, getProject, getWorkspaceByOwnerId } from './db/store';

// Reading a resource should not create a workspace.
export async function getProjectForUser(projectId: string, userId: string) {
  const workspace = await getWorkspaceByOwnerId(userId);
  if (!workspace) return undefined;
  const project = await getProject(projectId);
  return project?.workspaceId === workspace.id ? project : undefined;
}

export async function getNodeForUser(nodeId: string, userId: string, projectId?: string) {
  const node = await getNode(nodeId);
  if (!node || (projectId !== undefined && node.projectId !== projectId)) return undefined;
  const project = await getProjectForUser(node.projectId, userId);
  return project ? node : undefined;
}
