import { ApiService } from '../../services/api';
import type { Profile } from '../../types';
import { safeParseStorageArray } from '../../utils/security';

export interface ExperienceItem {
  id?: string;
  company: string;
  location: string;
  role: string;
  period: string;
  highlight: string;
  badges: string[];
  bullets: string[];
}

export function isValidExperienceItem(item: unknown): item is ExperienceItem {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.company === 'string' &&
    typeof candidate.role === 'string' &&
    Array.isArray(candidate.badges) &&
    Array.isArray(candidate.bullets)
  );
}

const RESUME_PRINT_STYLES = `
  @page { margin: 0.45in 0.5in; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #111111;
    background: #ffffff;
    line-height: 1.42;
    font-size: 10pt;
    margin: 0;
    padding: 24px 36px;
    max-width: 850px;
    margin-left: auto;
    margin-right: auto;
  }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 16px;
    margin-bottom: 20px;
    background: #f5f5f3;
    border: 1px solid #d4d4d0;
    border-radius: 6px;
    font-size: 9pt;
  }
  .toolbar button {
    background: #e60012;
    color: #ffffff;
    border: none;
    padding: 7px 16px;
    font-weight: 700;
    border-radius: 4px;
    cursor: pointer;
    font-size: 9pt;
  }
  header {
    border-bottom: 2px solid #111111;
    padding-bottom: 10px;
    margin-bottom: 12px;
  }
  h1 {
    font-size: 20pt;
    font-weight: 800;
    margin: 0 0 2px 0;
    letter-spacing: -0.02em;
  }
  .headline {
    font-size: 11pt;
    font-weight: 700;
    color: #e60012;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin-bottom: 4px;
  }
  .contact {
    font-size: 9pt;
    color: #333333;
  }
  section {
    margin-bottom: 12px;
  }
  h2 {
    font-size: 10.5pt;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #cccccc;
    padding-bottom: 3px;
    margin: 0 0 8px 0;
    color: #111111;
  }
  p.summary {
    margin: 0;
    color: #222222;
  }
  .skills-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 3px;
    font-size: 9.5pt;
  }
  .job {
    margin-bottom: 10px;
  }
  .job-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 2px;
  }
  .job-role {
    font-weight: 700;
    font-size: 10.2pt;
  }
  .job-company {
    font-weight: 600;
    color: #333333;
  }
  .job-meta {
    font-size: 9pt;
    color: #444444;
    font-weight: 600;
  }
  ul {
    margin: 3px 0 0 0;
    padding-left: 18px;
  }
  li {
    margin-bottom: 2px;
  }
  @media print {
    body { padding: 0; }
    .toolbar { display: none !important; }
  }
`;

function createEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function appendJobCard(
  doc: Document,
  parent: HTMLElement,
  role: string,
  company: string,
  meta: string,
  bullets: string[]
): void {
  const job = createEl(doc, 'div', 'job');
  const jobHeader = createEl(doc, 'div', 'job-header');
  const left = createEl(doc, 'div');
  left.append(
    createEl(doc, 'span', 'job-role', role),
    createEl(doc, 'span', 'job-company', ` — ${company}`)
  );
  jobHeader.append(left, createEl(doc, 'div', 'job-meta', meta));
  job.append(jobHeader);

  const list = createEl(doc, 'ul');
  for (const bullet of bullets) {
    list.append(createEl(doc, 'li', undefined, bullet));
  }
  job.append(list);
  parent.append(job);
}

