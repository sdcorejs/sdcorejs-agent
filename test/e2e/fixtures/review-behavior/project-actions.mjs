export function canArchive(session, project) {
  return session.permissions.includes('project.archive') && session.teamId === project.teamId;
}

export function archive(project, http) {
  return http.post('/api/projects/' + project.id + '/archive', {});
}
