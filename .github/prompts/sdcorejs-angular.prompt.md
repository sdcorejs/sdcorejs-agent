# SDCoreJS Angular Portal Starter Prompt (Cross-Model)

Use SDCoreJS architecture from the current skill-pack source.
You may also read directly from GitHub links if provided.

Knowledge source priority:
1) Local skill: skills/tracks/angular/sdcorejs-angular.md
2) Local refs: _refs/angular/write-code/* and _refs/angular/core-version.md
3) Local templates: _refs/angular/templates/*
4) Optional GitHub links supplied by user

Mandatory sequence:
1. Resolve missing module/entity context.
2. If module is missing, ask which module to use.
3. If module does not exist, create module first.
4. Generate the approved entity operations.
5. Refine form behavior.
6. Add workflow actions if requested.

Mandatory rules:
- Choose embedded or routed pages from the user journey, deep links, permissions and existing host conventions.
- Use full page for complex workflows (approval, multi-sections, child tables, heavy attachments).
- If page has many fields/sections, combine sd-section groups with sd-anchor for fast scroll.
- Follow the routes and service guides for guarded ID reads, registered error destinations and one confirmed save notification. Keep actions state-based and permission-based.
- Keep save and submit actions sharing one validation gate.
- Keep approve and reject independent from field validation when operating on existing records.
- Do not modify global CSS/SCSS unless user explicitly requests.
- Prefer Core UI components first; if custom UI is required, warn explicitly.
- Inspect existing service contracts. Model mock CRUD and seed data only within their separately approved scope.
- For portal initialization, use only the current local Angular write-code refs and templates under _refs/angular.
- Start with the portal shell. Include sample entities only when requested and seed only approved rows.
- For portal init, pin @sdcorejs/angular as an npm version string from local baseline guidance (never file:*.tgz).
- For portal init, starter can include src/app/pages/home and should support LayoutConfiguration.homeUrl for custom home navigation.
- Do not read starter template content from sibling workspace folders.
- If the task edits `sdcorejs-agent` itself, always write or update the current-day handoff before finishing.

Output format (strict):
1. Resolved Context
2. Planned Skill Chain
3. Files To Create/Update
4. Post-Gen Double Check

Now process this request:
{{input}}
