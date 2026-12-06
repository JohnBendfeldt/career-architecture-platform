import React, { useState } from 'react';
import { Shield, FileText, X, Trash2, CheckCircle2 } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';
import { supabase, getOrInitSupabaseClient } from '../services/supabase';

export type LegalTab = 'privacy' | 'terms';

interface LegalModalProps {
  initialTab: LegalTab;
  onClose: () => void;
  onSwitchTab: (tab: LegalTab) => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ initialTab, onClose, onSwitchTab }) => {
  const [clearedData, setClearedData] = useState(false);

  const handleClearLocalData = async () => {
    const theme = localStorage.getItem('cap_theme');
    try {
      const client = supabase ?? (typeof getOrInitSupabaseClient === 'function' ? getOrInitSupabaseClient() : null);
      await client?.auth?.signOut?.();
    } catch {
      // ignore signOut errors during workspace reset
    }
    localStorage.clear();
    if (theme === 'light' || theme === 'dark') {
      localStorage.setItem('cap_theme', theme);
    }
    try {
      sessionStorage.removeItem('cap_google_oauth_nonce');
      sessionStorage.removeItem('cap_google_oauth_state');
      sessionStorage.clear();
    } catch {
      // ignore sessionStorage errors
    }
    setClearedData(true);
    setTimeout(() => {
      window.location.href = '/';
    }, 900);
  };

  return (
    <ModalDialog
      isOpen={true}
      onClose={onClose}
      labelledBy="legal-modal-title"
      maxWidth="720px"
      padding="0"
      zIndex={4500}
      dialogStyle={{
        maxHeight: '88vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {/* Modal Header & Tab Switcher */}
      <div style={{
        padding: '16px 24px',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        background: 'var(--bg-primary)'
      }}>
        <div className="segmented-control" role="group" aria-label="Legal document selector">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={initialTab === 'privacy'}
            onClick={() => onSwitchTab('privacy')}
          >
            <Shield size={14} aria-hidden="true" />
            <span>Privacy Policy</span>
          </button>

          <button
            type="button"
            className="segmented-btn"
            aria-pressed={initialTab === 'terms'}
            onClick={() => onSwitchTab('terms')}
          >
            <FileText size={14} aria-hidden="true" />
            <span>Terms of Service</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="icon-btn"
          aria-label="Close legal document"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Legal Content */}
      <div style={{
        padding: '28px 24px',
        overflowY: 'auto',
        fontSize: '0.88rem',
        color: 'var(--text-secondary)',
        lineHeight: 1.65
      }}>
        {initialTab === 'privacy' ? (
          <div>
            <div className="section-eyebrow" style={{ color: 'var(--accent-crimson)' }}>
              Effective Date: November 2026 • johnbendfeldt.com/privacy
            </div>
            <h2 id="legal-modal-title" style={{ fontSize: '1.45rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
              Privacy Policy — Career Architecture Platform (CAP / BJB)
            </h2>
            <p style={{ marginBottom: '16px' }}>
              The Career Architecture Platform (<strong>johnbendfeldt.com</strong>) is an interactive engineering portfolio and personal career sandbox created by <strong>John Bendfeldt</strong>. We respect your privacy and design all interactive features around minimal data collection and client-side transparency.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              1. OAuth Authentication (GitHub, Google, Microsoft)
            </h3>
            <p style={{ marginBottom: '14px' }}>
              When you choose to sign in via Supabase OAuth (using GitHub, Google, or Microsoft), we receive only your basic public profile metadata provided by your identity provider (display name, email address, and profile avatar URL) to initialize your personal workspace session. We never access your private repositories, emails, contacts, or cloud files, and we never sell or share your identity metadata with third parties.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              2. Personal Workspace &amp; Browser Storage
            </h3>
            <p style={{ marginBottom: '14px' }}>
              Customizations you make in Personal Workspace mode—such as your custom profile bio, vanity slug, custom goals, work history entries, and uploaded projects—are stored locally in your browser&apos;s <code>localStorage</code> so you can test and customize the platform without server-side tracking. You can wipe all locally stored workspace data at any time using the button below.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              3. AI Skill Extraction (Google Gemini API)
            </h3>
            <p style={{ marginBottom: '14px' }}>
              When you paste a job description or resume snippet into the <strong>AI Skill Pipeline</strong> and click <em>Extract Skills via AI</em>, that text is sent to our stateless serverless function (or Gemini API) solely to return an array of technical skill tags. Submitted text is processed in memory and is not logged or persisted in any database.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              4. Garmin FIT &amp; GPX Geospatial Telemetry
            </h3>
            <p style={{ marginBottom: '14px' }}>
              Preloaded cycling routes on this platform are protected by a strict <strong>400-meter residential privacy geofence</strong> that strips coordinates near private residences. When you upload your own <code>.FIT</code> or <code>.GPX</code> file in the Geospatial Visualizer, <code>.GPX</code> files are parsed directly in your browser and <code>.FIT</code> files are parsed statelessly in memory (or client-side fallback) for visualization—uploaded telemetry is never logged or persisted to disk or database.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              5. Self-Service Data Erasure &amp; Contact
            </h3>
            <p style={{ marginBottom: '16px' }}>
              You can sign out at any time or clear all local workspace state below. For any privacy questions or OAuth deletion requests, contact John Bendfeldt via{' '}
              <a
                href="https://linkedin.com/in/johnbendfeldt"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--accent-crimson)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '3px' }}
              >
                LinkedIn
              </a>{' '}
              or{' '}
              <a
                href="https://github.com/JohnBendfeldt"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--accent-crimson)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '3px' }}
              >
                GitHub
              </a>.
            </p>

            <div style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <strong>Manage Local Data:</strong> Reset all custom profiles, goals, roles, and session tokens stored in this browser.
              </div>
              <button
                type="button"
                onClick={handleClearLocalData}
                className="btn-danger-subtle"
              >
                {clearedData ? (
                  <>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>Workspace Reset! Reloading...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Clear My Local Workspace Data</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="section-eyebrow" style={{ color: 'var(--accent-crimson)' }}>
              Effective Date: November 2026 • johnbendfeldt.com/terms
            </div>
            <h2 id="legal-modal-title" style={{ fontSize: '1.45rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
              Terms of Service — Career Architecture Platform (CAP / BJB)
            </h2>
            <p style={{ marginBottom: '16px' }}>
              By accessing or using the Career Architecture Platform (<strong>johnbendfeldt.com</strong>), you agree to these Terms of Service.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              1. Purpose of the Platform
            </h3>
            <p style={{ marginBottom: '14px' }}>
              This application serves both as the official architectural portfolio of <strong>John Bendfeldt</strong> and as an interactive sandbox where visitors and engineers can explore live .NET 10, React 19, Gemini AI, and Garmin FIT geospatial features, or configure a personal career workspace.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              2. Acceptable Use &amp; User Content
            </h3>
            <p style={{ marginBottom: '14px' }}>
              You may use the Personal Workspace, AI Skill Extractor, and GPS Telemetry Visualizer for lawful personal, educational, or recruiting evaluation purposes. Do not submit sensitive personal data, confidential corporate secrets, or malicious payloads into text or file upload fields.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              3. Outbound Learning &amp; Third-Party Links
            </h3>
            <p style={{ marginBottom: '14px' }}>
              The AI Skill Pipeline generates curated search links to third-party educational platforms including YouTube and Udemy. We are not affiliated with those third-party course providers and are not responsible for external site content or availability.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              4. Intellectual Property
            </h3>
            <p style={{ marginBottom: '14px' }}>
              The platform architecture, CAP/BJB brand mark, verified portfolio case studies, and source code are the work of John Bendfeldt. Any custom resume text, goals, or GPX/FIT telemetry files you input into your own personal workspace remain 100% yours.
            </p>

            <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginTop: '18px', marginBottom: '6px' }}>
              5. &quot;As-Is&quot; Demonstration Warranty Disclaimer
            </h3>
            <p style={{ marginBottom: '6px' }}>
              This platform is provided &quot;as is&quot; without warranties of any kind. Local browser storage (<code>localStorage</code>) may be cleared if you clear your browser cache.
            </p>
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div style={{
        padding: '14px 24px',
        borderTop: '1px solid var(--border-subtle)',
        background: 'var(--bg-primary)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px'
      }}>
        <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
          CAP / BJB • Career Architecture Platform by John Bendfeldt
        </span>
        <button type="button" onClick={onClose} className="btn-primary" style={{ padding: '7px 18px', fontSize: '0.82rem' }}>
          Done
        </button>
      </div>
    </ModalDialog>
  );
};

