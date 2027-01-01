import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { fetchRoutines, type Routine } from "@/services/routines";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return "Please try again.";
}

export default function AdminRoutines() {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [steps, setSteps] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const loadRoutines = useCallback(async () => {
    setLoading(true);
    try {
      setRoutines(await fetchRoutines(true));
    } catch (error) {
      toast({ title: "Unable to load routines", description: errorText(error), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadRoutines(); }, [loadRoutines]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return routines;
    return routines.filter((routine) => [routine.title, routine.category, routine.description, ...routine.tags, ...routine.steps]
      .join(" ").toLocaleLowerCase().includes(term));
  }, [routines, search]);

  const resetForm = () => {
    setEditing(null);
    setTitle("");
    setCategory("");
    setDescription("");
    setTags("");
    setSteps("");
    setIsPublished(false);
  };

  const openNew = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (routine: Routine) => {
    setEditing(routine);
    setTitle(routine.title);
    setCategory(routine.category);
    setDescription(routine.description);
    setTags(routine.tags.join(", "));
    setSteps(routine.steps.join("\n"));
    setIsPublished(routine.isPublished);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!title.trim() || !category.trim()) {
      toast({ title: "Title and category are required", variant: "destructive" });
      return;
    }

    const payload = {
      title: title.trim(),
      category: category.trim(),
      description: description.trim(),
      tags: [...new Set(tags.split(",").map((value) => value.trim()).filter(Boolean))],
      steps: steps.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      is_published: isPublished,
    };

    setSaving(true);
    try {
      const result = editing
        ? await supabase.from("routines").update(payload).eq("id", editing.id).select("id").single()
        : await supabase.from("routines").insert(payload).select("id").single();
      if (result.error) throw result.error;
      await loadRoutines();
      setDialogOpen(false);
      toast({ title: editing ? "Routine updated" : "Routine created" });
    } catch (error) {
      toast({ title: "Unable to save routine", description: errorText(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (routine: Routine) => {
    try {
      const { error } = await supabase.from("routines").delete().eq("id", routine.id);
      if (error) throw error;
      setRoutines((current) => current.filter((item) => item.id !== routine.id));
      toast({ title: "Routine deleted", description: routine.title });
    } catch (error) {
      toast({ title: "Unable to delete routine", description: errorText(error), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Routines</h1>
          <p className="mt-1 font-body text-sm text-muted-foreground">Create and publish routines customers can search.</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={openNew}><Plus className="mr-1 h-4 w-4" /> Add Routine</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-display">{editing ? "Edit Routine" : "New Routine"}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-3">
              <div className="grid gap-2">
                <Label htmlFor="routine-title">Routine name</Label>
                <Input id="routine-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Everyday moisture routine" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="routine-category">Category / type</Label>
                <Input id="routine-category" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Hair care, lip care, skin care..." />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="routine-description">Description</Label>
                <Textarea id="routine-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Who this routine is for and what it helps with" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="routine-tags">Search tags</Label>
                <Input id="routine-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="dryness, growth, daily" />
                <p className="text-xs text-muted-foreground">Separate tags with commas. Customers can filter by these.</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="routine-steps">Steps</Label>
                <Textarea id="routine-steps" rows={7} value={steps} onChange={(event) => setSteps(event.target.value)} placeholder={"Enter one step per line.\nApply the oil to clean scalp.\nMassage gently for two minutes."} />
              </div>
              <div className="flex items-center gap-3">
                <Switch id="routine-published" checked={isPublished} onCheckedChange={setIsPublished} />
                <Label htmlFor="routine-published">Publish this routine</Label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button onClick={() => void handleSave()} disabled={saving}>{saving ? "Saving..." : editing ? "Save Changes" : "Create Routine"}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search routines..." className="pl-10" />
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Routine</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Loading routines...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">{search ? "No routines match your search." : "No routines yet. Add your first routine."}</TableCell></TableRow>
            ) : filtered.map((routine) => (
              <TableRow key={routine.id}>
                <TableCell className="font-medium">{routine.title}</TableCell>
                <TableCell>{routine.category}</TableCell>
                <TableCell className="max-w-56 truncate text-muted-foreground">{routine.tags.join(", ") || "—"}</TableCell>
                <TableCell><Badge variant={routine.isPublished ? "default" : "outline"}>{routine.isPublished ? "Published" : "Draft"}</Badge></TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${routine.title}`} onClick={() => openEdit(routine)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${routine.title}`} onClick={() => void handleDelete(routine)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
