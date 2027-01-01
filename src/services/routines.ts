import { supabase } from "@/lib/supabase";

export interface Routine {
  id: string;
  title: string;
  category: string;
  description: string;
  tags: string[];
  steps: string[];
  isPublished: boolean;
  createdAt: string;
}

type RoutineRow = {
  id: string;
  title: string;
  category: string;
  description: string | null;
  tags: string[] | null;
  steps: string[] | null;
  is_published: boolean;
  created_at: string;
};

function mapRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    description: row.description ?? "",
    tags: row.tags ?? [],
    steps: row.steps ?? [],
    isPublished: row.is_published,
    createdAt: row.created_at,
  };
}

export async function fetchRoutines(includeUnpublished = false) {
  let query = supabase.from("routines").select("*").order("title");
  if (!includeUnpublished) query = query.eq("is_published", true);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => mapRoutine(row as RoutineRow));
}
