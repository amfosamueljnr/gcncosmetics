import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Heart, ShoppingBag } from "lucide-react";
import type { Product } from "@/services/products";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { toast } from "@/hooks/use-toast";

interface ProductCardProps {
  product: Product;
  index?: number;
}

export default function ProductCard({ product, index = 0 }: ProductCardProps) {
  const { addItem } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const wishlisted = isInWishlist(product.id);
  const [activeImage, setActiveImage] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const images = product.images.filter(Boolean);

  const showImage = (index: number) => {
    if (images.length === 0) return;
    setActiveImage((index + images.length) % images.length);
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(distance) < 35 || images.length < 2) return;
    event.preventDefault();
    showImage(activeImage + (distance < 0 ? 1 : -1));
  };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const size = product.sizes[0] ?? "";
    addItem(product, size);
    toast({ title: "Added to bag", description: size ? `${product.name} - ${size}` : product.name });
  };

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.id);
    toast({
      title: wishlisted ? "Removed from wishlist" : "Added to wishlist",
      description: product.name,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.5, delay: index * 0.08, type: "spring", bounce: 0.2 }}
    >
      <Link to={`/product/${product.id}`} className="group block">
        <div className="rounded-card bg-card shadow-card hover-lift overflow-hidden">
          <div
            className="relative aspect-[3/4] overflow-hidden rounded-t-card"
            onTouchStart={(event) => { touchStartX.current = event.touches[0].clientX; }}
            onTouchEnd={handleTouchEnd}
          >
            {images[activeImage] ? (
              <img
                src={images[activeImage]}
                alt={`${product.name} image ${activeImage + 1} of ${images.length}`}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-secondary text-sm text-muted-foreground">No image</div>
            )}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous product image"
                  onClick={(event) => { event.preventDefault(); event.stopPropagation(); showImage(activeImage - 1); }}
                  className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 opacity-100 shadow-card transition sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next product image"
                  onClick={(event) => { event.preventDefault(); event.stopPropagation(); showImage(activeImage + 1); }}
                  className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 opacity-100 shadow-card transition sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5 rounded-full bg-foreground/35 px-2 py-1">
                  {images.map((_, index) => (
                    <span key={index} className={`h-1.5 w-1.5 rounded-full ${index === activeImage ? "bg-white" : "bg-white/50"}`} />
                  ))}
                </div>
              </>
            )}
            <div className="absolute inset-0 flex items-end justify-between p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={handleAddToCart}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-card shadow-card-hover"
                aria-label="Add to bag"
              >
                <ShoppingBag className="h-4 w-4 text-foreground" />
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={handleToggleWishlist}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-card shadow-card-hover"
                aria-label="Toggle wishlist"
              >
                <Heart
                  className={`h-4 w-4 transition-colors ${wishlisted ? "fill-accent text-accent" : "text-foreground"}`}
                />
              </motion.button>
            </div>
            {product.isNewArrival && (
              <span className="label-uppercase absolute left-3 top-3 rounded-sm bg-accent px-2 py-1 text-[10px] text-accent-foreground">
                New
              </span>
            )}
            {product.originalPrice && (
              <span className="label-uppercase absolute right-3 top-3 rounded-sm bg-primary px-2 py-1 text-[10px] text-primary-foreground">
                {Math.round((1 - product.price / product.originalPrice) * 100)}% Off
              </span>
            )}
          </div>
          <div className="p-4">
            <h3 className="font-body text-sm font-medium text-foreground leading-tight">{product.name}</h3>
            <div className="mt-1 flex items-center gap-2">
              <span className="price-text font-body text-sm font-semibold text-foreground">
                GH₵{product.price.toFixed(2)}
              </span>
              {product.originalPrice && (
                <span className="price-text text-xs text-muted-foreground line-through">
                  GH₵{product.originalPrice.toFixed(2)}
                </span>
              )}
            </div>
            {product.stockStatus === "low-stock" && (
              <p className="mt-1 text-xs text-accent font-medium">Few left</p>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
