import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED = ['/home', '/habits', '/insights', '/calendar', '/settings', '/onboarding', '/admin', '/deen', '/sunnah', '/qibla', '/tasbih'];
const GUEST_ONLY = ['/login', '/register', '/forgot-password'];

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(list: { name: string; value: string; options?: any }[]) {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // getUser() validates the JWT with Supabase Auth (never trust getSession() on the server).
  const { data: { user } } = await supabase.auth.getUser();
  const path = req.nextUrl.pathname;
  const is = (list: string[]) => list.some((p) => path === p || path.startsWith(p + '/'));
  if (!user && is(PROTECTED)) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }
  if (user && is(GUEST_ONLY)) {
    const url = req.nextUrl.clone();
    url.pathname = '/home';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'] };
