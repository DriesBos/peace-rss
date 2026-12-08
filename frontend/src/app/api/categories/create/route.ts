import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { apiErrorResponse } from '@/lib/apiErrors';
import { mfFetchUser } from '@/lib/miniflux';
import { isProtectedCategoryTitle } from '@/lib/protectedCategories';

export const runtime = 'nodejs';

type CreateCategoryRequest = {
  title: string;
};

type Category = {
  id: number;
  user_id: number;
  title: string;
};

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireMinifluxToken();
    if (!authResult.ok) return authResult.response;
    const { token } = authResult;

    // 3. Parse request body
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: apiCopy.generic.invalidBody },
        { status: 400 }
      );
    }

    const { title } = body as CreateCategoryRequest;
    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json(
        { error: apiCopy.categories.titleRequired },
        { status: 400 }
      );
    }

    if (isProtectedCategoryTitle(title)) {
      return NextResponse.json(
        { error: apiCopy.categories.managed },
        { status: 400 }
      );
    }

    console.log('Creating category with title:', title.trim());

    // 4. Create category using per-user token
    const createdCategory = await mfFetchUser<Category>(token, '/v1/categories', {
      method: 'POST',
      body: JSON.stringify({ title: title.trim() }),
    });

    return NextResponse.json(createdCategory);
  } catch (err) {
    return apiErrorResponse(err, 'Failed to create category');
  }
}
