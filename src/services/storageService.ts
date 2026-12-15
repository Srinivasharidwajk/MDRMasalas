import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

function fileToCompressedDataUrl(file: File, maxSide = 450): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadProductImage(file: File, productId: string): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Image must be smaller than 8 MB.');
  if (!storage) {
    return fileToCompressedDataUrl(file);
  }
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const imageRef = ref(storage, `products/${productId}/${Date.now()}-${safeName}`);
    const result = await uploadBytes(imageRef, file, { contentType: file.type });
    return await getDownloadURL(result.ref);
  } catch {
    // Fallback when Firebase Storage bucket is not initialized yet so image still saves in Firestore
    return fileToCompressedDataUrl(file);
  }
}
