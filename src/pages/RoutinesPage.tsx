import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { fetchRoutines, type Routine } from "@/services/routines";

export default function RoutinesPage() {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [tag, setTag] = useState("all");

  useEffect(() => {
    let active = true;
    void fetchRoutines()
      .then((data) => { if (active) setRoutines(data); })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load routines.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const categories = useMemo(
    () => [...new Set(routines.map((routine) => routine.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [routines]
  );
  const tags = useMemo(
    () => [...new Set(routines.flatMap((routine) => routine.tags.map((value) => value.trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b)),
    [routines]
  );

  const filteredRoutines = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return routines.filter((routine) => {
      const matchesCategory = category === "all" || routine.category.trim().toLocaleLowerCase() === category.toLocaleLowerCase();
      const matchesTag = tag === "all" || routine.tags.some((value) => value.trim().toLocaleLowerCase() === tag.toLocaleLowerCase());
      const searchable = [routine.title, routine.category, routine.description, ...routine.tags, ...routine.steps].join(" ").toLocaleLowerCase();
      return matchesCategory && matchesTag && (!term || searchable.includes(term));
    });
  }, [category, routines, search, tag]);

  return (
    <main className="section-grid min-h-[60vh]">
      <div className="container">
        <header className="mx-auto mb-10 max-w-3xl text-center">
          <p className="label-uppercase mb-2 text-accent">Care, made personal</p>
          <h1 className="font-display text-4xl font-bold tracking-[-0.03em] text-foreground md:text-5xl">My Routine</h1>
          <p className="mt-3 font-body text-sm leading-relaxed text-muted-foreground">
            Find a routine that fits your products, goals, and day-to-day care.
          </p>
        </header>

        <section className="mx-auto max-w-5xl" aria-label="Routine search and filters">
          <div className="relative mb-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search routines, goals, or steps"
              aria-label="Search routines"
              className="h-12 pl-10"
            />
          </div>

          {categories.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="mr-1 label-uppercase text-[10px] text-muted-foreground">Type</span>
              {["all", ...categories].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setCategory(value)}
                  className={`rounded-full px-3 py-1.5 font-body text-xs transition-colors ${category === value ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground hover:bg-secondary/70"}`}
                >
                  {value === "all" ? "All types" : value}
                </button>
              ))}
            </div>
          )}

          {tags.length > 0 && (
            <div className="mb-8 flex flex-wrap items-center gap-2">
              <span className="mr-1 label-uppercase text-[10px] text-muted-foreground">Goal</span>
              <select
                aria-label="Filter routines by goal"
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                className="rounded-full border border-border bg-background px-3 py-1.5 font-body text-xs text-foreground"
              >
                <option value="all">All goals</option>
                {tags.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>
          )}

          <p className="mb-4 font-body text-sm text-muted-foreground">
            {filteredRoutines.length} {filteredRoutines.length === 1 ? "routine" : "routines"}
          </p>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[0, 1, 2, 3].map((index) => <div key={index} className="h-64 animate-pulse rounded-card bg-secondary" />)}
            </div>
          ) : error ? (
            <p className="rounded-card border border-destructive/20 bg-card p-6 text-sm text-destructive">{error}</p>
          ) : filteredRoutines.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredRoutines.map((routine, index) => (
                <motion.article
                  key={routine.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.2) }}
                  className="rounded-card border border-border bg-card p-6 shadow-card"
                >
                  <p className="label-uppercase text-[10px] text-accent">{routine.category}</p>
                  <h2 className="mt-2 font-display text-2xl font-bold text-foreground">{routine.title}</h2>
                  {routine.description && <p className="mt-3 whitespace-pre-line font-body text-sm leading-relaxed text-muted-foreground">{routine.description}</p>}
                  {routine.tags.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {routine.tags.map((value) => (
                        <button key={value} type="button" onClick={() => setTag(value)} className="rounded-full bg-secondary px-2.5 py-1 font-body text-[11px] text-muted-foreground hover:text-foreground">
                          {value}
                        </button>
                      ))}
                    </div>
                  )}
                  {routine.steps.length > 0 && (
                    <details className="mt-5 border-t border-border pt-4">
                      <summary className="cursor-pointer font-body text-sm font-semibold text-primary">View routine steps</summary>
                      <ol className="mt-3 list-inside list-decimal space-y-2 font-body text-sm leading-relaxed text-muted-foreground">
                        {routine.steps.map((step, stepIndex) => <li key={`${routine.id}-${stepIndex}`}>{step}</li>)}
                      </ol>
                    </details>
                  )}
                </motion.article>
              ))}
            </div>
          ) : (
            <div className="rounded-card border border-border bg-card px-6 py-16 text-center">
              <h2 className="font-display text-2xl font-bold text-foreground">No routines found</h2>
              <p className="mt-2 font-body text-sm text-muted-foreground">Try a different search or clear your filters.</p>
              <button type="button" onClick={() => { setSearch(""); setCategory("all"); setTag("all"); }} className="mt-5 rounded-lg bg-primary px-5 py-2 font-body text-sm font-semibold text-primary-foreground">
                Clear filters
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
