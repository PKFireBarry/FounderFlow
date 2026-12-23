"use client";

import { useUser } from '@clerk/nextjs';
import { useEffect, useState } from 'react';
import { collection, query, where, getDocs, deleteDoc, doc, orderBy, Timestamp } from 'firebase/firestore';
import { clientDb } from '../../lib/firebase/client';
import { OUTREACH_CHANGED } from '../../lib/followups';
import ConfirmationModal from './ConfirmationModal';

interface OutreachRecord {
  id: string;
  ownerUserId: string;
  contactId?: string;
  founderName: string;
  company: string;
  linkedinUrl?: string;
  email?: string;
  messageType: 'email' | 'linkedin';
  outreachType: 'job' | 'collaboration' | 'friendship';
  generatedMessage: string;
  stage: string;
  createdAt: any; // Can be Timestamp or other formats
  updatedAt: any; // Can be Timestamp or other formats
}

interface GroupedRecords {
  [key: string]: OutreachRecord[];
}

export default function ArchiveTab() {
  const { user } = useUser();
  const [outreachRecords, setOutreachRecords] = useState<OutreachRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<OutreachRecord | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<OutreachRecord | null>(null);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    const loadOutreachRecords = async () => {
      try {
        console.log("🔍 Loading outreach records for user:", user.id);
        console.log("🔍 User object:", user);
        
        // First, let's try to get all documents to see if there are any at all
        const allDocsQuery = query(collection(clientDb, "outreach_records"));
        const allSnapshot = await getDocs(allDocsQuery);
        console.log(`📊 Total outreach records in collection: ${allSnapshot.size}`);
        
        if (allSnapshot.size > 0) {
          console.log("📄 Sample records:");
          allSnapshot.docs.slice(0, 3).forEach(doc => {
            const data = doc.data();
            console.log(`  - ${doc.id}:`, {
              ownerUserId: data.ownerUserId,
              founderName: data.founderName,
              company: data.company,
              messageType: data.messageType
            });
          });
        }
        
        // Now try the filtered query
        const q = query(
          collection(clientDb, "outreach_records"),
          where("ownerUserId", "==", user.id)
        );
        const snapshot = await getDocs(q);
        
        console.log(`📊 Found ${snapshot.size} outreach records for user ${user.id}`);
        
        const records = snapshot.docs.map(doc => {
          const data = doc.data();
          console.log("📄 User's record:", doc.id, data);
          return {
            id: doc.id,
            ...data
          };
        }) as OutreachRecord[];
        
        // Sort manually by createdAt if available
        const sortedRecords = records.sort((a, b) => {
          if (!a.createdAt || !b.createdAt) return 0;
          const dateA = a.createdAt.toDate ? a.createdAt.toDate() : new Date(a.createdAt);
          const dateB = b.createdAt.toDate ? b.createdAt.toDate() : new Date(b.createdAt);
          return dateB.getTime() - dateA.getTime();
        });
        
        console.log("✅ Final sorted records:", sortedRecords.length);
        setOutreachRecords(sortedRecords);
      } catch (error) {
        console.error("❌ Error loading outreach records:", error);
        console.error("❌ Error details:", error);
      } finally {
        setLoading(false);
      }
    };

    loadOutreachRecords();
  }, [user?.id]);

  // Escape closes the open message. The delete dialog on top of it handles its own.
  useEffect(() => {
    if (!selectedRecord || recordToDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRecord(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedRecord, recordToDelete]);

  const deleteRecord = async (recordId: string) => {
    try {
      await deleteDoc(doc(clientDb, "outreach_records", recordId));
      window.dispatchEvent(new Event(OUTREACH_CHANGED));
      setOutreachRecords(prev => prev.filter(record => record.id !== recordId));
      setSelectedRecord(null);
    } catch (error) {
      console.error("Error deleting record:", error);
      // You could add a toast notification here instead of alert
    }
  };

  const handleDeleteClick = (record: OutreachRecord, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setRecordToDelete(record);
  };

  const confirmDelete = () => {
    if (recordToDelete) {
      deleteRecord(recordToDelete.id);
      setRecordToDelete(null);
    }
  };

  // Filter records based on search
  const filteredRecords = outreachRecords.filter(record => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      record.founderName.toLowerCase().includes(query) ||
      record.company.toLowerCase().includes(query) ||
      record.generatedMessage.toLowerCase().includes(query)
    );
  });

  // Group records by contact (founder + company)
  const groupedRecords: GroupedRecords = filteredRecords.reduce((acc, record) => {
    const key = `${record.founderName}-${record.company}`;
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(record);
    return acc;
  }, {} as GroupedRecords);

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Unknown date';
    
    let date: Date;
    if (timestamp.toDate && typeof timestamp.toDate === 'function') {
      // Firebase Timestamp
      date = timestamp.toDate();
    } else if (timestamp.seconds) {
      // Firebase Timestamp-like object
      date = new Date(timestamp.seconds * 1000);
    } else if (timestamp instanceof Date) {
      date = timestamp;
    } else if (typeof timestamp === 'string' || typeof timestamp === 'number') {
      date = new Date(timestamp);
    } else {
      return 'Invalid date';
    }
    
    return date.toLocaleDateString() + ' at ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getMessageTypeIcon = (type: string) => {
    if (type === 'email') {
      return (
        <svg className="w-4 h-4 text-green-400" fill="currentColor" viewBox="0 0 24 24">
          <path d="M2 6.75A2.75 2.75 0 0 1 4.75 4h14.5A2.75 2.75 0 0 1 22 6.75v10.5A2.75 2.75 0 0 1 19.25 20H4.75A2.75 2.75 0 0 1 2 17.25V6.75Z"/>
          <path d="m4 6 8 6 8-6" opacity=".35"/>
        </svg>
      );
    }
    return (
      <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 24 24">
        <path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM0 8h5v16H0zM8 8h4.8v2.2h.07c.67-1.2 2.3-2.46 4.74-2.46 5.07 0 6 3.34 6 7.68V24h-5V16.4c0-1.81-.03-4.14-2.52-4.14-2.52 0-2.91 1.97-2.91 4v7.74H8z"/>
      </svg>
    );
  };

  const getOutreachTypeBadge = (type: string) => {
    const badges = {
      job: 'border-[var(--wisteria)]/30 bg-[var(--wisteria)]/15 text-[var(--wisteria)]',
      collaboration: 'border-white/20 bg-white/10 text-[var(--lavender-web)]',
      friendship: 'border-green-500/30 bg-green-500/10 text-green-400'
    };
    return `rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badges[type as keyof typeof badges] || badges.job}`;
  };

  const getInitials = (record: OutreachRecord) =>
    (record.founderName || record.company || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('');

  const trashIcon = (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  );

  if (loading) {
    return (
      <div role="status" className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        <span className="sr-only">Loading</span>
        {[...Array(6)].map((_, i) => (
          <div key={i} className="rounded-2xl border border-white/10 bg-[#11121b] p-4">
            <div className="flex items-center gap-3">
              <div className="skeleton h-10 w-10 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-1/2" />
                <div className="skeleton h-3 w-1/3" />
              </div>
            </div>
            <div className="skeleton mt-4 h-24" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-white">Generated Content Archive</h1>
          <p className="text-sm text-[#ccceda]">
            All your generated outreach messages, organized by contact
          </p>
        </div>
        <span className="text-xs sm:text-sm text-[#ccceda]">
          {filteredRecords.length} message{filteredRecords.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Search */}
      <div className="relative">
        <svg className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#a9abb6]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        {/* paddingLeft is inline because the global input style would override the class */}
        <input
          type="search"
          aria-label="Search messages"
          placeholder="Search messages by contact or content..."
          className="focus-ring w-full rounded-lg border border-white/10 bg-[#141522] px-3 py-2 text-sm text-white placeholder-[#a9abb6]"
          style={{ paddingLeft: '2.25rem' }}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Content */}
      {Object.keys(groupedRecords).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-14 text-center">
          <div className="w-14 h-14 panel rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-6 h-6 text-[var(--wisteria)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-white mb-2">No messages found</h3>
          <p className="text-[#ccceda] max-w-sm mx-auto">
            {searchQuery ? 'Try adjusting your search terms.' : 'Generate some outreach messages to see them here.'}
          </p>
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} className="btn btn-ghost mt-6">
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {Object.entries(groupedRecords).map(([contactKey, records]) => {
            const contact = records[0]; // Get contact info from first record
            return (
              <div key={contactKey} className="min-w-0 rounded-2xl border border-white/10 bg-[#11121b] p-4">
                {/* Contact Header */}
                <div className="mb-3 flex items-center gap-3">
                  <div className="card-initials flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold">
                    {getInitials(contact)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold text-white">
                      {contact.founderName || 'Unknown Contact'}
                    </h3>
                    <p className="truncate text-sm text-[#ccceda]">{contact.company}</p>
                  </div>
                  <span className="shrink-0 text-xs text-[#a9abb6]">
                    {records.length} message{records.length !== 1 ? 's' : ''}
                  </span>
                </div>

                {/* Messages */}
                <div className="space-y-2">
                  {records.map((record) => (
                    <div
                      key={record.id}
                      role="button"
                      tabIndex={0}
                      className="focus-ring cursor-pointer rounded-xl border border-white/10 bg-white/[0.02] p-3 transition-colors hover:border-[var(--wisteria)]/40 hover:bg-white/[0.04]"
                      onClick={() => setSelectedRecord(record)}
                      onKeyDown={(e) => {
                        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setSelectedRecord(record);
                        }
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {getMessageTypeIcon(record.messageType)}
                          <span className="text-sm font-medium text-white capitalize">
                            {record.messageType}
                          </span>
                          <span className={getOutreachTypeBadge(record.outreachType)}>
                            {record.outreachType}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteClick(record, e)}
                          className="focus-ring shrink-0 rounded-lg p-1.5 text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                          aria-label="Delete message"
                        >
                          {trashIcon}
                        </button>
                      </div>
                      <div className="mb-1.5 text-xs text-[#a9abb6]">{formatDate(record.createdAt)}</div>
                      <p className="text-sm text-[#ccceda] line-clamp-2 break-words">
                        {record.generatedMessage}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Message Detail Modal */}
      {selectedRecord && (
        <div className="modal-backdrop !m-0 flex items-center justify-center p-3 sm:p-4" onClick={() => setSelectedRecord(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Message to ${selectedRecord.founderName || selectedRecord.company}`}
            className="modal-content flex max-h-[85vh] w-full max-w-2xl flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-white break-words">
                  {[selectedRecord.founderName, selectedRecord.company].filter(Boolean).join(' - ')}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {getMessageTypeIcon(selectedRecord.messageType)}
                  <span className="text-sm text-[#ccceda] capitalize">
                    {selectedRecord.messageType}
                  </span>
                  <span className={getOutreachTypeBadge(selectedRecord.outreachType)}>
                    {selectedRecord.outreachType}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#a9abb6] hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Message Content */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
              <pre className="whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-[#141522] p-4 font-sans text-sm leading-6 text-white">
                {selectedRecord.generatedMessage}
              </pre>
            </div>

            {/* Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-xs text-[#a9abb6] sm:px-6">
              <span>Generated on {formatDate(selectedRecord.createdAt)}</span>
              <button
                type="button"
                onClick={() => handleDeleteClick(selectedRecord)}
                className="focus-ring flex items-center gap-1 rounded-lg px-2 py-1 text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                {trashIcon}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!recordToDelete}
        onClose={() => setRecordToDelete(null)}
        onConfirm={confirmDelete}
        title="Delete Message"
        message={`Are you sure you want to delete this ${recordToDelete?.messageType} message to ${recordToDelete?.founderName} at ${recordToDelete?.company}? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
      />
    </div>
  );
}