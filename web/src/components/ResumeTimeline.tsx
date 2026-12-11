import React, { useMemo, useState, useEffect } from 'react';
import { MapPin, ExternalLink, Globe, Plus, Trash2, Download, Sparkles, X } from 'lucide-react';
import { GithubIcon } from './Icons';
import type { Profile } from '../types';
import {
  PORTFOLIO_EXPERIENCES,
  STARTER_PERSONAL_EXPERIENCES,
  exportPrintableResume,
  isValidExperienceItem,
  type ExperienceItem
} from './resume/resumePdfExport';
import { AddRoleModal } from './resume/AddRoleModal';
import { safeParseStorageArray, sanitizeExternalUrl } from '../utils/security';

export { exportPrintableResume, PORTFOLIO_EXPERIENCES, type ExperienceItem };

interface ResumeTimelineProps {
  workspaceMode?: 'portfolio' | 'personal';
  userName?: string;
  profile?: Profile | null;
  highlightedSkills?: string[];
  onClearHighlightedSkills?: () => void;
}

function matchesHighlightedSkill(candidateText: string, highlightTokens: string[]): boolean {
  if (highlightTokens.length === 0) return false;
  const hay = candidateText.toLowerCase();
  return highlightTokens.some((tok) => hay.includes(tok));
}

const PORTFOLIO_PROJECTS = [
  {
    title: 'Basic Language School',
    domain: 'basiclanguage.school',
    url: 'https://basiclanguage.school',
    githubUrl: 'https://github.com/JohnBendfeldt/basic-language-school',
    role: 'Creator & Full-Stack Engineer',
    description: 'Built a high-performance PWA supporting 210 bidirectional language pairs across 15 languages, featuring 14,400+ neural audio assets, offline caching, and Supabase cloud sync.',
    bullets: [
      'Built a high-performance PWA supporting 210 bidirectional language pairs across 15 languages, featuring 14,400+ neural audio assets, offline caching, and Supabase cloud sync.',
      'Engineered interactive active-recall quizzes with custom virtual keyboards (Cyrillic, Arabic, Indic), phonetic matching, and 1,000+ automated Vitest/Playwright integration tests.'
    ],
    badges: ['PWA', '210 Language Pairs', '14,400+ Audio Assets', 'Supabase Cloud Sync', 'Vitest & Playwright (1,000+ Tests)', 'Custom Keyboards']
  },
  {
    title: 'DataCentersInfo',
    domain: 'datacentersinfo.com',
    url: 'https://datacentersinfo.com',
    githubUrl: 'https://github.com/JohnBendfeldt/datacentersinfo',
    role: 'Creator & Full-Stack Engineer',
    description: 'Open-source Global Data Center Atlas & Community Reception Index mapping 7,100+ data centers across 140 countries with worldwide address-distance lookup, WebGL heat maps, and automated weekly data pipelines.',
    bullets: [
      'Engineered an open-source Global Data Center Atlas mapping 7,100+ facilities across 140 countries with worldwide address-to-nearest distance lookup (Nominatim/Photon), MapLibre GL JS diverging WebGL heat maps, and overlays for 1,526+ civic actions, WRI Aqueduct water stress basins, and grid bottleneck zones.',
      'Built an automated weekly Python ETL pipeline and SQLite/REST architecture computing a 4-pillar Community Reception Index (CRI) from civic filings, 46 national & 50-state policies, 20 verified polls, and Reddit/local news sentiment, exporting GeoJSON and 169 pre-rendered regional pages with Pytest coverage.'
    ],
    badges: ['React & TypeScript', 'MapLibre GL JS', 'Python ETL Pipeline', 'SQLite & REST API', '7,100+ Global Sites', 'Pytest']
  },
  {
    title: 'Just Believe Fitness',
    domain: 'jbfit.studio',
    url: 'https://jbfit.studio',
    githubUrl: 'https://github.com/JohnBendfeldt/just-believe-fitness',
    role: 'Creator & Full-Stack Engineer',
    description: 'Orangetheory & Garmin-inspired indoor cycling PWA with direct Echelon EX-3 & Garmin BLE telemetry, PiP YouTube workouts, and Strava sync.',
    bullets: [
      'Built an Orangetheory & Garmin-inspired indoor cycling PWA from scratch to guide daily training and recovery through an injury.',
      'Implemented direct Web Bluetooth (BLE) telemetry for Echelon EX-3 & Garmin hardware, Picture-in-Picture YouTube workouts, Strava sync, and automated Vitest verification.'
    ],
    badges: ['PWA', 'TypeScript', 'Web Bluetooth (BLE)', 'Echelon EX-3 & Garmin', 'PiP YouTube', 'Strava Sync', 'Vitest']
  }
];

