import ProductsAdmin from "../../../components/ProductsAdmin";

export const dynamic = "force-dynamic";

export default function ProductsPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Products</h1>
          <p className="subtitle">
            Add products, change prices and maintain outside costs. Every change is queued for the shop PC.
          </p>
        </div>
      </div>
      <ProductsAdmin />
    </>
  );
}
