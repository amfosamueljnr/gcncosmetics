import { useState } from "react";
import { motion } from "framer-motion";
import { Plus, Pencil, Trash2, Eye, EyeOff, Image as ImageIcon, X } from "lucide-react";
import { useAdmin } from "@/context/AdminContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import type { Product } from "@/services/products";

const emptyProduct: Omit<Product, "id"> = {
  name: "",
  category: "",
  gender: "unisex",
  price: 0,
  description: "",
  materials: "",
  howToUse: "",
  volumePricing: {},
  images: [],
  sizes: [],
  colors: [],
  isFeatured: false,
  isNewArrival: false,
  stockStatus: "in-stock",
  stock: 0,
  style: "",
  status: "draft",
};

function describeSaveError(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const details = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    const message = typeof details.message === "string" ? details.message : "Unable to save product.";
    const code = typeof details.code === "string" ? ` (${details.code})` : "";
    const extra = [details.details, details.hint].filter((value): value is string => typeof value === "string" && value.length > 0);
    return `${message}${code}${extra.length ? ` — ${extra.join("; ")}` : ""}`;
  }
  return "Please try again.";
}

async function compressImageBlob(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare this image.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Could not compress this image.")), "image/webp", 0.8);
  });
}

async function blobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the compressed image."));
    reader.onerror = () => reject(new Error("Could not read the compressed image."));
    reader.readAsDataURL(blob);
  });
}

