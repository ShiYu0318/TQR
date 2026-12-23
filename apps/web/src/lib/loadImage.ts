/** decode a picture the viewer picked; rejects when it is not one the browser can read. Frees the file's URL either way. */
export async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      // an SVG without a size of its own decodes to nothing drawable
      img.onload = () => (img.width && img.height ? resolve(img) : reject(new Error("empty image")));
      img.onerror = () => reject(new Error("cannot decode"));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
