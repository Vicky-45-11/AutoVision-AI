/* Re-mounts on every navigation: a short camera-dolly entrance and one headlight sweep. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="av-nav-sweep" aria-hidden />
      <div className="av-page">{children}</div>
    </>
  );
}
