import Link from 'next/link';
export default function NotFound() {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center"><h1 className="serif text-5xl">404</h1><Link href="/" className="text-sm text-accent hover:underline">Home</Link></div>;
}
