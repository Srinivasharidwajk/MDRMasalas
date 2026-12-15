import { useEffect, useState } from 'react';
import type { Product } from './data';
import mdrLogoImg from './assets/mdr-logo.png';

type ProductVisualProps = {
  product: Product;
  showTag?: boolean;
};

export function ProductVisual({ product, showTag = false }: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [product.imageUrl]);

  const src = product.imageUrl.trim();
  const hasImage = Boolean(src) && !failed;

  return (
    <div className="product-visual">
      {hasImage ? (
        <img
          src={src}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="pack-placeholder">
          <img className="pack-logo-img" src={mdrLogoImg} alt="MDR Spices & Masalas" />
          <span className="pack-decoration">✺ · ✺</span>
          <strong>{product.name.replace(' Masala', '').replace(' Kebab', '')}</strong>
          <small>AUTHENTIC BLEND</small>
        </div>
      )}
      {showTag && (
        <span className="product-tag">
          {product.category.replace(' Masalas', '').replace(' Mixes', '')}
        </span>
      )}
    </div>
  );
}
