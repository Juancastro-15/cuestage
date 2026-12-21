import { NextResponse } from 'next/server';
import { sql } from '@/db/client';
import { getSessionUser } from '@/lib/auth';
import { isLibraryReviewer } from '@/lib/library-reviewer';

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({
      user: null,
      isReviewer: false,
    });
  }

  try {
    const [dbUser] = await sql`
      SELECT id, name, email, role, username, phone, avatar_url
      FROM users
      WHERE id = ${session.id}
      LIMIT 1
    `;

    const user = dbUser
      ? {
          id: String(dbUser.id),
          name: String(dbUser.name),
          email: String(dbUser.email),
          role: dbUser.role === 'director' ? 'director' : 'musico',
          username: dbUser.username ? String(dbUser.username) : null,
          phone: dbUser.phone ? String(dbUser.phone) : null,
          avatar_url: dbUser.avatar_url ? String(dbUser.avatar_url) : null,
        }
      : session;

    return NextResponse.json({
      user,
      isReviewer: isLibraryReviewer(user.email),
    });
  } catch (error) {
    console.error('GET /api/auth/me:', error);
    return NextResponse.json({
      user: session,
      isReviewer: isLibraryReviewer(session.email),
    });
  }
}