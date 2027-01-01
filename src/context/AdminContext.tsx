import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getAdminSession, isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Product, Category, Order } from "@/services/products";
import { fetchCategories, fetchOrders, fetchProducts, productToRow } from "@/services/products";

interface AdminContextType {
  products: Product[];
  categories: Category[];
  orders: Order[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addProduct: (product: Omit<Product, "id">) => Promise<void>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addCategory: (category: Omit<Category, "count">) => Promise<void>;
  updateCategory: (slug: string, updates: Partial<Category>) => Promise<void>;
  deleteCategory: (slug: string) => Promise<void>;
  updateOrderStatus: (id: string, status: Order["status"]) => Promise<void>;
  getPublishedProducts: () => Product[];
  stats: {
    totalRevenue: number;
    totalOrders: number;
    totalCustomers: number;
    totalProducts: number;
  };
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return "Unable to load store data.";
}

function isRlsStackDepthError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const details = error as { code?: unknown; message?: unknown };
  return details.code === "54001" || (typeof details.message === "string" && /stack depth limit exceeded/i.test(details.message));
}

function isStatementTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const details = error as { code?: unknown; message?: unknown };
  return details.code === "57014" || (typeof details.message === "string" && /statement timeout/i.test(details.message));
}

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [dashboardStats, setDashboardStats] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    totalCustomers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!isSupabaseConfigured) {
        throw new Error("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart the app.");
      }

      const { isAdmin } = await getAdminSession();
      let productsData: Product[];
      let categoriesData: Category[];
      try {
        [productsData, categoriesData] = await Promise.all([
          fetchProducts(isAdmin),
          fetchCategories(isAdmin),
        ]);
      } catch (err) {
        // Keep the storefront available for admin sessions until the database
        // migration that fixes recursive admin RLS policies has been applied.
        if (!isAdmin || (!isRlsStackDepthError(err) && !isStatementTimeoutError(err))) throw err;
        [productsData, categoriesData] = await Promise.all([
          fetchProducts(false),
          fetchCategories(false),
        ]);
      }
      setProducts(productsData);
      setCategories(categoriesData);

      if (isAdmin) {
        const [
          ordersData,
          { count: totalOrders },
          { data: paidCustomerRows },
          { data: revenueRows },
        ] = await Promise.all([
          fetchOrders(),
          supabase.from("orders").select("*", { count: "exact", head: true }).in("status", ["paid", "shipped", "delivered"]),
          supabase.from("orders").select("customer_id").in("status", ["paid", "shipped", "delivered"]),
          supabase.from("orders").select("total").in("status", ["paid", "shipped", "delivered"]),
        ]);
        const statsError = [totalOrders, paidCustomerRows, revenueRows].find((result) => result.error)?.error;
        if (statsError) throw statsError;
        setOrders(ordersData);
        setDashboardStats({
          totalRevenue: revenueRows?.reduce((sum, order) => sum + Number(order.total), 0) ?? 0,
          totalOrders: totalOrders ?? 0,
          totalCustomers: new Set((paidCustomerRows ?? []).map((order) => order.customer_id)).size,
        });
      } else {
        setOrders([]);
        setDashboardStats({ totalRevenue: 0, totalOrders: 0, totalCustomers: 0 });
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const categoryIdForSlug = useCallback(
    async (slug: string) => {
      const existing = categories.find((category) => category.slug === slug);
      if (existing?.id) return existing.id;

      const { data, error: categoryError } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", slug)
        .single();

      if (categoryError || !data) throw categoryError ?? new Error("Category not found.");
      return data.id as string;
    },
    [categories]
  );

  const addProduct = useCallback(
    async (product: Omit<Product, "id">) => {
      const categoryId = await categoryIdForSlug(product.category);
      const { error: insertError } = await supabase
        .from("products")
        .insert(productToRow(product, categoryId))
        .select("id")
        .single();
      if (insertError) throw insertError;
      await refresh();
    },
    [categoryIdForSlug, refresh]
  );

  const updateProduct = useCallback(
    async (id: string, updates: Partial<Product>) => {
      const current = products.find((product) => product.id === id);
      if (!current) throw new Error("Product not found.");
      const next = { ...current, ...updates };
      const categoryId = await categoryIdForSlug(next.category);
      const row = productToRow(next, categoryId);
      const imagesUnchanged = current.images.length === next.images.length
        && current.images.every((image, index) => image === next.images[index]);
      const { images, ...rowWithoutImages } = row;
      const payload = imagesUnchanged ? rowWithoutImages : { ...rowWithoutImages, images };
      const { error: updateError } = await supabase
        .from("products")
        .update(payload)
        .eq("id", id)
        .select("id")
        .single();

      if (updateError) throw updateError;
      await refresh();
    },
    [categoryIdForSlug, products, refresh]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      const { error: deleteError } = await supabase.from("products").update({ is_active: false }).eq("id", id);
      if (deleteError) throw deleteError;
      await refresh();
    },
    [refresh]
  );

  const addCategory = useCallback(
    async (category: Omit<Category, "count">) => {
      const { error: insertError } = await supabase.from("categories").insert({
        name: category.name,
        slug: category.slug,
      });
      if (insertError) throw insertError;
      await refresh();
    },
    [refresh]
  );

  const updateCategory = useCallback(
    async (slug: string, updates: Partial<Category>) => {
      const { error: updateError } = await supabase
        .from("categories")
        .update({ name: updates.name, slug: updates.slug })
        .eq("slug", slug);
      if (updateError) throw updateError;
      await refresh();
    },
    [refresh]
  );

  const deleteCategory = useCallback(
    async (slug: string) => {
      const { error: deleteError } = await supabase.from("categories").delete().eq("slug", slug);
      if (deleteError) throw deleteError;
      await refresh();
    },
    [refresh]
  );

  const updateOrderStatus = useCallback(
    async (id: string, status: Order["status"]) => {
      const { error: updateError } = await supabase.from("orders").update({ status }).eq("id", id);
      if (updateError) throw updateError;
      await refresh();
    },
    [refresh]
  );

  const getPublishedProducts = useCallback(() => {
    return products.filter((product) => product.status === "published");
  }, [products]);

  const stats = useMemo(() => {
    return {
      totalRevenue: dashboardStats.totalRevenue,
      totalOrders: dashboardStats.totalOrders,
      totalCustomers: dashboardStats.totalCustomers,
      totalProducts: products.length,
    };
  }, [dashboardStats, products]);

  return (
    <AdminContext.Provider
      value={{
        products,
        categories,
        orders,
        loading,
        error,
        refresh,
        addProduct,
        updateProduct,
        deleteProduct,
        addCategory,
        updateCategory,
        deleteCategory,
        updateOrderStatus,
        getPublishedProducts,
        stats,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be inside AdminProvider");
  return ctx;
}
