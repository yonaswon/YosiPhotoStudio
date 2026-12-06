import CategoriesAdmin from "../../../components/CategoriesAdmin";

export const dynamic = "force-dynamic";

export default function CategoriesPage() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Categories & units</h1>
          <p className="subtitle">
            The category list behind every product filter. Rename an entry once and the matching products follow.
          </p>
        </div>
      </div>
      <CategoriesAdmin />
    </>
  );
}
