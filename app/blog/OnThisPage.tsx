export interface TocItem {
  id: string;
  title: string;
}

// Contents list for the long reading pages (blog article, terms, privacy):
// a sticky column on wide screens, a fold-out box on phones and tablets.
export default function OnThisPage({ items }: { items: TocItem[] }) {
  const links = (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <a href={`#${item.id}`}>{item.title}</a>
        </li>
      ))}
    </ul>
  );

  return (
    <aside className="reading-toc">
      <nav aria-label="On this page" className="hidden lg:block">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">On this page</div>
        {links}
      </nav>
      <details className="rounded-xl border border-white/10 bg-[#11121b] px-4 py-3 lg:hidden">
        <summary className="cursor-pointer text-sm font-semibold text-white">On this page</summary>
        <div className="pt-3">{links}</div>
      </details>
    </aside>
  );
}
