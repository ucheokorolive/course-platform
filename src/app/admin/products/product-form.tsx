import type { Product } from "@prisma/client";

/** Shared create/edit form. Price is entered in major units (e.g. naira). */
export function ProductForm({
  action, product, courses, selected, submit,
}: {
  action: (fd: FormData) => Promise<void>;
  product?: Product;
  courses: { id: string; title: string }[];
  selected?: string[];
  submit: string;
}) {
  return (
    <form action={action} className="card space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label">Name</label><input name="name" defaultValue={product?.name} className="input" required placeholder="e.g. Complete Course: Lifetime Access" /></div>
        <div><label className="label">Short description</label><input name="description" defaultValue={product?.description} className="input" /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label className="label">Pricing</label>
          <select name="priceType" defaultValue={product?.priceType ?? "ONE_TIME"} className="input">
            <option value="ONE_TIME">One-time payment</option>
            <option value="SUBSCRIPTION">Subscription</option>
          </select>
        </div>
        <div><label className="label">Price</label><input name="amount" defaultValue={product ? product.amount / 100 : ""} className="input" required inputMode="decimal" placeholder="25000" /></div>
        <div>
          <label className="label">Currency</label>
          <select name="currency" defaultValue={product?.currency ?? "NGN"} className="input">
            {["NGN", "GHS", "KES", "ZAR", "USD"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Billing (subscriptions)</label>
          <select name="interval" defaultValue={product?.interval ?? "MONTHLY"} className="input">
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
            <option value="YEARLY">Yearly</option>
          </select>
        </div>
      </div>
      <div className="w-48">
        <label className="label">Free trial days (subscriptions)</label>
        <input name="trialDays" type="number" min="0" defaultValue={product?.trialDays ?? 0} className="input" />
      </div>
      <fieldset>
        <legend className="label">Courses unlocked by this product (pick several for a bundle)</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {courses.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="courseIds" value={c.id} defaultChecked={selected?.includes(c.id)} /> {c.title}
            </label>
          ))}
          {courses.length === 0 && <p className="text-sm text-slate-500">Create a course first.</p>}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={product?.active ?? true} /> On sale
      </label>
      <button className="btn-primary">{submit}</button>
    </form>
  );
}
