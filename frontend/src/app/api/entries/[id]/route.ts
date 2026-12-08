import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { apiErrorResponse, PublicApiError } from '@/lib/apiErrors';
import { getReaderContext } from '@/lib/reader/account';
import { parseId } from '@/lib/reader/http';
import { getEntry } from '@/lib/reader/queries';

export const runtime = 'nodejs';

// Next.js (v16) Route Handler typing: params may be Promise-wrapped.
type Ctx = { params: Promise<{ id: string }> };

/** One post, for an article link (?entry=<id>) that isn't in the loaded list. */
export async function GET(_request: NextRequest, context: Ctx) {
  try {
    const { userId } = await getReaderContext();
    const entryId = parseId((await context.params).id, 'entry id');
    const entry = await getEntry(userId, entryId);
    if (!entry) throw new PublicApiError(apiCopy.entries.notFound, 404);
    return NextResponse.json(entry);
  } catch (err) {
    return apiErrorResponse(err, 'Failed to fetch entry');
  }
}
