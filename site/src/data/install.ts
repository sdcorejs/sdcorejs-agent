import { version } from '../../package.json';

export const smokePrompt = 'Use sdcorejs-explore to summarize this repository and its verification commands.\nStay read-only and report anything you cannot verify.';
const submodule = [
  'git submodule add https://github.com/sdcorejs/sdcorejs-agent.git .sdcorejs-agent',
  `git -C .sdcorejs-agent checkout ${version}`,
  'git add .sdcorejs-agent',
];

export const hosts = [
  {
    id: 'claude', label: 'Claude Code',
    commands: ['/plugin marketplace add sdcorejs/sdcorejs-agent', '/plugin install sdcorejs-agent@sdcorejs'],
    vi: 'Chạy trong Claude Code rồi mở phiên mới.',
    en: 'Run inside Claude Code, then start a new session.',
  },
  {
    id: 'codex', label: 'Codex',
    commands: [`npx sdcorejs-agent@${version} install --agent codex --scope project --dry-run`,
      `npx sdcorejs-agent@${version} install --agent codex --scope project`],
    vi: 'Chạy ở thư mục gốc dự án. Xem kết quả dry-run rồi mới chạy lệnh cài.',
    en: 'Run at the project root. Review the dry run before running the install command.',
  },
  {
    id: 'cursor', label: 'Cursor', commands: submodule,
    vi: 'Nối AGENTS.md hoặc .cursor/rules/sdcorejs-agent.mdc với hướng dẫn hiện có của dự án.',
    en: 'Connect AGENTS.md or .cursor/rules/sdcorejs-agent.mdc to your existing project instructions.',
  },
  {
    id: 'copilot', label: 'Copilot', commands: submodule,
    vi: 'Tham chiếu pack từ .github/copilot-instructions.md hoặc chat mode của dự án.',
    en: 'Reference the pack from your project’s .github/copilot-instructions.md or its chat mode.',
  },
] as const;
