import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    isReviewer: isLibraryReviewer(user?.email),
  });
}