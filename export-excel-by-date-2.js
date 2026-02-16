// ======================================================================
// export_fp_products.js  (Node.js v16+)
// ======================================================================

import fetch from "node-fetch";
import readline from "readline";
import * as XLSX from "xlsx";

// ---------------- Input Prompt ------------------
const ask = (q) =>
  new Promise((res) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(q, (ans) => {
      rl.close();
      res(ans.trim());
    });
  });

// --------------- API CALL (With Pagination) ------------------
async function fetchAllFPProducts(startDate, endDate) {
  let items = [];
  let lastKey = null;
  let keepGoing = true;

  while (keepGoing) {
    const payload = {
      Limit: 100,
      start_date: startDate,
      end_date: endDate,
      ...(lastKey && { LastEvaluatedKey: lastKey }),
    };

    const response = await fetch(
      "https://illfkzon7d.execute-api.ap-south-1.amazonaws.com/beta/firstProduction/get_all_fp_products",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );

    const data = await response.json();

    if (data.statusCode !== 200) {
      console.error("API Error:", data);
      throw new Error("Failed fetching FP products.");
    }

    items = items.concat(data.items || data.data || []);
    lastKey = data.LastEvaluatedKey || null;
    keepGoing = !!lastKey;
  }

  return items;
}

// ---------------- Excel Formatter ------------------
function buildExcelRows(products) {
  return products.map((product) => {
    // ---------------- FABRICS ----------------
    const fabrics = Array.isArray(product.fabric) ? product.fabric : [];

    const fabric1 = fabrics[0] || null;
    const fabric2 = fabrics[1] || null;

    // ---------------- ACCESSORIES ----------------
    const accessoriesDetails =
      product.accessories?.length > 0
        ? product.accessories
            .map(
              (acc) =>
                `${acc.category || acc.typeName || "Accessory"}: ${
                  acc.sku || ""
                } (${acc.consumption || ""} ${acc.UOM || ""})`
            )
            .join("; ")
        : "No accessories";

    // ---------------- EXTRA DETAILS ----------------
    const otherDetails =
      product.extraData?.length > 0
        ? product.extraData
            .map(
              (extra) =>
                `${extra.extraDetails || ""}: ${extra.used || ""} ${
                  extra.unit || ""
                }`
            )
            .join("; ")
        : "No other details";

    const accessoriesOtherDetails =
      accessoriesDetails + " | " + otherDetails;

    // ---------------- COLORS ----------------
    const colors = fabrics.length
      ? fabrics.map((f) => f.colorName || "").join(", ")
      : "";

    // ---------------- EXISTING SKU LOGIC ----------------
    let existingSKU = "";
    if (product.barcode?.includes("#")) {
      const extracted = product.barcode.split("#")[0];
      if (extracted !== product.SKU) existingSKU = extracted;
    }

    // ---------------- UPLOAD/ NOT UPLOADED ----------------
    const uploadedStatus =
      product.gs1pk === "fprod#published"
        ? "Uploaded"
        : "Not Uploaded";

    // ---------------- RETURN ROW ----------------
    return {
      "Created Date": product.date || "",
      "Product Image": product.imageURL || "",
      SKU: product.SKU || "",
      "Existing SKU": existingSKU,
      "Pattern ID": product.patternId || "",
      Type: product.type || product.Type || "", // FIXED
      "NEW PATTERN/EXISTING PATTERN": product.patternType || "",
      "SUB BRAND": product.subBrand || "",
      "Current Status": product.currentStatus || "",
      "Accessories/Other Details": accessoriesOtherDetails,
      "Pattern Status": product.patternStatus || "",
      "Approved Status": product.approveStatus || "",

      // Fabric 1
      "Fabric 1": fabric1 ? fabric1.fabricName || "" : "",
      "Fabric 1 Color": fabric1 ? fabric1.colorName || "" : "",
      "Fabric 1 Consumption": fabric1
        ? `${fabric1.consumption || ""} ${fabric1.unit || ""}`
        : "",

      // Fabric 2
      "Fabric 2": fabric2 ? fabric2.fabricName || "" : "",
      "Fabric 2 Color": fabric2 ? fabric2.colorName || "" : "",
      "Fabric 2 Consumption": fabric2
        ? `${fabric2.consumption || ""} ${fabric2.unit || ""}`
        : "",

      Color: colors,
      "Product Link": product.productLink || "",
      "Upload/Not Uploaded": uploadedStatus,
    };
  });
}

