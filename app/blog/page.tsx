import { Metadata } from 'next';
import Link from 'next/link';
import Navigation from '../components/Navigation';
import Footer from '../components/Footer';
import { socialMetadata } from '@/lib/social-metadata';

export const metadata: Metadata = {
  title: 'Blog | FounderFlow',
  description: 'Notes on finding startup jobs that never get posted, and how FounderFlow verifies its founder directory.',
  alternates: {
    canonical: 'https://www.founderflow.space/blog',
  },
  ...socialMetadata({
    title: 'Blog | FounderFlow',
    description: 'Notes on finding startup jobs that never get posted, and how FounderFlow verifies its founder directory.',
    path: '/blog',
  }),
};

interface PostSummary {
  slug: string;
  title: string;
  description: string;
  publishedDate: string;
}

const posts: PostSummary[] = [
  {
    slug: 'how-we-verify-contact-data',
    title: 'How We Verify Contact Data',
    description: "The actual process behind FounderFlow's directory — where records come from, how they're checked, and what happens when they're wrong.",
    publishedDate: '2026-09-24',
  },
];

export default function BlogIndexPage() {
  return (
    <div className="flex min-h-screen flex-col text-neutral-300">
      <Navigation />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-10 pb-16 sm:pt-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">Blog</h1>
        <p className="text-base text-neutral-400 mb-8 lg:mb-10">Notes from building FounderFlow.</p>

        <div className="space-y-4 sm:space-y-6">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group grid gap-3 rounded-2xl border border-white/10 bg-[#11121b] p-5 transition-all hover:border-[var(--wisteria)]/40 hover:bg-[#141522] sm:p-8 lg:grid-cols-[12rem_minmax(0,1fr)_auto] lg:items-center lg:gap-8"
            >
              <time dateTime={post.publishedDate} className="text-sm text-[var(--wisteria)]">
                {new Date(`${post.publishedDate}T00:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
              </time>
              <div className="max-w-[48rem]">
                <h2 className="text-xl sm:text-2xl font-semibold text-white mb-2">{post.title}</h2>
                <p className="text-base leading-relaxed! text-neutral-300">{post.description}</p>
              </div>
              <svg aria-hidden="true" className="hidden h-6 w-6 text-neutral-500 transition-all group-hover:translate-x-1 group-hover:text-[var(--lavender-web)] lg:block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
