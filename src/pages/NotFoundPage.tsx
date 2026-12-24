import { Link } from "react-router-dom";
import { usePageTitle } from "../components/usePageTitle";
import { notFoundPage } from "../lib/pages";

export function NotFoundPage() {
  usePageTitle(notFoundPage.title);

  return (
    <section className="empty-state">
      <h1>Page not found</h1>
      <p>There is nothing at this address.</p>
      <Link className="button button-secondary" to="/">Go to Coupe</Link>
    </section>
  );
}
