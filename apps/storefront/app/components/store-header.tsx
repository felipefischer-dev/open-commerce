import { Link } from "react-router";
import { storeName, useStore } from "@/lib/store";

export function StoreHeader() {
  const store = useStore();
  return (
    <header className="border-b atelier:border-b-0 market:border-b-0 market:bg-foreground market:text-background">
      <div className="page flex items-center py-3 atelier:justify-center atelier:pt-10 atelier:pb-4 market:py-4">
        <Link
          to="/"
          className="inline-flex min-h-11 min-w-0 items-center font-display text-xl font-semibold wrap-anywhere atelier:text-center atelier:text-4xl atelier:leading-tight atelier:font-normal market:text-2xl market:font-extrabold market:outline-current"
        >
          {storeName(store)}
        </Link>
      </div>
    </header>
  );
}
