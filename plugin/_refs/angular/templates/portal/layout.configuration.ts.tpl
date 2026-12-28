import type { ISdLayoutConfiguration } from '@sdcorejs/angular/modules/layout';

// Public shell only. Wire the project identity provider before adding protected routes.
export const layout: ISdLayoutConfiguration = {
  homeUrl: '/',
  sidebar: { version: 1, logoUrl: '/logo.png', defaultTitle: 'Portal' },
  userInfo: { username: 'Guest' },
  signout: () => location.assign('/'),
};
