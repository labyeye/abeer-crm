import { forwardRef } from "react";
import logo from "../../images/logo.png";

interface InventoryItem {
  _id: string;
  name: string;
  sku: string;
  category: string;
  subcategory?: string;
  brand?: string;
  model?: string;
  description?: string;
  condition?: string;
  location?: {
    warehouse?: string;
    shelf?: string;
    bin?: string;
  };
  branch?: { name?: string; code?: string };
  buyingMethod?: string;
  quantity?: number;
  minQuantity?: number;
  unit?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  supplier?: { name?: string; contact?: string };
  purchaseDate?: string;
  warrantyExpiry?: string;
  status?: string;
  tags?: string[];
  notes?: string;
  createdAt?: string;
}

interface InventoryPDFProps {
  items: InventoryItem[];
  branch?: { name?: string } | null;
}

const InventoryPDFTemplate = forwardRef<HTMLDivElement, InventoryPDFProps>(
  ({ items, branch }, ref) => {
    const formatDate = (dateStr?: string) => {
      if (!dateStr) return "-";
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    };

    return (
      <div
        ref={ref}
        className="bg-white p-6 font-sans text-black"
        style={{ width: "210mm", minHeight: "297mm", fontSize: "10px" }}
      >
        <div className="flex justify-between items-start mb-4">
          <div className="flex items-center">
            <img
              src={logo}
              alt="Company Logo"
              className="h-20 w-20 mr-3 object-contain"
            />
            <div>
              <div className="font-bold text-[12px]">
                Abeer Motion Picture Pvt. Ltd.
              </div>
              <div className="text-[9px]">
                DRB MALL, Mothijheel, Muzaffarpur, Bihar
              </div>
              <div className="text-[9px]">Phone: +91 9835654377</div>
            </div>
          </div>

          <div className="text-right text-[10px]">
            <div className="font-semibold">Inventory Export</div>
            {branch && <div>Branch: {branch.name}</div>}
            <div>Prepared On: {formatDate(new Date().toISOString())}</div>
          </div>
        </div>

        <div className="border border-black mb-3 overflow-auto">
          <table
            className="w-full border-collapse"
            style={{ borderSpacing: 0 }}
          >
            <thead>
              <tr>
                <th className="border border-black px-2 py-1 text-[9px]">
                  SKU
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Name
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Category
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Brand / Model
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Qty
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Unit
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Min Qty
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Purchase Price
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Selling Price
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Location
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Supplier
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Purchase Date
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Warranty Expiry
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Status
                </th>
                <th className="border border-black px-2 py-1 text-[9px]">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it._id}>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.sku || "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.name}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.category}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.brand || "-"} {it.model ? `/ ${it.model}` : ""}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px] text-right">
                    {it.quantity ?? "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.unit || "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.minQuantity ?? "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px] text-right">
                    {it.purchasePrice
                      ? `₹ ${Number(it.purchasePrice).toLocaleString("en-IN")}`
                      : "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px] text-right">
                    {it.sellingPrice
                      ? `₹ ${Number(it.sellingPrice).toLocaleString("en-IN")}`
                      : "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {[
                      it.location?.warehouse,
                      it.location?.shelf,
                      it.location?.bin,
                    ]
                      .filter(Boolean)
                      .join(" / ") || "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.supplier?.name || "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {formatDate(it.purchaseDate)}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {formatDate(it.warrantyExpiry)}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.status || "-"}
                  </td>
                  <td className="border border-black px-2 py-1 text-[9px]">
                    {it.notes || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="fixed inset-0 flex items-center justify-center pointer-events-none opacity-10">
          <img src={logo} alt="Watermark" className="w-96 h-96" />
        </div>
      </div>
    );
  },
);

InventoryPDFTemplate.displayName = "InventoryPDFTemplate";

export default InventoryPDFTemplate;
