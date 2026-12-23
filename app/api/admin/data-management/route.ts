import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { getVerifiedPrimaryEmail, isAdminEmail } from '@/lib/admin-auth';
import { db, collection, getDocs, getDoc, doc, deleteDoc, setDoc, Timestamp, query, orderBy } from '@/lib/firebase/server';
import { deriveCompanySlug } from '../../../../lib/company-slug';
import { submitUrlsToIndexNow } from '../../../../lib/indexnow';
import { blockedOnPreview } from '@/lib/preview';

// Admin email - replace with your actual email

interface EntryItem {
  id: string;
  name: string;
  company: string;
  role: string;
  company_info: string;
  published: string;
  linkedinurl: string;
  email: string;
  company_url: string;
  apply_url: string;
  url: string;
  looking_for: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

interface FilterStats {
  total: number;
  withoutEmail: number;
  withoutLinkedIn: number;
  withoutCompanyUrl: number;
  invalidNames: number;
  invalidCompanies: number;
  invalidRoles: number;
}

async function checkAdminAccess() {
  const { userId } = await auth();

  if (!userId) {
    return { authorized: false, error: 'Unauthorized', status: 401 };
  }

  const user = await currentUser();
  const userEmail = getVerifiedPrimaryEmail(user);

  if (!isAdminEmail(userEmail)) {
    console.log(`🚫 Unauthorized admin access attempt by: ${userEmail}`);
    return { authorized: false, error: 'Forbidden - Admin access only', status: 403 };
  }

  return { authorized: true, userEmail };
}

function calculateStats(entries: EntryItem[]): FilterStats {
  const stats: FilterStats = {
    total: entries.length,
    withoutEmail: 0,
    withoutLinkedIn: 0,
    withoutCompanyUrl: 0,
    invalidNames: 0,
    invalidCompanies: 0,
    invalidRoles: 0
  };

  entries.forEach(entry => {
    // Count missing contact info
    if (!entry.email || entry.email === 'N/A' || entry.email.trim() === '') {
      stats.withoutEmail++;
    }

    if (!entry.linkedinurl || entry.linkedinurl === 'N/A' || entry.linkedinurl.trim() === '') {
      stats.withoutLinkedIn++;
    }

    if (!entry.company_url || entry.company_url === 'N/A' || entry.company_url.trim() === '') {
      stats.withoutCompanyUrl++;
    }

    // Count invalid data
    if (!entry.name || (typeof entry.name === 'string' && ['n/a', 'na', 'unknown', ''].includes(entry.name.toLowerCase().trim()))) {
      stats.invalidNames++;
    }

    if (!entry.company || typeof entry.company !== 'string' || ['n/a', 'na', 'unknown', ''].includes(entry.company.toLowerCase().trim())) {
      stats.invalidCompanies++;
    }

    if (!entry.role || (typeof entry.role === 'string' && ['n/a', 'na', 'unknown', ''].includes(entry.role.toLowerCase().trim()))) {
      stats.invalidRoles++;
    }
  });

  return stats;
}

// GET - Fetch entries for admin review
export async function GET(req: NextRequest) {
  try {
    const adminCheck = await checkAdminAccess();
    if (!adminCheck.authorized) {
      return NextResponse.json({ success: false, error: adminCheck.error }, { status: adminCheck.status });
    }

    console.log(`📊 Admin ${adminCheck.userEmail} fetching entries for data management`);

    const entryCollection = collection(db, 'entry');
    const entryQuery = query(entryCollection, orderBy('published', 'desc'));
    const snapshot = await getDocs(entryQuery);

    const entries: EntryItem[] = snapshot.docs.map(doc => {
      const data = doc.data();

      // Handle Firebase Timestamp objects properly
      let publishedStr = '';
      if (data.published) {
        if (data.published.toDate && typeof data.published.toDate === 'function') {
          try {
            publishedStr = data.published.toDate().toISOString().split('T')[0];
          } catch (e) {
            publishedStr = 'Unknown';
          }
        } else if (typeof data.published === 'string') {
          publishedStr = data.published;
        } else {
          publishedStr = String(data.published);
        }
      } else {
        publishedStr = 'Unknown';
      }

      return {
        id: doc.id,
        name: data.name || '',
        company: data.company || '',
        role: data.role || '',
        company_info: data.company_info || '',
        published: publishedStr,
        linkedinurl: data.linkedinurl || '',
        email: data.email || '',
        company_url: data.company_url || '',
        apply_url: data.apply_url || '',
        url: data.url || '',
        looking_for: data.looking_for || ''
      };
    });

    const stats = calculateStats(entries);

    console.log(`✅ Retrieved ${entries.length} entries for admin review`);

    return NextResponse.json({
      success: true,
      entries,
      stats
    });

  } catch (error) {
    console.error('❌ Error fetching entries for admin:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// PUT - Update a single entry
export async function PUT(req: NextRequest) {
  const blocked = blockedOnPreview('Editing entries');
  if (blocked) return blocked;

  try {
    const adminCheck = await checkAdminAccess();
    if (!adminCheck.authorized) {
      return NextResponse.json({ success: false, error: adminCheck.error }, { status: adminCheck.status });
    }

    const { entryId, updates } = await req.json().catch(() => ({}));

    if (!entryId || typeof entryId !== 'string') {
      return NextResponse.json({ success: false, error: 'Entry ID is required' }, { status: 400 });
    }

    if (!updates || typeof updates !== 'object' || Object.keys(updates).length === 0) {
      return NextResponse.json({ success: false, error: 'No updates provided' }, { status: 400 });
    }

    const allowedFields = ['name', 'company', 'role', 'company_info', 'email', 'linkedinurl', 'company_url', 'apply_url', 'url', 'looking_for', 'published'];
    const sanitized: Record<string, string> = {};
    for (const key of Object.keys(updates)) {
      if (allowedFields.includes(key)) {
        sanitized[key] = typeof updates[key] === 'string' ? updates[key].trim() : updates[key];
      }
    }

    if (Object.keys(sanitized).length === 0) {
      return NextResponse.json({ success: false, error: 'No valid fields to update' }, { status: 400 });
    }

    console.log(`✏️ Admin ${adminCheck.userEmail} updating entry ${entryId}:`, Object.keys(sanitized));

    const entryRef = doc(db, 'entry', entryId);
    await setDoc(entryRef, sanitized, { merge: true });

    const updatedDoc = await getDoc(entryRef);
    const slug = updatedDoc.exists() ? deriveCompanySlug(updatedDoc.data()) : null;
    if (slug) {
      submitUrlsToIndexNow([`https://www.founderflow.space/companies/${slug}`]);
    }

    return NextResponse.json({
      success: true,
      message: `Updated entry ${entryId}`,
      updatedFields: Object.keys(sanitized)
    });

  } catch (error) {
    console.error('❌ Error updating entry:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// POST - Create a new entry
export async function POST(req: NextRequest) {
  const blocked = blockedOnPreview('Adding entries');
  if (blocked) return blocked;

  try {
    const adminCheck = await checkAdminAccess();
    if (!adminCheck.authorized) {
      return NextResponse.json({ success: false, error: adminCheck.error }, { status: adminCheck.status });
    }

    const body = await req.json().catch(() => ({}));

    if (!body.name && !body.company) {
      return NextResponse.json({ success: false, error: 'At least a name or company is required' }, { status: 400 });
    }

    const newEntry: Record<string, string | ReturnType<typeof Timestamp.now>> = {
      name: body.name?.trim() || '',
      company: body.company?.trim() || '',
      role: body.role?.trim() || '',
      company_info: body.company_info?.trim() || '',
      email: body.email?.trim() || '',
      linkedinurl: body.linkedinurl?.trim() || '',
      company_url: body.company_url?.trim() || '',
      apply_url: body.apply_url?.trim() || '',
      url: body.url?.trim() || '',
      looking_for: body.looking_for?.trim() || '',
      published: body.published?.trim() || Timestamp.now(),
    };

    // Generate a unique ID
    const id = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    console.log(`➕ Admin ${adminCheck.userEmail} creating new entry: ${newEntry.name} @ ${newEntry.company}`);

    const entryRef = doc(db, 'entry', id);
    await setDoc(entryRef, newEntry);

    const slug = deriveCompanySlug({ company: String(newEntry.company), company_url: String(newEntry.company_url) });
    if (slug) {
      submitUrlsToIndexNow([`https://www.founderflow.space/companies/${slug}`]);
    }

    return NextResponse.json({
      success: true,
      message: `Created entry ${id}`,
      entryId: id
    });

  } catch (error) {
    console.error('❌ Error creating entry:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

// DELETE - Delete selected entries by ID
export async function DELETE(req: NextRequest) {
  const blocked = blockedOnPreview('Deleting entries');
  if (blocked) return blocked;

  try {
    const adminCheck = await checkAdminAccess();
    if (!adminCheck.authorized) {
      return NextResponse.json({ success: false, error: adminCheck.error }, { status: adminCheck.status });
    }

    const { entryIds } = await req.json().catch(() => ({}));

    if (!entryIds || !Array.isArray(entryIds) || entryIds.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'No entry IDs provided'
      }, { status: 400 });
    }

    // Validate number of entries (safety limit)
    if (entryIds.length > 100) {
      return NextResponse.json({
        success: false,
        error: 'Cannot delete more than 100 entries at once'
      }, { status: 400 });
    }

    console.log(`🗑️ Admin ${adminCheck.userEmail} deleting ${entryIds.length} selected entries`);

    let deletedCount = 0;
    const errors: string[] = [];

    // Delete each entry individually
    // We could use batch operations, but individual deletes give better error handling
    for (const entryId of entryIds) {
      try {
        const entryDoc = doc(db, 'entry', entryId);
        await deleteDoc(entryDoc);
        deletedCount++;
      } catch (error) {
        console.error(`❌ Failed to delete entry ${entryId}:`, error);
        errors.push(`Failed to delete entry ${entryId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    const message = `Successfully deleted ${deletedCount} out of ${entryIds.length} entries`;
    console.log(`✅ ${message}`);

    if (errors.length > 0) {
      console.log(`⚠️ Errors encountered:`, errors);
    }

    return NextResponse.json({
      success: true,
      message,
      deletedCount,
      requestedCount: entryIds.length,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('❌ Error in selective delete operation:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}