async function uploadProductImage(blob: Blob, folder = "uploads", allowInlineFallback = false): Promise<string> {
  const path = `${folder}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage.from("product-images").upload(path, blob, {
    cacheControl: "31536000",
    contentType: "image/webp",
  });
  if (error) {
    if (allowInlineFallback && /bucket not found/i.test(error.message)) return blobAsDataUrl(blob);
    throw error;
  }
  return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}

async function uploadLegacyImage(image: string, folder: string): Promise<string> {
  const response = await fetch(image);
  if (!response.ok) throw new Error("Could not read an existing product image.");
  return uploadProductImage(await compressImageBlob(await response.blob()), folder);
}

export default function AdminProducts() {
  const { products, categories, loading, error, refresh, addProduct, updateProduct, deleteProduct } = useAdmin();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<Omit<Product, "id">>(emptyProduct);
  const [migratingImages, setMigratingImages] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState(0);

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyProduct, category: categories[0]?.slug ?? "" });
    setDialogOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({ ...p });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    try {
      const imagesChanged = editing && JSON.stringify(form.images) !== JSON.stringify(editing.images);
      const images = imagesChanged
        ? await Promise.all(form.images.map((image) => image.startsWith("data:image/") ? uploadLegacyImage(image, editing.id) : image))
        : form.images;
      const productToSave = { ...form, images };
      if (editing) {
        await updateProduct(editing.id, productToSave);
        toast({ title: "Product updated" });
      } else {
        await addProduct(productToSave);
        toast({ title: "Product created" });
      }
      setDialogOpen(false);
    } catch (err) {
      toast({ title: "Unable to save product", description: describeSaveError(err), variant: "destructive" });
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      await deleteProduct(id);
      toast({ title: "Product deleted", description: name });
    } catch (err) {
      toast({ title: "Unable to delete product", description: describeSaveError(err), variant: "destructive" });
    }
  };

  const updateField = <K extends keyof Omit<Product, "id">>(key: K, value: Omit<Product, "id">[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateVolumes = (value: string) => {
    const sizes = value.split(",").map((s) => s.trim()).filter(Boolean);
    const volumePricing = sizes.reduce<NonNullable<Product["volumePricing"]>>((next, size) => {
      next[size] = form.volumePricing?.[size] ?? { price: form.price };
      return next;
    }, {});

    setForm((prev) => ({ ...prev, sizes, volumePricing }));
  };

  const updateVolumePrice = (size: string, value: string) => {
    updateField("volumePricing", {
      ...form.volumePricing,
      [size]: {
        ...form.volumePricing?.[size],
        price: value ? Number(value) : 0,
      },
    });
  };

  const updateVolumeDiscountPrice = (size: string, value: string) => {
    updateField("volumePricing", {
      ...form.volumePricing,
      [size]: {
        ...form.volumePricing?.[size],
        discountPrice: value ? Number(value) : undefined,
      },
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.currentTarget.files ?? []);
    e.currentTarget.value = "";
    if (files.length === 0) return;

    try {
      const images = await Promise.all(files.map(async (file) => {
        try {
          return await uploadProductImage(await compressImageBlob(file), "uploads", true);
        } catch {
          throw new Error(`Could not compress or upload ${file.name}.`);
        }
      }));

      setForm((current) => ({ ...current, images: [...current.images, ...images] }));
      toast({ title: `${images.length} image${images.length === 1 ? "" : "s"} added` });
    } catch (error) {
      toast({
        title: "Unable to read images",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const removeImage = (index: number) => {
    updateField("images", form.images.filter((_, i) => i !== index));
  };

  const legacyProducts = products.filter((product) => product.images.some((image) => image.startsWith("data:image/")));

  const migrateImagesToStorage = async () => {
    setMigratingImages(true);
    setMigrationProgress(0);
    try {
      for (const [index, product] of legacyProducts.entries()) {
        const images = await Promise.all(product.images.map((image) =>
          image.startsWith("data:image/") ? uploadLegacyImage(image, product.id) : Promise.resolve(image)
        ));
        const { error: updateError } = await supabase
          .from("products")
          .update({ images })
          .eq("id", product.id)
          .select("id")
          .single();
        if (updateError) throw updateError;
        setMigrationProgress(index + 1);
      }
      await refresh();
      toast({ title: "Product images optimized", description: "Images now load from Supabase Storage." });
    } catch (err) {
      toast({ title: "Image migration stopped", description: describeSaveError(err), variant: "destructive" });
    } finally {
      setMigratingImages(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Products</h1>
          <p className="font-body text-sm text-muted-foreground">{products.length} total products</p>
        </div>
        <div className="flex items-center gap-3">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products…" className="w-56" />
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> Add Product</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-display">{editing ? "Edit Product" : "New Product"}</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Product Images</Label>
                  <div className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:bg-muted/50 transition-colors">
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                      id="image-upload"
                    />
                    <label htmlFor="image-upload" className="cursor-pointer flex flex-col items-center gap-2">
                      <ImageIcon className="h-6 w-6 text-muted-foreground" />
                      <span className="text-sm font-medium">Click to upload images or drag and drop</span>
                      <span className="text-xs text-muted-foreground">PNG, JPG, GIF up to 10MB</span>
                    </label>
                  </div>
                  {form.images.length > 0 && (
                    <div className="grid grid-cols-3 gap-3 mt-3">
                      {form.images.map((img, idx) => (
                        <div key={idx} className="relative group">
                          <img src={img} alt={`Product ${idx + 1}`} className="w-full h-24 rounded-md object-cover" />
                          <button
                            type="button"
                            onClick={() => removeImage(idx)}
                            className="absolute top-1 right-1 bg-destructive text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label>Name</Label>
                  <Input value={form.name} onChange={(e) => updateField("name", e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Default Price (GH₵)</Label>
                    <Input type="number" value={form.price} onChange={(e) => updateField("price", Number(e.target.value))} />
                  </div>
                  <div className="grid gap-2">
                    <Label>Discount Price (GH₵)</Label>
                    <Input type="number" value={form.discountPrice || ""} onChange={(e) => updateField("discountPrice", e.target.value ? Number(e.target.value) : undefined)} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Category</Label>
                    <Select value={form.category} onValueChange={(v) => updateField("category", v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.slug} value={c.slug}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Gender</Label>
                    <Select value={form.gender} onValueChange={(v) => updateField("gender", v as Product["gender"])}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="men">Men</SelectItem>
                        <SelectItem value="women">Women</SelectItem>
                        <SelectItem value="unisex">Unisex</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>Description</Label>
                  <Textarea rows={3} value={form.description} onChange={(e) => updateField("description", e.target.value)} />
                </div>
                <div className="grid gap-2">
                  <Label>Materials</Label>
                  <Textarea rows={2} value={form.materials} onChange={(e) => updateField("materials", e.target.value)} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="product-how-to-use">How to Use</Label>
                  <Textarea
                    id="product-how-to-use"
                    rows={5}
                    placeholder="Add clear usage steps for customers."
                    value={form.howToUse}
                    onChange={(e) => updateField("howToUse", e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Volumes (comma-separated, e.g. 30ml, 50ml)</Label>
                    <Input value={form.sizes.join(", ")} onChange={(e) => updateVolumes(e.target.value)} />
                  </div>
                  <div className="grid gap-2">
                    <Label>Colors (comma-separated)</Label>
                    <Input value={form.colors.join(", ")} onChange={(e) => updateField("colors", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} />
                  </div>
                </div>
                {form.sizes.length > 0 && (
                  <div className="grid gap-3 p-4 bg-muted rounded-lg border border-border">
                    <Label className="font-semibold">Volume Pricing</Label>
                    {form.sizes.map((size) => (
                      <div key={size} className="grid grid-cols-2 gap-3 p-3 bg-background rounded border border-border">
                        <div>
                          <Label className="text-xs text-muted-foreground">Volume: {size}</Label>
                          <Input 
                            type="number"
                            placeholder="Regular price"
                            value={form.volumePricing?.[size]?.price || ""}
                            onChange={(e) => updateVolumePrice(size, e.target.value)}
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Discount Price (optional)</Label>
                          <Input 
                            type="number"
                            placeholder="Discount price"
                            value={form.volumePricing?.[size]?.discountPrice || ""}
                            onChange={(e) => updateVolumeDiscountPrice(size, e.target.value)}
                            className="mt-1"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Stock</Label>
                    <Input type="number" value={form.stock} onChange={(e) => updateField("stock", Number(e.target.value))} />
                  </div>
                  <div className="grid gap-2">
                    <Label>Style</Label>
                    <Select value={form.style} onValueChange={(v) => updateField("style", v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="traditional">Traditional</SelectItem>
                        <SelectItem value="contemporary">Contemporary</SelectItem>
                        <SelectItem value="artisanal">Artisanal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <Switch checked={form.isFeatured} onCheckedChange={(v) => updateField("isFeatured", v)} />
                    <Label>Featured</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={form.isNewArrival} onCheckedChange={(v) => updateField("isNewArrival", v)} />
                    <Label>New Arrival</Label>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>Visibility</Label>
                  <Select value={form.status} onValueChange={(v) => updateField("status", v as Product["status"])}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSave}>{editing ? "Save Changes" : "Create Product"}</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {legacyProducts.length > 0 && (
        <div className="flex flex-col gap-4 rounded-lg border border-accent/40 bg-accent/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-foreground">Move {legacyProducts.length} product image sets to Storage</p>
            <p className="mt-1 text-sm text-muted-foreground">This one-time conversion will make product pages and admin updates much faster.</p>
          </div>
          <Button onClick={() => void migrateImagesToStorage()} disabled={migratingImages || loading}>
            {migratingImages ? `Moving images ${migrationProgress}/${legacyProducts.length}...` : "Move images to Storage"}
          </Button>
        </div>
      )}

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-lg border border-border bg-card shadow-sm overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="hidden md:table-cell">Category</TableHead>
              <TableHead>Price</TableHead>
              <TableHead className="hidden md:table-cell">Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Loading products...</TableCell>
              </TableRow>
            )}
            {!loading && error && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-destructive">{error}</TableCell>
              </TableRow>
            )}
            {!loading && !error && filtered.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    {p.images[0] && (
                      <img src={p.images[0]} alt={p.name} className="h-10 w-10 rounded-md object-cover" />
                    )}
                    <div>
                      <p className="font-body text-sm font-semibold text-foreground">{p.name}</p>
                      <p className="font-body text-xs text-muted-foreground md:hidden capitalize">{p.category}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell capitalize text-muted-foreground">{p.category}</TableCell>
                <TableCell className="font-semibold">GH₵{p.price.toFixed(2)}</TableCell>
                <TableCell className="hidden md:table-cell">
                  <span className={p.stock <= 5 ? "text-destructive font-medium" : "text-muted-foreground"}>{p.stock}</span>
                </TableCell>
                <TableCell>
                  <Badge variant={p.status === "published" ? "default" : "secondary"} className="gap-1">
                    {p.status === "published" ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    {p.status === "published" ? "Live" : "Draft"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(p)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id, p.name)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !error && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No products found</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </motion.div>
    </div>
  );
}
