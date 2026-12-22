import { createMutation, createQuery } from "react-query-kit";
import { queryClient } from "@/lib/query-client";
import type { Product, ProductImage, ProductSummary } from "@/lib/types";
import {
  type CreateProductPayload,
  ProductsRequests,
  type UpdateProductPayload,
} from "@/requests/products.requests";

export const useProducts = createQuery<ProductSummary[]>({
  queryKey: ["products", "list"],
  fetcher: () => ProductsRequests.listProducts(),
});

export const useProduct = createQuery<Product, string>({
  queryKey: ["products", "detail"],
  fetcher: (id) => ProductsRequests.readProduct(id),
});

function invalidateList(): void {
  queryClient.invalidateQueries({ queryKey: useProducts.getKey() });
}

/** Um envio de foto pode terminar no meio do salvamento: vale a foto mais nova. */
async function storeSaved(saved: Product): Promise<void> {
  const queryKey = useProduct.getKey(saved.id);
  // Uma leitura que saiu antes do salvamento traria a versão antiga de volta.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Product>(queryKey, (current) =>
    current && current.updatedAt > saved.updatedAt
      ? { ...saved, images: current.images }
      : saved,
  );
  invalidateList();
}

/**
 * Das respostas de foto só entram as fotos. O resto pode ter mudado em outra aba,
 * e guardar a `revision` nova esconderia essa mudança de quem está editando.
 */
async function storeImages(product: Product): Promise<void> {
  const queryKey = useProduct.getKey(product.id);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Product>(queryKey, (current) =>
    current
      ? { ...current, images: product.images, updatedAt: product.updatedAt }
      : product,
  );
  invalidateList();
}

/** Tira do cache um produto excluído, depois que a tela dele fecha. */
export function forgetProduct(id: string): void {
  queryClient.removeQueries({ queryKey: useProduct.getKey(id) });
}

export const useCreateProduct = createMutation({
  mutationFn: (payload: CreateProductPayload) =>
    ProductsRequests.createProduct(payload),
  onSuccess: storeSaved,
});

export const useUpdateProduct = createMutation({
  mutationFn: ({ id, ...payload }: UpdateProductPayload & { id: string }) =>
    ProductsRequests.updateProduct(id, payload),
  onSuccess: storeSaved,
});

export const useDeleteProduct = createMutation({
  mutationFn: (id: string) => ProductsRequests.deleteProduct(id),
  onSuccess: (_result, id) => {
    queryClient.setQueryData<ProductSummary[]>(useProducts.getKey(), (list) =>
      list?.filter((product) => product.id !== id),
    );
    invalidateList();
  },
});

export const useAddImage = createMutation({
  mutationFn: ({ id, file }: { id: string; file: File }) =>
    ProductsRequests.addImage(id, file),
  onSuccess: storeImages,
});

export const useArrangeImages = createMutation({
  /** `change` recebe as fotos do momento do envio, não as da hora do clique. */
  mutationFn: ({
    id,
    change,
  }: {
    id: string;
    change: (images: ProductImage[]) => ProductImage[];
  }) => {
    const current = queryClient.getQueryData<Product>(useProduct.getKey(id));
    const images = change(current?.images ?? []);
    return ProductsRequests.arrangeImages(
      id,
      images.map(({ id: imageId, alt }) => ({ id: imageId, alt })),
    );
  },
  onSuccess: storeImages,
});

export const useRemoveImage = createMutation({
  mutationFn: ({ id, imageId }: { id: string; imageId: string }) =>
    ProductsRequests.removeImage(id, imageId),
  onSuccess: storeImages,
});
