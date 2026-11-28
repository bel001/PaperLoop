// Deployment-dependent and project-wide links. No production domain is
// hard-coded: PUBLIC_SITE_URL and PUBLIC_APP_URL come from the environment
// at build time (see apps/landing/.env.example).

export const REPOSITORY_URL = 'https://github.com/bel001/PaperLoop';

const blob = (path: string) => `${REPOSITORY_URL}/blob/main/${path}`;
const tree = (path: string) => `${REPOSITORY_URL}/tree/main/${path}`;

export const LINKS = {
  repository: REPOSITORY_URL,
  license: blob('LICENSE'),
  readme: blob('README.md'),
  readmeEs: blob('README.es.md'),
  specs: tree('.kiro/specs'),
  steering: tree('.kiro/steering'),
  kiroUsage: blob('docs/kiro-usage.md'),
  architecture: blob('docs/architecture.md'),
  brandGuidelines: blob('marketing/brandbook/brand-guidelines.md'),
  brandGuidelinesEs: blob('marketing/brandbook/brand-guidelines.es.md'),
} as const;

const optionalUrl = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed.replace(/\/+$/, '') : undefined;
};

/** Functional app URL, or undefined while the app is not deployed. */
export const APP_URL = optionalUrl(import.meta.env['PUBLIC_APP_URL'] as string | undefined);