const PORTFOLIO_CERTIFICATIONS = [
  {
    title: 'Coding Boot Camp',
    issuer: 'University of Texas at Austin',
    license: 'Full Stack Web Development & Computer Science Foundations',
    date: 'April 2017 – September 2017'
  },
  {
    title: 'Enterprise .NET & Cloud Architecture',
    issuer: 'Microsoft Developer Ecosystem',
    license: 'C#, .NET 10, Minimal APIs & Azure Cloud Services',
    date: 'Production Focus'
  },
  {
    title: 'Modern React & Frontend Systems',
    issuer: 'Modern Web Architecture',
    license: 'TypeScript, Vite, SPA Performance & State Design',
    date: 'Production Focus'
  },
  {
    title: 'Open Source Software Engineering',
    issuer: 'npm Registry (country-province-data)',
    license: 'Hundreds of Weekly Downloads • Thousands Annually • Zero Open Issues',
    date: '8+ Years Maintained'
  }
];

const PORTFOLIO_SKILLS = [
  {
    category: 'Languages',
    items: ['C#', 'JavaScript (Vanilla/ES6+)', 'TypeScript', 'Python', 'HTML/CSS', 'SQL', 'PostgreSQL', 'SQLite']
  },
  {
    category: 'Frameworks & Libraries',
    items: ['.NET (Core, 6, 10)', 'React', 'Node.js', 'Vite', 'MapLibre GL JS']
  },
  {
    category: 'Tools & DevOps',
    items: ['Git', 'Docker', 'Azure DevOps', 'SQL Server', 'CI/CD pipelines', 'GitHub Copilot', 'AI-Assisted Development (Claude Code & Gemini CLI)']
  },
  {
    category: 'Methodologies',
    items: ['Agile/Scrum', 'Test-Driven Development (TDD)', 'Unit & Integration Testing']
  }
];

