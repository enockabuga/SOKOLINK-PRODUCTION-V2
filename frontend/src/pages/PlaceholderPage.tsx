export default function PlaceholderPage({ title }: { title: string }) {
  return <section className="content-section"><div className="empty-state"><i className="bi bi-journal-text" /><h1>{title}</h1><p>This section is wired for the next implementation phase.</p></div></section>
}
