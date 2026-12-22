'use client';

import { useState, useEffect } from 'react';

export default function KanbanDemo() {
  const [demoItems, setDemoItems] = useState<any[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<any>(null);
  const [showModal, setShowModal] = useState(false);
  const [currentDemoTab, setCurrentDemoTab] = useState('email');

  useEffect(() => {
    const DEMO_KEY = 'home-kanban-demo-v2';

    const processDemoData = () => {
      const demoSeed = [
        { id: 'h1', name: 'Alex Rivera', role: 'Founder', company: 'DataFlow AI', initials: 'AR', stage: 'sent', channel: 'email', type: 'Job Opportunity', subject: 'Senior Frontend Engineer Position - DataFlow AI', message: `Hi Alex,\n\nI hope this message finds you well. I came across DataFlow AI and was really impressed by your approach to democratizing data analytics through AI.\n\nI'm a senior frontend engineer with 5+ years of experience in React, TypeScript, and modern web technologies. I've built scalable user interfaces for fintech and AI companies, and I'm particularly excited about the intersection of AI and user experience.\n\nYour recent Series A funding and the team's background in ML engineering caught my attention. I'd love to learn more about your frontend engineering needs and discuss how I could contribute to DataFlow AI's mission.\n\nWould you be open to a brief conversation this week?\n\nBest regards,\nJordan`, email: 'alex@dataflow-ai.com', linkedin: 'https://linkedin.com/in/alexrivera' },
        { id: 'h2', name: 'Priya Shah', role: 'CTO', company: 'HealthTech Labs', initials: 'PS', stage: 'sent', channel: 'email', type: 'Collaboration', subject: 'Potential Partnership Opportunity', message: `Hi Priya,\n\nI've been following HealthTech Labs' work in digital health solutions and was impressed by your recent FDA approval for the remote monitoring platform.\n\nI'm working on an open-source project for healthcare data visualization that could complement your platform. I believe there might be synergies between our approaches to patient data presentation.\n\nWould you be interested in a quick call to explore potential collaboration opportunities?\n\nLooking forward to hearing from you,\nSam`, email: 'priya@healthtech-labs.com', linkedin: 'https://linkedin.com/in/priyashah' },
        { id: 'h3', name: 'Ben Lee', role: 'Founder', company: 'GreenTech Solutions', initials: 'BL', stage: 'responded', channel: 'email', type: 'Job Opportunity', subject: 'Re: Backend Developer Position', message: `Hi Ben,\n\nThanks for reaching out about the backend developer position at GreenTech Solutions. Your sustainability-focused mission really resonates with me.\n\nI have 4 years of experience building scalable APIs with Node.js, Python, and cloud platforms. I'm particularly interested in how technology can address climate challenges.\n\nCould we schedule a call next week to discuss the role further?\n\nBest,\nCasey`, email: 'ben@greentech-solutions.com', linkedin: 'https://linkedin.com/in/benlee' },
        { id: 'h4', name: 'Mina Okafor', role: 'Head of Eng', company: 'CloudSecure', initials: 'MO', stage: 'connected', channel: 'linkedin', type: 'Networking', subject: 'Thanks for connecting!', message: `Hey Mina!\n\nThanks for accepting my connection request! Just read your post about CloudSecure's zero-trust architecture migration - brilliant insights on the implementation challenges.\n\nI'm also in the security space and would love to chat about modern security practices sometime. Always valuable to connect with fellow security engineers who really get it.\n\nDrop me a line if you're ever up for grabbing coffee or jumping on a quick call!`, email: 'mina@cloudsecure.io', linkedin: 'https://linkedin.com/in/minaokafor' },
        { id: 'h5', name: 'David Chen', role: 'Founder', company: 'MobileTech Inc', initials: 'DC', stage: 'sent', channel: 'linkedin', type: 'Job Opportunity', subject: 'Mobile Engineer Opportunity', message: `Hi David!\n\nSaw your post about MobileTech Inc's recent app launch hitting 100K+ downloads - that's incredible growth!\n\nI'm a mobile engineer specializing in React Native and Flutter. Your cross-platform approach really caught my attention, especially how you've scaled user engagement.\n\nWould love to connect and learn more about your engineering team's roadmap. Any openings for senior mobile talent?\n\nCheers!`, email: 'david@mobiletech.com', linkedin: 'https://linkedin.com/in/davidchen' },
        { id: 'h6', name: 'Sarah Johnson', role: 'CTO', company: 'EdTech Pro', initials: 'SJ', stage: 'responded', channel: 'linkedin', type: 'Collaboration', subject: 'Following up on EdTech chat', message: `Hey! Thanks for connecting\n\nReally enjoyed our brief exchange about personalized learning algorithms. Your insights on adaptive AI in education were spot-on.\n\nI've been working on some similar research that might complement what EdTech Pro is building. Would you be up for a quick coffee chat or video call?\n\nAlways great to meet fellow EdTech innovators!`, email: 'sarah@edtech-pro.com', linkedin: 'https://linkedin.com/in/sarahjohnson' }
      ];

      localStorage.removeItem('home-kanban-demo-v1');
      try {
        const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || '[]');
        const items = Array.isArray(raw) && raw.length && raw[0].channel ? raw : [...demoSeed];
        setDemoItems(items);
      } catch { setDemoItems([...demoSeed]); }
    };

    const id = setTimeout(processDemoData, 100);
    return () => clearTimeout(id);
  }, []);

  // Demo kanban handlers
  const saveDemoItems = (items: any[]) => {
    try { localStorage.setItem('home-kanban-demo-v2', JSON.stringify(items)); setDemoItems(items); } catch { }
  };

  const handleDragStart = (e: React.DragEvent, itemId: string) => {
    e.dataTransfer.setData('text/plain', itemId);
    e.dataTransfer.effectAllowed = 'move';
    (e.target as HTMLElement).classList.add('dragging');
  };
  const handleDragEnd = (e: React.DragEvent) => { (e.target as HTMLElement).classList.remove('dragging'); };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add('drop-target'); };
  const handleDragLeave = (e: React.DragEvent) => { (e.currentTarget as HTMLElement).classList.remove('drop-target'); };
  const handleDrop = (e: React.DragEvent, newStage: string) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove('drop-target');
    const itemId = e.dataTransfer.getData('text/plain');
    saveDemoItems(demoItems.map(item => item.id === itemId ? { ...item, stage: newStage } : item));
  };

  const EMAIL_STAGES = ['sent', 'responded', 'in_talks', 'interviewing'];
  const LINKEDIN_STAGES = ['sent', 'responded', 'connected', 'ghosted'];
  const STAGE_DISPLAY_NAMES: Record<string, string> = { sent: 'Sent', responded: 'Responded', in_talks: 'In Talks', interviewing: 'Interviewing', connected: 'Connected', ghosted: 'Ghosted' };

  const handleCardClick = (item: any) => { setSelectedMessage(item); setShowModal(true); };

  const renderDemoCard = (item: any) => (
    <article
      key={item.id}
      className="kanban-card rounded-xl text-sm select-none cursor-pointer"
      draggable
      onDragStart={(e) => handleDragStart(e, item.id)}
      onDragEnd={handleDragEnd}
      onClick={() => handleCardClick(item)}
    >
      <div className="flex items-start gap-2">
        <div className="card-initials flex h-8 w-8 items-center justify-center rounded-lg text-xs flex-shrink-0">{item.initials}</div>
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="flex items-start justify-between gap-1 mb-1">
            <h3 className="truncate text-[12px] font-semibold leading-tight text-white">{item.name}</h3>
            <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide role-badge-founder flex-shrink-0">{item.role}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1 mb-2">
            <span className="tag inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] leading-none">{item.type}</span>
            <span className="text-[10px] text-neutral-400">• {item.channel === 'email' ? 'Email' : 'LinkedIn'}</span>
          </div>
          <button className="w-full text-left rounded-lg panel px-2 py-1.5 hover:bg-[#18192a] mb-2" onClick={(e) => { e.stopPropagation(); handleCardClick(item); }}>
            <div className="truncate text-[11px] font-semibold text-white leading-tight">{item.subject}</div>
            <div className="mt-0.5 line-clamp-2 text-[10px] text-neutral-300 leading-tight">{item.message?.length > 80 ? item.message.slice(0, 79) + '…' : item.message}</div>
          </button>
          <div className="flex items-center gap-1 text-[10px] text-neutral-400">
            <span className="rounded px-1.5 py-0.5 panel text-[9px]">Demo</span>
            <span className="text-neutral-500">•</span>
            <span className="text-[9px]">{item.company}</span>
          </div>
        </div>
      </div>
    </article>
  );

  return (
    <>
      {/* ==================== KANBAN — Merged Section ==================== */}
      <section id="kanban-demo" className="hidden lg:block mx-auto max-w-7xl px-4 py-16 sm:py-24" role="region" aria-labelledby="demo-heading">
        <div className="text-center mb-6">
          <h2 id="demo-heading" className="font-display text-3xl sm:text-4xl text-white" style={{ lineHeight: '1.15', letterSpacing: '-0.02em' }}>
            See It In Action
          </h2>
          <p className="mt-4 text-neutral-400 max-w-2xl mx-auto text-base">
            Track conversations with a visual kanban board.{' '}
            <span className="inline-flex items-center gap-1.5 text-[var(--wisteria)]">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" /></svg>
              Try dragging a card
            </span>
          </p>
          {/* Inline benefit pills */}
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {['Visual relationship tracking', 'Manual status updates', 'Email + LinkedIn in one CRM'].map((pill) => (
              <span key={pill} className="pill rounded-full px-4 py-1.5 text-xs font-medium text-neutral-300">{pill}</span>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 mt-8">
          {/* Demo Tabs */}
          <div className="mb-6">
            <div role="tablist" aria-label="Demo outreach channels" className="inline-flex rounded-xl bg-[#141522] ring-1 ring-white/10 p-1 text-sm shadow-lg">
              <button role="tab" aria-selected={currentDemoTab === 'email'} className={`tab-btn focus-ring rounded-lg px-4 py-2 font-semibold ${currentDemoTab === 'email' ? 'bg-[var(--lavender-web)] text-[#0f1018] shadow-md' : 'text-neutral-200 hover:text-white'}`} style={{ transition: 'all var(--transition-fast)' }} onClick={() => setCurrentDemoTab('email')}>Email Board</button>
              <button role="tab" aria-selected={currentDemoTab === 'linkedin'} className={`tab-btn focus-ring rounded-lg px-4 py-2 font-semibold ${currentDemoTab === 'linkedin' ? 'bg-[var(--lavender-web)] text-[#0f1018] shadow-md' : 'text-neutral-200 hover:text-white'}`} style={{ transition: 'all var(--transition-fast)' }} onClick={() => setCurrentDemoTab('linkedin')}>LinkedIn Board</button>
            </div>
            <span className="ml-4 text-sm text-neutral-500 hidden xl:inline">Click cards to view messages • Drag between stages</span>
          </div>

          {/* Kanban board */}
          <div className="kanban-container">
            <div className="kanban-board columns-4">
              {(currentDemoTab === 'email' ? EMAIL_STAGES : LINKEDIN_STAGES).map(stage => (
                <div key={stage} className="kanban-col rounded-2xl" data-stage={stage} data-channel={currentDemoTab}>
                  <div className="kanban-col-header flex items-center justify-between rounded-t-2xl">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded brand-badge text-[10px] font-bold">{stage[0].toUpperCase()}</span>
                      <span className="text-[12px] font-semibold text-white">{STAGE_DISPLAY_NAMES[stage] || stage}</span>
                    </div>
                    <span className="text-[10px] text-neutral-400">{demoItems.filter(item => item.stage === stage && item.channel === currentDemoTab).length}</span>
                  </div>
                  <div className="p-1.5 flex flex-col gap-2 flex-1 min-h-[300px]" onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={(e) => handleDrop(e, stage)}>
                    {demoItems.filter(item => item.stage === stage && item.channel === currentDemoTab).map(renderDemoCard)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Demo Message Modal */}
      {showModal && selectedMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-auto modal-backdrop" style={{ background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'var(--blur-lg)' }} onClick={() => setShowModal(false)}>
          <div className="relative w-full max-w-3xl max-h-[90vh] mx-4 bg-[#0f1015] border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-scale-in" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg card-initials text-white font-bold">{selectedMessage.initials}</div>
                <div>
                  <h2 className="text-xl font-semibold text-white">{selectedMessage.name}</h2>
                  <div className="flex items-center gap-2 text-sm text-neutral-400">
                    <span>{selectedMessage.role}</span><span>•</span><span>{selectedMessage.company}</span><span>•</span>
                    <span className="inline-flex items-center gap-1">
                      {selectedMessage.channel === 'email' ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                      ) : (
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
                      )}
                      {selectedMessage.channel === 'email' ? 'Email' : 'LinkedIn'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="tag inline-flex items-center rounded-full px-2 py-0.5 text-[11px]">{selectedMessage.type}</span>
                <button className="focus-ring rounded-lg px-3 py-2 text-sm font-semibold btn-primary" onClick={() => setShowModal(false)}>Close</button>
              </div>
            </div>
            <div className="px-6 py-3 border-b border-white/10 bg-white/5">
              <div className="flex items-center gap-3 text-sm">
                <div className="flex items-center gap-1"><svg className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg><span className="text-neutral-300">{selectedMessage.email}</span></div>
                <div className="flex items-center gap-1"><svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg><span className="text-blue-400">LinkedIn Profile</span></div>
                <span className="px-2 py-1 rounded-md bg-green-500/20 text-green-400 text-xs font-medium">Demo Data</span>
              </div>
            </div>
            <div className="p-6">
              <div className="mb-4">
                <h3 className="text-lg font-semibold text-white mb-2">{selectedMessage.subject}</h3>
                <div className="text-sm text-neutral-400 mb-4">Outreach Type: {selectedMessage.type} • Channel: {selectedMessage.channel === 'email' ? 'Email' : 'LinkedIn Message'}</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <div className="text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">{selectedMessage.message}</div>
              </div>
              <div className="mt-4 text-xs text-neutral-500"><strong>Note:</strong> This is demo data. Upgrade to Pro to access real founder contact information and AI-powered message generation.</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
