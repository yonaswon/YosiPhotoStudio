/**
 * Studio icons come from the desktop "Admin Yosi Studio Controller" resources
 * (extracted into /public/studio-icons). Logical names keep components free of
 * file name knowledge.
 */
export const studioIcons = {
  // Sidebar
  products: "nbiMaintain_LargeImage.png",
  sales: "prop_sale_1.png",
  cash: "prop_sale_1.png",
  salesReport: "prop_003-sales.png",
  stock: "prop_001-stock.png",
  changes: "prop_003-sales.png",
  changePassword: "nbiChangePwd_LargeImage.png",
  preferences: "nbiPreferences_LargeImage.png",
  users: "nbiUsers_LargeImage.png",
  integrations: "nbiPreferences_LargeImage.png",
  payments: "bbiSalesPrint_LargeGlyph.png",

  // Products ribbon
  newProduct: "bbiNewProduct_Glyph.png",
  editProduct: "bbiEditProduct_Glyph.png",
  deleteProduct: "bbiDeleteProduct_Glyph.png",
  showProducts: "bbiShowProducts_Glyph.png",
  clearProducts: "bbiClearProducts_Glyph.png",

  // Sales ribbon
  showSales: "bbiSalesShow_Glyph.png",
  clearSales: "bbiClearSalesDoc_Glyph.png",
  clearSalesAlt: "bbiClearSales_Glyph.png",
  refreshSales: "bbiSalesRefresh_Glyph.png",
  complete: "bbiSalesComplete_Glyph.png",
  viewPhoto: "bbiSalesViewPhoto_Glyph.png",
  printSlip: "bbiSalesPrint_Glyph.png",
  addCustomer: "bbiNewCustomer_Glyph.png",

  // Sales report ribbon
  clearReport: "bbiClearSalesReport_Glyph.png",
  srExcel: "bbiSRToExcel_Glyph.png",
  srPdf: "bbiSRToPdf_Glyph.png",
  srCsv: "bbiSRToCsv_Glyph.png",

  // Stock ribbon
  showStock: "bbiShowStock_Glyph.png",
  refreshStock: "bbiRefreshStock_Glyph.png",
  clearStock: "bbiClearStock_Glyph.png",
  addStock: "bbiAddStock_Glyph.png",
  adjustStock: "bbiAddStock_Glyph.png",
  stockExcel: "bbiStockToExcel_Glyph.png",
  stockPdf: "bbiStockToPdf_Glyph.png",
  stockCsv: "bbiStockToCsv_Glyph.png",

  // Generic
  refresh: "bbiSalesRefresh_Glyph.png",
  lock: "prop_lock.png",
};

export function studioIconUrl(name) {
  const file = studioIcons[name];
  return file ? `/studio-icons/${file}` : null;
}