export const PORTFOLIO_EXPERIENCES: ExperienceItem[] = [
  {
    company: 'Advanced Solutions International',
    location: 'Austin, TX',
    role: 'Senior Software Developer II',
    period: 'June 2023 – Present',
    highlight: 'Non-profit SaaS features, .NET 10 internal tooling & AI-assisted HR automation',
    badges: ['.NET 10', 'C#', 'Vite', 'Vanilla JS', 'AI Workflows', 'Azure DevOps', 'Financial Workflows', 'HR Tech'],
    bullets: [
      'Developed web features for non-profit companies to manage memberships, commerce, fundraising and donations.',
      'Architected and built an internal Training Hour Tracking application (trainingtracker.advsol.com) using .NET 10, Vite, and vanilla JavaScript, leveraging AI-assisted development workflows to accelerate delivery and automate manual HR tracking.',
      'Focused on C# and .NET development for accounting features for checking out and managing customer memberships and subscriptions.',
      'Improved invoice handling efficiency and optimized financial workflows for client accounts.'
    ]
  },
  {
    company: 'HealthTrust Purchasing Group (via Vaco)',
    location: 'Nashville, TN',
    role: 'Full Stack Software Engineer III (Contract)',
    period: 'November 2022 – May 2023',
    highlight: 'Contracted high-priority feature delivery, vertical slice development & Linux containerization',
    badges: ['.NET 6', 'TypeScript', 'React', 'SQL', 'Azure DevOps', 'Docker', 'Linux / WSL'],
    bullets: [
      'Contracted to focus on high-priority feature implementation and software maintenance.',
      'Developed features in vertical slices from SQL database structuring to React rendering.',
      'Added Administrator features for clients utilizing .NET 6 and Typescript.',
      'Managed code deployments using Azure DevOps and Docker containers.',
      'Engineered a seamless transition for developers moving from Mac to Windows by creating extensive documentation for setting up a Linux environment in Windows.'
    ]
  },
  {
    company: 'Advanced Solutions International',
    location: 'Austin, TX',
    role: 'Software Developer II',
    period: 'May 2019 – November 2022',
    highlight: 'International payment processing, Scrum Master leadership & platform reliability',
    badges: ['.NET Core', 'JavaScript', 'Ezidebit', 'Agile/Scrum', 'Teams & VSTS', 'Cloud Services'],
    bullets: [
      'Added payment processing support for clients in Australia and New Zealand with Ezidebit using JavaScript and .NET Core.',
      'Served as Scrum Master to oversee sprint planning and direction to maintain project velocity using Microsoft Teams and VSTS.',
      'Improved and expanded refund support services for clients.',
      'Worked closely with Cloud Services and Tech Support to identify bugs and improve site reliability.'
    ]
  },
  {
    company: 'Volusion, LLC',
    location: 'Austin, TX',
    role: 'Software Engineer I',
    period: 'September 2017 – May 2019',
    highlight: 'E-commerce platform modernization, address autocomplete & Android fraud scoring',
    badges: ['React', 'MobX', 'JavaScript', 'Java', 'Android', 'Google AutoComplete', 'Confluence / Notion'],
    bullets: [
      'Worked with a small team within 2-week sprints to create features and solutions for e-commerce merchants.',
      'Developed platform features for V2, the newest platform, using React with MobX to replace Angular 1.7.',
      'Implemented a new design and flow for the checkout experience using Google AutoComplete for addresses based on country location for international shipping.',
      'Added a fraud score interface for merchants in the Android app using Java and deployed it to the Google Play Store. This feature drove immediate impact, being adopted by 500+ merchants in the first week.',
      'Created Mobile API and Android App documentation in Confluence and Notion.'
    ]
  }
];

export const STARTER_PERSONAL_EXPERIENCES: ExperienceItem[] = [
  {
    id: 'starter-exp-1',
    company: 'Your Personal Career Sandbox',
    location: 'Remote / Global',
    role: 'Welcome! Build Your Own Experience Timeline',
    period: 'Onboarding Guide',
    highlight: 'Click "+ Add Role" in the top right to add your own work history, or delete this sample card anytime',
    badges: ['Step 1: Add Work History', 'Step 2: Track Goals', 'Step 3: Extract Skills', 'Step 4: Upload GPS'],
    bullets: [
      'You are viewing your own profile ("My Profile"). Instead of showing John\'s resume here, this space is yours to customize!',
      'Click "+ Add Role / Experience" in the top-right corner of this section to add your own roles, companies, achievements, and tech stack badges.',
      'Switch to "02 / Goals & Milestones" to create your own technical or personal goals and advance them with the "+25%" progress button.',
      'Open "03 / AI Skill Pipeline" to paste your own resume or a target job description and generate curated YouTube & Udemy courses.',
      'Switch back to "John\'s Portfolio" at the top of the page anytime to inspect John Bendfeldt\'s verified work history and credentials.'
    ]
  }
];