// ---------------- Export to Excel ------------------
function exportToExcel(rows, startDate, endDate) {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows);

  XLSX.utils.book_append_sheet(workbook, sheet, "FP Products");

  const filename = `FP_Products_${startDate.replace(
    /\//g,
    "-"
  )}_to_${endDate.replace(/\//g, "-")}.xlsx`;

  XLSX.writeFile(workbook, filename);
  console.log(`\n✅ Excel created: ${filename}`);
}

// ---------------- Main Runner ------------------
(async () => {
  console.log("======= FP PRODUCTS EXPORT TOOL =======\n");

  const start = await ask("Enter Start Date (DD/MM/YYYY): ");
  const end = await ask("Enter End Date (DD/MM/YYYY): ");

  console.log("\n📡 Fetching products...");
  const products = await fetchAllFPProducts(start, end);

  console.log(`📦 Total products fetched: ${products.length}`);

  console.log("📄 Building Excel data...");
  const rows = buildExcelRows(products);

  console.log("📝 Exporting Excel...");
  exportToExcel(rows, start, end);

  console.log("\n🎉 Done!\n");
})();
// ======================================================================
// export_associated_products.js  (Node.js v16+ or Node 18+)
// ======================================================================

// ======================================================================
// export_associated_products.js
// ======================================================================

// import fetch from "node-fetch";
// import * as XLSX from "xlsx";

// const API_URL =
//   "https://illfkzon7d.execute-api.ap-south-1.amazonaws.com/beta/firstProduction/firstProduction_get_asscociatedProducts";

// // ----------- FIXED: API CALL WITH BODY PARSE ------------
// async function fetchAssociatedProducts() {
//   const response = await fetch(API_URL, {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({}),
//   });

//   const raw = await response.json();

//   if (response.status !== 200 || raw.statusCode !== 200) {
//     console.error("API Error:", raw);
//     throw new Error("Failed fetching associated products");
//   }

//   // REAL DATA is inside raw.body (string)
//   const parsed = JSON.parse(raw.body);
//   return parsed;
// }

// // ----------- BUILD EXCEL ROWS ------------
// function buildExcelRows(apiData) {
//   return Object.entries(apiData).map(([patternId, details]) => {
//     const associated = Array.isArray(details.associated_products)
//       ? details.associated_products
//       : [];

//     const fabrics = Array.isArray(details.fabric) ? details.fabric : [];

//     const fabricStrings = fabrics.map((f) => {
//       return `${f.fabricName || ""} (${f.colorName || ""}) - ${
//         f.consumption ?? ""
//       } ${f.unit || ""}`;
//     });

//     return {
//       SKU: patternId,
//       "Associated Products": associated.join(", "),
//       Fabrics: fabricStrings.join("; "),
//     };
//   });
// }

// // ----------- EXPORT EXCEL ------------
// function exportToExcel(rows) {
//   const workbook = XLSX.utils.book_new();
//   const sheet = XLSX.utils.json_to_sheet(rows);

//   XLSX.utils.book_append_sheet(workbook, sheet, "Associated Products");

//   const filename = "Associated_Products.xlsx";
//   XLSX.writeFile(workbook, filename);

//   console.log(`\n✅ Excel created: ${filename}`);
// }

// // ----------- MAIN RUNNER ------------
// (async () => {
//   try {
//     console.log("📡 Fetching associated product mapping...");
//     const apiData = await fetchAssociatedProducts();

//     console.log("📄 Building Excel rows...");
//     const rows = buildExcelRows(apiData);

//     console.log("📝 Exporting Excel...");
//     exportToExcel(rows);

//     console.log("\n🎉 Done! Excel generated successfully.\n");
//   } catch (err) {
//     console.error("❌ Error:", err.message);
//   }
// })();
