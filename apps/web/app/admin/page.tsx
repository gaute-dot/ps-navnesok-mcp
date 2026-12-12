import type { Metadata } from "next";
import { AdminPanel } from "@/components/admin/AdminPanel";

export const metadata: Metadata = {
  title: "Admin – Navnesøk",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <>
      <header className="site-header">
        <div className="container">
          <a href="/" className="wordmark">
            Navne<span>søk</span>
          </a>
          <nav aria-label="Hovednavigasjon">
            <a href="/">Til søket</a>
          </nav>
        </div>
      </header>
      <main className="container admin">
        <h1>Admin</h1>
        <AdminPanel />
      </main>
    </>
  );
}
