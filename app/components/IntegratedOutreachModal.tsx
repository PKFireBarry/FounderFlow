"use client";

import { useEffect, useState, type ChangeEvent } from 'react';
import GenerationLoadingOverlay from './GenerationLoadingOverlay';
import { OUTREACH_CHANGED } from '../../lib/followups';
import { isValidActionableUrl } from '../../lib/url-validation';

interface JobData {
  company?: string;
  company_info?: string;
  name?: string;
  role?: string;
  looking_for?: string;
  company_url?: string;
  url?: string;
  apply_url?: string;
  linkedinurl?: string;
  email?: string;
  published?: any;
}

interface IntegratedOutreachModalProps {
  jobData: JobData;
  userProfile: unknown;
  onClose: () => void;
  /** When set, the modal pre-populates with this message (used by the onboarding tour demo). */
  demoMessage?: string;
}

export default function IntegratedOutreachModal({ jobData, onClose, demoMessage }: IntegratedOutreachModalProps) {
  const [outreachType, setOutreachType] = useState<'job' | 'collaboration' | 'friendship'>('job');
  const [messageType, setMessageType] = useState<'email' | 'linkedin'>('email');
  const [generatedMessage, setGeneratedMessage] = useState(demoMessage ?? '');
  const [editedMessage, setEditedMessage] = useState(demoMessage ?? '');
  const [isEditing, setIsEditing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // "Copied" goes back to "Copy" after a moment
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  // Helper to derive initials for the card avatar
  const getInitials = () => {
    const source = (jobData.name || jobData.company || '').trim();
    if (!source) return '';
    const parts = source.split(/\s+/).slice(0, 2);
    return parts.map(p => p[0]?.toUpperCase() ?? '').join('');
  };

  const generateOutreach = async () => {
    setIsGenerating(true);
    setError('');
    setIsSaved(false);
    
    try {
      const response = await fetch('/api/generate-outreach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jobData,
          outreachType,
          messageType,
          saveToDatabase: false // Don't auto-save
        }),
      });

      if (!response.ok) {
        // Missing resume or profile: the server says what to do, so show it.
        const body = await response.json().catch(() => null);
        if ((response.status === 400 || response.status === 404) && body?.error) {
          setError(`${body.error} Add it under Dashboard > Context Settings.`);
          return;
        }
        throw new Error('Failed to generate outreach message');
      }

      const data = await response.json();
      setGeneratedMessage(data.message);
      setEditedMessage(data.message); // Initialize edited version
      setIsEditing(false); // Start in view mode
    } catch (err) {
      setError('Failed to generate message. Please try again.');
      console.error('Error generating outreach:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const saveToBoard = async () => {
    const messageToSave = editedMessage || generatedMessage;
    if (!messageToSave) return;
    
    setIsSaving(true);
    setError('');
    
    try {
      const response = await fetch('/api/save-outreach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jobData,
          outreachType,
          messageType,
          generatedMessage: messageToSave
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save outreach to board');
      }

      setIsSaved(true);
      window.dispatchEvent(new Event(OUTREACH_CHANGED));
    } catch (err) {
      setError('Failed to save to board. Please try again.');
      console.error('Error saving outreach:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const copyToClipboard = async () => {
    const messageToCopy = editedMessage || generatedMessage;
    try {
      await navigator.clipboard.writeText(messageToCopy);
      setCopied(true);
    } catch (err) {
      setError('Could not copy the message. Please select the text and copy it yourself.');
      console.error('Error copying message:', err);
    }
  };

  const handleEditToggle = () => {
    if (isEditing) {
      // Save the changes when exiting edit mode
      setIsEditing(false);
    } else {
      // Enter edit mode
      setIsEditing(true);
    }
  };

  const handleResetToOriginal = () => {
    setEditedMessage(generatedMessage);
  };

  // Generated emails start with their own "Subject: ..." line. The preview shows it once, above the message.
  const currentMessage = editedMessage || generatedMessage;
  const subject = messageType === 'email'
    ? currentMessage.match(/^\s*Subject:[ \t]*(.+)/i)?.[1].trim() ?? ''
    : '';
  const messageBody = subject
    ? currentMessage.replace(/^\s*Subject:.*(\r?\n)*/i, '')
    : currentMessage;
  const recipient = messageType === 'email' && jobData.email && jobData.email.toLowerCase() !== 'n/a' ? jobData.email : '';
  const roles = (jobData.role || '').split(',').map(r => r.trim()).filter(Boolean);
  // Listings hold blanks as "N/A" text, so only link what really leads somewhere.
  const usable = (v: string | undefined, context: string) => (v && isValidActionableUrl(v, { context }) ? v : null);
  const links = {
    linkedin: usable(jobData.linkedinurl, 'linkedin_url'),
    email: jobData.email?.includes('@') ? jobData.email : null,
    careers: jobData.url !== jobData.apply_url ? usable(jobData.url, 'careers_url') : null,
    website: usable(jobData.company_url, 'company_url'),
    apply: usable(jobData.apply_url, 'apply_url'),
  };
  const hasContactLinks = Object.values(links).some(Boolean);
  // Setup beside the message on wide screens. The tour's card needs that space, so its demo stays narrow.
  const sideBySide = Boolean(generatedMessage) && !demoMessage;

  const messageHeader = (recipient || subject) ? (
    <div className="mb-3 grid gap-1.5 border-b border-white/10 pb-3 text-[13px] text-neutral-300">
      {recipient && <div className="break-all"><span className="font-semibold">To:</span> <span>{recipient}</span></div>}
      {subject && <div className="break-words"><span className="font-semibold">Subject:</span> {subject}</div>}
    </div>
  ) : null;

  const outreachTypeLabels = {
    job: 'Job Application',
    collaboration: 'Collaboration/Partnership',
    friendship: 'Networking/Friendship'
  };

  return (
    <>
      {/* Loading Overlay - shown during generation */}
      <GenerationLoadingOverlay isLoading={isGenerating} />

      {/* Modal - HIDDEN during generation so overlay is visible */}
      {!isGenerating && (
        <div
          className="modal-backdrop flex items-center justify-center p-2 sm:p-4"
          onClick={onClose}
        >
        <div
          data-tour="tour-outreach-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Create Outreach"
          className={`modal-content flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col text-neutral-100 sm:max-h-[90vh] ${sideBySide ? 'xl:max-w-6xl' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-4 sm:px-6">
          <h3 className="text-lg font-semibold">Create Outreach</h3>
          <button
            onClick={onClose}
            className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-[#141522]"
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4"><path d="M6.225 4.811 4.811 6.225 10.586 12l-5.775 5.775 1.414 1.414L12 13.414l5.775 5.775 1.414-1.414L13.414 12l5.775-5.775-1.414-1.414L12 10.586 6.225 4.811Z"/></svg>
          </button>
        </div>

        {/* Body */}
        <div className={`grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-4 py-5 sm:px-6 ${sideBySide ? 'xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:gap-8' : ''}`}>
          {/* Who it is for and what kind of message */}
          <div className="grid min-w-0 content-start gap-5">
          {/* Contact summary */}
          <section className={`grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-[#141522] p-4 sm:grid-cols-2 sm:p-5 ${sideBySide ? 'xl:grid-cols-1' : ''}`}>
            {/* Header with Avatar and Company Info */}
            <div className={`flex items-start gap-3 sm:col-span-2 ${sideBySide ? 'xl:col-span-1' : ''}`}>
              <div className="card-initials flex h-12 w-12 items-center justify-center rounded-xl overflow-hidden flex-shrink-0" style={{
                background: 'rgba(5,32,74,.20)',
                color: 'var(--lavender-web)',
                border: '1px solid var(--oxford-blue)'
              }}>
                <span className="font-semibold">{getInitials()}</span>
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-lg font-semibold text-white mb-1 break-words">{jobData.company || "Unknown Company"}</h4>
                {jobData.company_info && (
                  <div className="text-[13px] text-neutral-300 mb-2 line-clamp-3" title={jobData.company_info}>
                    {jobData.company_info}
                  </div>
                )}
                {jobData.published && jobData.published.toDate && (
                  <div className="text-xs text-neutral-400">
                    <span>{new Date(jobData.published.toDate()).toLocaleDateString()} • {(() => {
                      const now = new Date();
                      const published = jobData.published.toDate();
                      const diffMs = now.getTime() - published.getTime();
                      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                      const diffWeeks = Math.floor(diffDays / 7);
                      const diffMonths = Math.floor(diffDays / 30);
                      
                      if (diffDays < 1) return 'today';
                      if (diffDays === 1) return '1 day ago';
                      if (diffDays < 7) return `${diffDays} days ago`;
                      if (diffWeeks === 1) return '1 week ago';
                      if (diffWeeks < 4) return `${diffWeeks} weeks ago`;
                      if (diffMonths === 1) return '1 month ago';
                      return `${diffMonths} months ago`;
                    })()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Contact Name */}
            {jobData.name && jobData.name !== jobData.company && (
              <div>
                <span className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">Contact</span>
                <div className="text-sm font-medium text-neutral-100 break-words mt-1">{jobData.name}</div>
              </div>
            )}

            {/* Role */}
            {roles.length > 0 && (
              <div>
                <span className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">Role</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {roles.map((singleRole, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
                      style={{
                        border: '1px solid rgba(180,151,214,.3)',
                        background: 'rgba(180,151,214,.12)',
                        color: 'var(--wisteria)'
                      }}
                    >
                      {singleRole}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Contact Info */}
            {hasContactLinks && (
            <div>
              <div className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider mb-1">Contact Info</div>
              <div className="flex flex-wrap gap-1.5">
                {links.linkedin && (
                  <a href={links.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#141522] px-2.5 py-1.5 hover:border-white/20 hover:bg-[#1c1d30] transition-colors text-xs" aria-label="LinkedIn profile">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3 text-blue-400"><path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM0 8h5v16H0zM8 8h4.8v2.2h.07c.67-1.2 2.3-2.46 4.74-2.46 5.07 0 6 3.34 6 7.68V24h-5V16.4c0-1.81-.03-4.14-2.52-4.14-2.52 0-2.91 1.97-2.91 4v7.74H8z"/></svg>
                    LinkedIn
                  </a>
                )}
                {links.email && (
                  <a href={`mailto:${links.email}`} className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#141522] px-2.5 py-1.5 hover:border-white/20 hover:bg-[#1c1d30] transition-colors text-xs" aria-label="Email">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3 text-green-400"><path d="M2 6.75A2.75 2.75 0 0 1 4.75 4h14.5A2.75 2.75 0 0 1 22 6.75v10.5A2.75 2.75 0 0 1 19.25 20H4.75A2.75 2.75 0 0 1 2 17.25V6.75Z"/><path d="m4 6 8 6 8-6" opacity=".35"/></svg>
                    Email
                  </a>
                )}
                {/* Roles/Careers URL */}
                {links.careers && (
                  <a href={links.careers.startsWith('http') ? links.careers : `https://${links.careers}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 hover:bg-purple-100 dark:border-purple-500/30 dark:bg-purple-500/10 dark:hover:bg-purple-500/20 transition-colors text-xs text-purple-700 dark:text-purple-400" aria-label="Careers">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3"><path d="M10 6h4a2 2 0 0 1 2 2v1h-8V8a2 2 0 0 1 2-2Zm-4 5h12a2 2 0 0 1 2 2v6H4v-6a2 2 0 0 1 2-2Z"/></svg>
                    Careers
                  </a>
                )}
                {/* Company Website */}
                {links.website && (
                  <a href={links.website.startsWith('http') ? links.website : `https://${links.website}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#141522] px-2.5 py-1.5 hover:border-white/20 hover:bg-[#1c1d30] transition-colors text-xs" aria-label="Website">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3 text-neutral-400">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                    </svg>
                    Website
                  </a>
                )}
                {/* Apply URL */}
                {links.apply && (
                  <a href={links.apply.startsWith('http') ? links.apply : `https://${links.apply}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 hover:bg-green-100 dark:border-green-500/30 dark:bg-green-500/10 dark:hover:bg-green-500/20 transition-colors text-xs text-green-700 dark:text-green-400" aria-label="Apply">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3">
                      <path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>
                    </svg>
                    Apply
                  </a>
                )}
              </div>
            </div>
            )}

            {/* Looking For */}
            {jobData.looking_for && (
              <div>
                <div className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider mb-1">Looking for</div>
                <div className="flex flex-wrap gap-1.5">
                  {String(jobData.looking_for)
                    .split(/[,;]/)
                    .map(t => t.trim())
                    .filter(Boolean)
                    .map((t, i) => (
                      <span key={i} className="tag inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] leading-tight">{t}</span>
                    ))}
                </div>
              </div>
            )}
          </section>

          {/* Outreach type + channel — wrapped for tour spotlight */}
          <div data-tour="tour-modal-setup" className="grid gap-5">
          {/* Outreach type radios (panel style) */}
          <section className="grid gap-2">
            <label className="text-sm font-medium">Outreach type</label>
            <div className={`grid grid-cols-1 gap-2 sm:grid-cols-3 ${sideBySide ? 'xl:grid-cols-1' : ''}`}>
              {Object.entries(outreachTypeLabels).map(([key, label]) => (
                <label key={key} className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm panel ${outreachType === key ? 'border-[var(--wisteria)]/50! bg-[var(--wisteria)]/10!' : 'hover:border-white/20!'}`}>
                  <input
                    type="radio"
                    name="outreachType"
                    value={key}
                    checked={outreachType === key}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setOutreachType(e.target.value as 'job' | 'collaboration' | 'friendship')}
                    className="shrink-0 accent-[var(--wisteria)]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </section>

          {/* Channel segmented control */}
          <section className="grid gap-2">
            <label className="text-sm font-medium">Channel</label>
            <div className="segmented inline-flex w-fit overflow-hidden rounded-xl border border-white/10 text-sm bg-[#141522]">
              <input
                id="ch-email"
                type="radio"
                name="channel"
                checked={messageType === 'email'}
                onChange={() => setMessageType('email')}
              />
              <label htmlFor="ch-email" className="px-5 py-2">Email</label>
              <input
                id="ch-linkedin"
                type="radio"
                name="channel"
                checked={messageType === 'linkedin'}
                onChange={() => setMessageType('linkedin')}
              />
              <label htmlFor="ch-linkedin" className="px-5 py-2">LinkedIn</label>
            </div>
          </section>

          </div>{/* end tour-modal-setup */}
          </div>{/* end setup column */}

          {(error || generatedMessage) && (
          <div className="grid min-w-0 content-start gap-5">

          {/* Error (shown even when no preview) */}
          {error && (
            <div className="p-3 bg-folly/10 border border-folly/40 rounded-lg">
              <div className="flex items-center gap-2 text-folly text-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {error}
              </div>
            </div>
          )}

          {/* Message preview (only after message is generated) */}
          {generatedMessage && (
            <section data-tour="tour-modal-result" className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">
                  {isEditing ? 'Edit Message' : 'Message Preview'}
                </h4>
                <div className="flex items-center gap-2">
                  {!isSaved && !isEditing && (
                    <div className="flex items-center gap-1 text-xs text-neutral-400">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>Not saved to board yet</span>
                    </div>
                  )}
                  <button
                    onClick={handleEditToggle}
                    className="focus-ring rounded-lg px-2 py-1 text-xs font-medium border border-white/20 text-neutral-300 hover:bg-white/5 transition-colors flex items-center gap-1"
                  >
                    {isEditing ? (
                      <>
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Done
                      </>
                    ) : (
                      <>
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        Edit
                      </>
                    )}
                  </button>
                </div>
              </div>

              {isEditing ? (
                /* Edit Mode */
                <div className="grid gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#141522] p-4">
                    {messageHeader}
                    <textarea
                      value={editedMessage}
                      onChange={(e) => setEditedMessage(e.target.value)}
                      rows={messageType === 'email' ? 12 : 8}
                      className="w-full bg-transparent border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-400 focus:outline-none resize-y"
                      placeholder="Edit your message..."
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      onClick={handleResetToOriginal}
                      className="focus-ring rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors flex items-center gap-1"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Reset to Original
                    </button>
                    <div className="text-xs text-neutral-400">
                      {editedMessage.length} characters
                    </div>
                  </div>
                </div>
              ) : (
                /* View Mode */
                <div className="rounded-xl border border-white/10 bg-[#141522] p-4 text-[15px] leading-7 text-neutral-100 sm:p-5">
                  {messageHeader}
                  <div className="whitespace-pre-wrap break-words">{messageBody}</div>
                </div>
              )}

              {!isSaved && !isEditing && (
                <div className="p-3 rounded-lg border border-[var(--wisteria)]/30 bg-[var(--wisteria)]/10">
                  <div className="flex items-start gap-2">
                    <svg className="w-4 h-4 text-[var(--wisteria)] mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-xs text-[#ccceda]">
                      This message is ready to copy and send. Click "Edit" to customize it further, or "Save to Board" to add it to your outreach pipeline.
                    </p>
                  </div>
                </div>
              )}

              {editedMessage && editedMessage !== generatedMessage && !isEditing && (
                <div className="p-3 rounded-lg border border-amber-500/20 bg-amber-500/10">
                  <div className="flex items-start gap-2">
                    <svg className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    <p className="text-xs text-amber-300">
                      You've customized this message. The edited version will be used when copying or saving.
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          </div>
          )}
        </div>

          {/* Modal actions: always in view under the scrolling part */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 sm:px-6 sm:py-4">
            <button onClick={onClose} className="focus-ring rounded-xl btn-ghost px-3 py-2 text-sm font-medium">Close</button>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={generateOutreach}
                disabled={isGenerating}
                className="focus-ring rounded-xl px-3.5 py-2 text-sm font-semibold btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGenerating ? 'Generating…' : 'Generate'}
              </button>
              {generatedMessage && (
                <>
                  <button
                    onClick={copyToClipboard}
                    className="focus-ring rounded-xl px-3.5 py-2.5 text-sm font-semibold"
                    style={{ border: '1px solid rgba(225,226,239,.30)', background: 'rgba(225,226,239,.12)', color: 'var(--lavender-web)' }}
                  >
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    onClick={saveToBoard}
                    disabled={isSaving || isSaved}
                    className="focus-ring rounded-xl px-3.5 py-2.5 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ 
                      border: isSaved ? '1px solid rgba(98,201,141,.30)' : '1px solid rgba(180,151,214,.30)', 
                      background: isSaved ? 'rgba(98,201,141,.12)' : 'rgba(180,151,214,.12)', 
                      color: isSaved ? 'rgb(98,201,141)' : 'var(--wisteria)' 
                    }}
                  >
                    {isSaving ? 'Saving…' : isSaved ? '✓ Saved' : 'Save to Board'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
        </div>
      )}
    </>
  );
}