export const ResumeTimeline: React.FC<ResumeTimelineProps> = ({
  workspaceMode = 'portfolio',
  userName = 'My',
  profile,
  highlightedSkills = [],
  onClearHighlightedSkills
}) => {
  const [personalExperiences, setPersonalExperiences] = useState<ExperienceItem[]>(() => {
    const parsed = safeParseStorageArray<ExperienceItem>(
      localStorage.getItem('cap_personal_experiences'),
      isValidExperienceItem
    );
    return parsed || STARTER_PERSONAL_EXPERIENCES;
  });

  const [isAddRoleOpen, setIsAddRoleOpen] = useState(false);

  const highlightTokens = useMemo(() => {
    const tokens = new Set<string>();
    for (const raw of highlightedSkills) {
      const cleaned = raw.trim().toLowerCase();
      if (!cleaned) continue;
      tokens.add(cleaned);
      for (const piece of cleaned.split(/[&,/|+]+/)) {
        const trimmed = piece.trim();
        if (trimmed.length >= 2 && trimmed !== 'and') {
          tokens.add(trimmed);
        }
      }
    }
    return Array.from(tokens);
  }, [highlightedSkills]);

  useEffect(() => {
    localStorage.setItem('cap_personal_experiences', JSON.stringify(personalExperiences));
  }, [personalExperiences]);

  const handleAddRole = (created: ExperienceItem) => {
    setPersonalExperiences(prev => [created, ...prev]);
  };

  const handleDeleteRole = (id?: string) => {
    if (!id) return;
    setPersonalExperiences(prev => prev.filter(item => item.id !== id));
  };

  const activeExperiences = workspaceMode === 'personal' ? personalExperiences : PORTFOLIO_EXPERIENCES;

  return (
    <div style={{ marginBottom: '32px' }}>
      {/* Editorial Section Header */}
      <div className="section-header">
        <div>
          <h2 className="section-title">
            {workspaceMode === 'personal'
              ? `${userName}'s Experience & Career Builder`
              : 'Professional Experience & Credentials'}
          </h2>
          <p className="section-subtitle">
            {workspaceMode === 'personal'
              ? 'Build out your own work history and technical achievements below, or switch back to "John\'s Portfolio" at the top.'
              : 'Nine+ years as a Senior Software Engineer building enterprise SaaS applications, full-stack features, and high-reliability accounting and membership platforms.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() =>
              exportPrintableResume({
                workspaceMode,
                profile: profile || undefined,
                experiences: activeExperiences
              })
            }
            className={workspaceMode === 'personal' ? 'btn-secondary' : 'btn-primary'}
            style={{ padding: '9px 18px', fontSize: '0.86rem' }}
          >
            <Download size={15} aria-hidden="true" />
            <span>Download / Print PDF Resume</span>
          </button>

          {workspaceMode === 'personal' && (
            <button
              type="button"
              onClick={() => setIsAddRoleOpen(true)}
              className="btn-primary"
              style={{ padding: '9px 18px', fontSize: '0.86rem' }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Role / Experience</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Recruiter JD Highlight Banner */}
      {highlightedSkills.length > 0 && workspaceMode !== 'personal' && (
        <div
          role="status"
          className="callout-banner"
          style={{
            marginBottom: '22px',
            borderLeftColor: 'var(--accent-crimson)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.84rem', color: 'var(--text-primary)' }}>
            <Sparkles size={15} aria-hidden="true" style={{ color: 'var(--accent-crimson)', flexShrink: 0 }} />
            <span>
              <strong>JD Skill Lens Active:</strong> Highlighting{' '}
              <strong>{highlightedSkills.length}</strong> matched{' '}
              {highlightedSkills.length === 1 ? 'skill' : 'skills'} across resume history ({highlightedSkills.join(', ')})
            </span>
          </div>
          {onClearHighlightedSkills && (
            <button
              type="button"
              onClick={onClearHighlightedSkills}
              className="btn-secondary"
              style={{ minHeight: '30px', padding: '4px 10px', fontSize: '0.76rem' }}
            >
              <X size={13} aria-hidden="true" />
              <span>Clear Highlight</span>
            </button>
          )}
        </div>
      )}

      {/* Skills Matrix (John's Portfolio Mode) */}
      {workspaceMode !== 'personal' && (
        <section className="glass-panel" style={{ padding: '26px 28px', marginBottom: '32px' }} aria-labelledby="skills-matrix-heading">
          <h3 id="skills-matrix-heading" style={{ fontSize: '1.15rem', color: 'var(--text-primary)', marginBottom: '18px' }}>
            Technical Skills &amp; Methodologies
          </h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
            gap: '22px'
          }}>
            {PORTFOLIO_SKILLS.map((group) => (
              <div
                key={group.category}
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '12px'
                }}
              >
                <div style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                  marginBottom: '10px'
                }}>
                  {group.category}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {group.items.map((skill) => {
                    const isMatched = matchesHighlightedSkill(skill, highlightTokens);
                    return (
                      <span
                        key={skill}
                        className={`tag-chip ${isMatched ? 'tag-chip-matched' : ''}`}
                        style={{ color: isMatched ? 'var(--accent-crimson)' : 'var(--text-primary)', fontWeight: isMatched ? 700 : 500 }}
                      >
                        {skill}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Experience Timeline */}
      <section style={{ marginBottom: '36px' }} aria-labelledby="career-history-heading">
        <h3 id="career-history-heading" style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '18px' }}>
          Career History
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {activeExperiences.map((exp, idx) => {
            const matchedBadgesCount = exp.badges.filter((b) =>
              matchesHighlightedSkill(b, highlightTokens)
            ).length;
            return (
              <article
                key={exp.id || idx}
                className={`glass-panel timeline-card ${matchedBadgesCount > 0 ? 'timeline-card-matched' : ''}`}
              >
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: '12px',
                  marginBottom: '12px'
                }}>
                  <div>
                    <h4 style={{ fontSize: '1.3rem', color: 'var(--text-primary)', fontWeight: 750, letterSpacing: '-0.02em' }}>
                      {exp.role}
                    </h4>
                    <div className="timeline-meta-row">
                      <span style={{ fontSize: '1rem', color: 'var(--accent-crimson)', fontWeight: 700 }}>
                        {exp.company}
                      </span>
                      <span aria-hidden="true" className="inline-meta-sep" />
                      <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <MapPin size={14} aria-hidden="true" />
                        <span>{exp.location}</span>
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {matchedBadgesCount > 0 && (
                      <span className="badge badge-emerald">
                        {matchedBadgesCount} JD {matchedBadgesCount === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                    <span style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                      padding: '4px 11px',
                      borderRadius: 'var(--radius-sm)'
                    }}>
                      {exp.period}
                    </span>
                    {workspaceMode === 'personal' && exp.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(exp.id)}
                        className="icon-btn"
                        title="Delete role"
                        aria-label={`Delete ${exp.role}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <p style={{
                  fontSize: '0.9rem',
                  color: 'var(--text-primary)',
                  paddingLeft: '12px',
                  borderLeft: '2px solid var(--accent-crimson)',
                  marginBottom: '16px',
                  fontWeight: 600
                }}>
                  {exp.highlight}
                </p>

                <ul style={{
                  paddingLeft: '18px',
                  margin: '0 0 18px 0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  {exp.bullets.map((bullet, bIdx) => (
                    <li key={bIdx} style={{
                      fontSize: '0.95rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.65
                    }}>
                      {bullet}
                    </li>
                  ))}
                </ul>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
                  {exp.badges.map((b) => {
                    const isMatched = matchesHighlightedSkill(b, highlightTokens);
                    return (
                      <span key={b} className={`tag-chip ${isMatched ? 'tag-chip-matched' : ''}`}>
                        {b}
                      </span>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Projects & Education (John's Portfolio Mode) */}
      {workspaceMode !== 'personal' && (
        <>
          <section style={{ marginBottom: '36px' }} aria-labelledby="selected-projects-heading">
            <h3 id="selected-projects-heading" style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '18px' }}>
              Selected Engineering Projects
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {PORTFOLIO_PROJECTS.map((proj, idx) => (
                <article key={idx} className="glass-panel timeline-card">
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginBottom: '14px'
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <h4 className="project-card-title">
                        <span>{proj.title}</span>
                        <span aria-hidden="true" className="inline-meta-sep" />
                        <span style={{ fontSize: '0.96rem', color: 'var(--accent-crimson)', fontWeight: 600 }}>{proj.role}</span>
                      </h4>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <a
                        href={sanitizeExternalUrl(proj.url, 'https://basiclanguage.school')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="social-link"
                        style={{ padding: '7px 14px', fontSize: '0.84rem' }}
                      >
                        <Globe size={14} aria-hidden="true" />
                        <span>{proj.domain}</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                      {proj.githubUrl && (
                        <a
                          href={sanitizeExternalUrl(proj.githubUrl, 'https://github.com/JohnBendfeldt')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="social-link"
                          aria-label={`View ${proj.title} source code on GitHub`}
                          style={{ padding: '7px 12px', fontSize: '0.84rem' }}
                        >
                          <GithubIcon size={14} />
                          <span>Source</span>
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  <ul style={{
                    paddingLeft: '18px',
                    margin: '0 0 18px 0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}>
                    {proj.bullets.map((bullet, bIdx) => (
                      <li key={bIdx} style={{
                        fontSize: '0.95rem',
                        color: 'var(--text-secondary)',
                        lineHeight: 1.65
                      }}>
                        {bullet}
                      </li>
                    ))}
                  </ul>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
                    {proj.badges.map((b) => (
                      <span key={b} className="tag-chip">
                        {b}
                      </span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section aria-labelledby="education-credentials-heading">
            <h3 id="education-credentials-heading" style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '18px' }}>
              Education & Credentials
            </h3>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: '16px'
            }}>
              {PORTFOLIO_CERTIFICATIONS.map((cert, idx) => (
                <article
                  key={idx}
                  className="glass-panel"
                  style={{
                    padding: '22px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div>
                    <div style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.75rem',
                      color: 'var(--text-muted)',
                      marginBottom: '6px'
                    }}>
                      {cert.date}
                    </div>
                    <h4 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', fontWeight: 700, marginBottom: '4px' }}>
                      {cert.title}
                    </h4>
                    <div style={{ fontSize: '0.88rem', color: 'var(--accent-crimson)', marginBottom: '6px', fontWeight: 600 }}>
                      {cert.issuer}
                    </div>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                    {cert.license}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      <AddRoleModal
        isOpen={isAddRoleOpen}
        onClose={() => setIsAddRoleOpen(false)}
        onAddRole={handleAddRole}
      />
    </div>
  );
};
