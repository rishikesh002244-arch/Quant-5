import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'vanguard_session';

export interface UserSession {
  email: string;
  name: string;
  role: string;
  avatarInitials: string;
}

export async function GET(req: NextRequest) {
  const raw = req.cookies.get(COOKIE_NAME)?.value;
  if (!raw) {
    return NextResponse.json({ user: null });
  }
  try {
    const decoded = JSON.parse(Buffer.from(raw, 'base64').toString('utf-8')) as UserSession;
    return NextResponse.json({ user: decoded });
  } catch {
    return NextResponse.json({ user: null });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = body?.action;

  if (action === 'logout') {
    const res = NextResponse.json({ ok: true, user: null });
    res.cookies.delete(COOKIE_NAME);
    return res;
  }

  const email = String(body?.email || 'analyst@vanguardquant.ai').trim();
  const name = String(body?.name || email.split('@')[0] || 'Quant Analyst').trim();
  const parts = name.split(/\s+/);
  const avatarInitials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();

  const user: UserSession = {
    email,
    name,
    role: body?.role || 'Portfolio Strategist',
    avatarInitials,
  };

  const token = Buffer.from(JSON.stringify(user), 'utf-8').toString('base64');
  const res = NextResponse.json({ ok: true, user });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
