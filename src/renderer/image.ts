import type { TopicImage } from './model/types';

const MAX_INPUT = 15 * 1024 * 1024;
const MAX_SIDE = 1200;

/**
 * Lê uma imagem escolhida pelo usuário e a reduz para no máximo 1200 px no maior lado,
 * para o arquivo .smind não crescer demais. PNG/GIF/WebP com transparência continuam PNG;
 * o resto vira JPEG.
 */
export async function readImageFile(file: File): Promise<TopicImage> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error('Use uma imagem PNG, JPEG, GIF ou WebP.');
  if (file.size > MAX_INPUT) throw new Error('A imagem passa de 15 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    const keepAlpha = file.type !== 'image/jpeg';
    const src = canvas.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', 0.86);
    // Fotos grandes em PNG ficam pesadas: se passar de ~1,5 MB, tenta JPEG.
    const finalSrc = keepAlpha && src.length > 2_000_000 ? canvas.toDataURL('image/jpeg', 0.86) : src;
    return { src: finalSrc, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}