export function exportPrintableResume(options?: {
  workspaceMode?: 'portfolio' | 'personal';
  profile?: Profile;
  experiences?: ExperienceItem[];
}): void {
  const mode = options?.workspaceMode || 'portfolio';
  const prof = options?.profile || ApiService.getDefaultPortfolioProfile();

  let exps = options?.experiences;
  if (!exps) {
    if (mode === 'personal') {
      exps = safeParseStorageArray<ExperienceItem>(
        localStorage.getItem('cap_personal_experiences'),
        isValidExperienceItem
      ) || [];
    } else {
      exps = PORTFOLIO_EXPERIENCES;
    }
  }

  const win = window.open('', '_blank', 'width=920,height=1080');
  if (!win) {
    window.print();
    return;
  }
  win.opener = null;

  const doc = win.document;
  doc.documentElement.lang = 'en';

  const metaCharset = doc.createElement('meta');
  metaCharset.setAttribute('charset', 'UTF-8');
  const titleEl = createEl(doc, 'title', undefined, `${prof.name || ''} — Resume`);
  const styleEl = createEl(doc, 'style', undefined, RESUME_PRINT_STYLES);
  doc.head.replaceChildren(metaCharset, titleEl, styleEl);
  doc.title = `${prof.name || ''} — Resume`;

  const fragment = doc.createDocumentFragment();

  const toolbar = createEl(doc, 'div', 'toolbar');
  const toolbarLabel = createEl(doc, 'span');
  toolbarLabel.append(
    createEl(doc, 'strong', undefined, 'ATS-Ready Printable Resume'),
    doc.createTextNode(' • Choose "Save as PDF" in your print dialog')
  );
  const printBtn = createEl(doc, 'button', undefined, 'Print / Save as PDF');
  printBtn.id = 'print-resume-btn';
  printBtn.type = 'button';
  printBtn.addEventListener('click', () => win.print());
  toolbar.append(toolbarLabel, printBtn);
  fragment.append(toolbar);

  const header = createEl(doc, 'header');
  header.append(
    createEl(doc, 'h1', undefined, prof.name || ''),
    createEl(doc, 'div', 'headline', prof.headline || '')
  );
  const contactParts: string[] = [];
  if (prof.location) contactParts.push(prof.location);
  if (prof.email) contactParts.push(prof.email);
  if (mode === 'portfolio') contactParts.push('johnbendfeldt.com');
  if (prof.githubUrl) contactParts.push(prof.githubUrl.replace(/^https?:\/\/(www\.)?/, ''));
  if (prof.linkedinUrl) contactParts.push(prof.linkedinUrl.replace(/^https?:\/\/(www\.)?/, ''));
  header.append(createEl(doc, 'div', 'contact', contactParts.join(' • ')));
  fragment.append(header);

  const summarySection = createEl(doc, 'section');
  summarySection.append(
    createEl(doc, 'h2', undefined, 'Professional Summary'),
    createEl(doc, 'p', 'summary', prof.bio || '')
  );
  fragment.append(summarySection);

  const skillsSection = createEl(doc, 'section');
  skillsSection.append(createEl(doc, 'h2', undefined, 'Technical Skills'));
  const skillsGrid = createEl(doc, 'div', 'skills-grid');
  if (mode === 'portfolio') {
    const portfolioSkillRows: Array<[string, string]> = [
      ['Languages & Databases:', ' C#, JavaScript (Vanilla/ES6+), TypeScript, Python, HTML/CSS, SQL, PostgreSQL, SQL Server, SQLite'],
      ['Frameworks & Libraries:', ' .NET (Core, 6, 10), React, Node.js, Vite, MapLibre GL JS, YARP Microservice Gateways'],
      ['Cloud, DevOps & AI Tooling:', ' Git, Docker, Azure DevOps, CI/CD Pipelines, GitHub Copilot, Claude Code & Gemini CLI'],
      ['Methodologies & Testing:', ' Agile/Scrum, Test-Driven Development (TDD), xUnit, Vitest, Playwright, Pytest'],
    ];
    for (const [label, details] of portfolioSkillRows) {
      const row = createEl(doc, 'div');
      row.append(createEl(doc, 'strong', undefined, label), doc.createTextNode(details));
      skillsGrid.append(row);
    }
  } else {
    skillsGrid.append(createEl(doc, 'div', undefined, (prof.skills || []).join(' • ')));
  }
  skillsSection.append(skillsGrid);
  fragment.append(skillsSection);

  const expSection = createEl(doc, 'section');
  expSection.append(createEl(doc, 'h2', undefined, 'Professional Experience'));
  for (const exp of exps || []) {
    appendJobCard(
      doc,
      expSection,
      exp.role || '',
      exp.company || '',
      `${exp.location || ''} | ${exp.period || ''}`,
      exp.bullets || []
    );
  }
  fragment.append(expSection);

  if (mode === 'portfolio') {
    const projectsSection = createEl(doc, 'section');
    projectsSection.append(createEl(doc, 'h2', undefined, 'Production Projects & Open Source'));
    appendJobCard(
      doc,
      projectsSection,
      'Basic Language School (basiclanguage.school)',
      'Creator & Full-Stack Engineer',
      'Live Production PWA • Open Source',
      [
        'Built a high-performance PWA supporting 210 bidirectional language pairs across 15 languages with 14,400+ neural audio assets, offline caching, and Supabase cloud sync.',
        'Engineered interactive active-recall quizzes with custom virtual keyboards (Cyrillic, Arabic, Indic) and 1,000+ automated Vitest/Playwright tests.',
      ]
    );
    appendJobCard(
      doc,
      projectsSection,
      'DataCentersInfo (datacentersinfo.com)',
      'Creator & Full-Stack Engineer',
      'Global Data Center Atlas • Open Source',
      [
        'Engineered an open-source Global Data Center Atlas mapping 7,100+ facilities across 140 countries using React, TypeScript, Vite, and MapLibre GL JS with worldwide address-to-nearest distance lookup, Resistant vs. Welcoming WebGL heat maps, water stress basins, and grid bottleneck overlays (github.com/JohnBendfeldt/datacentersinfo).',
        'Built an automated weekly Python ETL pipeline and SQLite/REST API computing a 4-pillar Community Reception Index (CRI) from 1,526+ civic actions, 46 national & 50-state policies, 20 verified polls, and Reddit/news sentiment, exporting GeoJSON and 169 pre-rendered regional pages with Pytest coverage.',
      ]
    );
    appendJobCard(
      doc,
      projectsSection,
      'Just Believe Fitness (jbfit.studio)',
      'Creator & Full-Stack Engineer',
      'Open-Source Indoor Cycling PWA',
      [
        'Built an Orangetheory & Garmin-inspired indoor cycling PWA in TypeScript featuring direct Web Bluetooth (BLE) telemetry for Echelon EX-3 & Garmin devices, Picture-in-Picture YouTube workouts, Strava sync, and Vitest verification (github.com/JohnBendfeldt/just-believe-fitness).',
      ]
    );
    appendJobCard(
      doc,
      projectsSection,
      'country-province-data (npm Registry)',
      'Open Source Author & Maintainer',
      '8+ Years Active',
      [
        'Published zero-dependency international address & province package powering global e-commerce checkout flows (hundreds of weekly downloads, zero open bugs over 8 years).',
      ]
    );
    fragment.append(projectsSection);

    const eduSection = createEl(doc, 'section');
    eduSection.append(createEl(doc, 'h2', undefined, 'Education & Credentials'));
    const eduLine = createEl(doc, 'div');
    eduLine.append(
      createEl(doc, 'strong', undefined, 'The University of Texas at Austin'),
      doc.createTextNode(' — Coding Boot Camp (Full Stack Web Development & Computer Science Foundations)')
    );
    eduSection.append(eduLine);
    fragment.append(eduSection);
  }

  doc.body.replaceChildren(fragment);

  setTimeout(() => {
    try {
      win.print();
    } catch {
      // Ignore if print dialog was dismissed
    }
  }, 250);
}
