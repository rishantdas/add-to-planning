// export-products.js
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import * as XLSX from "xlsx";

/** ======== CONFIG (edit as needed) ======== */
const TABLE_NAME = process.env.DDB_PRODUCTS_TABLE || "Catalogues";
const GSI_NAME = process.env.DDB_DATE_INDEX || "date-index"; // your GSI with PK: company, SK: date
// Attribute names in your table:
const PK_ATTR = "company";
const SK_ATTR = "date";

/** ======== AWS SDK SETUP ======== */
const ddb = new DynamoDBClient({
  region: process.env.AWS_REGION || "ap-south-1",
});
const doc = DynamoDBDocumentClient.from(ddb, {
  marshallOptions: { removeUndefinedValues: true },
});

/** ======== HELPERS ======== */

// Optional hook — replace with your real stock check if needed
function isProductInStock(sku) {
  // TODO: wire to your inventory source if available
  return false;
}

// Build the exact columns & mapping you shared
function mapProductToExcelRow(product) {
  const fabric1 = product.fabric && product.fabric[0] ? product.fabric[0] : null;
  const fabric2 = product.fabric && product.fabric[1] ? product.fabric[1] : null;

  const accessoriesDetails =
    product.accessories && product.accessories.length > 0
      ? product.accessories
          .map(
            (acc) =>
              `${acc.typeName}: ${
                acc.colorData?.map((cd) => cd.variantName).join(", ") || "N/A"
              }`
          )
          .join("; ")
      : "No accessories";

  const otherDetails =
    product.extraData && product.extraData.length > 0
      ? product.extraData
          .map((extra) => `${extra.extraDetails}: ${extra.used} ${extra.unit}`)
          .join("; ")
      : "No other details";

  const accessoriesOtherDetails = `${accessoriesDetails} | ${otherDetails}`;

  const colors =
    product.fabric && product.fabric.length > 0
      ? product.fabric.map((f) => f.colorName).join(", ")
      : "";

  // Extract existing SKU from barcode (e.g., "TP3423#TP3509" -> "TP3423")
  let existingSKU = "";
  if (product.barcode && product.barcode.includes("#")) {
    const barcodeParts = product.barcode.split("#");
    if (barcodeParts.length >= 2) {
      const extractedSKU = barcodeParts[0];
      if (extractedSKU !== product.SKU) {
        existingSKU = extractedSKU;
      }
    }
  }

  return {
    "Created Date": product.date || "",
    "Product Image": product.imageURL || "",
    SKU: product.SKU || "",
    "Existing SKU": existingSKU,
    "Pattern ID": product.patternId || "",
    Type: product.type || "",
    "NEW PATTERN/EXISTING PATTERN": product.patternType || "",
    "SUB BRAND": product.subBrand || "",
    "Current Status": product.currentStatus || "",
    "Accessories/Other Details": accessoriesOtherDetails,
    "Pattern Status": product.patternStatus || "",
    "Approved Status": product.approveStatus || "",
    "Fabric 1": fabric1 ? `${fabric1.fabricName} ` : "",
    "Fabric 1 Color": fabric1 ? fabric1.colorName || "" : "",
    "Fabric 1 Consumption": fabric1
      ? `${fabric1.consumption} ${fabric1.unit}`
      : "",
    "Fabric 2": fabric2
      ? `${fabric2.fabricName} (${fabric2.consumption} ${fabric2.unit})`
      : "",
    "Fabric 2 Color": fabric2 ? fabric2.colorName || "" : "",
    "Fabric 2 Consumption": fabric2
      ? `${fabric2.consumption} ${fabric2.unit}`
      : "",
    Color: colors,
    "Product Link": product.productLink || "",
    "Upload/Not Uploaded": isProductInStock(product.SKU) ? "Uploaded" : "Not Uploaded",
  };
}

/**
 * Query your GSI: company = :company AND #date BETWEEN :from AND :to
 * - company: e.g., "FIRST_PROD"
 * - from/to: strings like "2025-10-30", "2025-11-11" (YYYY-MM-DD)
 * NOTE: This assumes `date` is stored as a string sortable lexicographically (YYYY-MM-DD).
 */
async function queryByCompanyAndDate({ company, from, to, pageLimit = 100 }) {
  const results = [];
  let lastKey = undefined;

  do {
    const res = await doc.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        IndexName: GSI_NAME,
        KeyConditionExpression: `#pk = :company AND #sk BETWEEN :from AND :to`,
        ExpressionAttributeNames: {
          "#pk": "company",
          "#sk": "date",
          
        },
        ExpressionAttributeValues: {
          ":company": "FIRST_PROD",
          ":from": "2022-01-01",
          ":to": "2026-02-05",
        },
        Limit: pageLimit,
        ExclusiveStartKey: lastKey,
      })
    );

    if (res.Items?.length) results.push(...res.Items);
    lastKey = res.LastEvaluatedKey;
  } while (lastKey);

  return results;
}

/** Create and write the Excel file */
function writeToExcel(rows, outPath = "products_last3months.xlsx") {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Products");
  XLSX.writeFile(wb, outPath);
  return outPath;
}

/** ======== MAIN ======== */
/**
 * CLI usage examples:
 * node export-products.js --company FIRST_PROD --from 2025-10-30 --to 2025-11-11
 * node export-products.js --company FIRST_PROD --months 3
 *
 * If you pass --months N, it will compute [today - N months, today].
 */
function parseArgs() {
  const argv = process.argv.slice(2);
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].replace(/^--/, "");
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : "true";
      args[key] = val;
    }
  }
  return args;
}

function toYMD(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

(async () => {
  try {
    const args = parseArgs();
    const company = args.company || "FIRST_PROD";

    let from = args.from;
    let to = args.to;
    if (args.months) {
      const months = parseInt(args.months, 10) || 3;
      const end = new Date();
      const start = new Date();
      start.setMonth(start.getMonth() - months);
      from = from || toYMD(start);
      to = to || toYMD(end);
    }

    if (!from || !to) {
      console.error(
        "Provide --from YYYY-MM-DD and --to YYYY-MM-DD, or use --months N"
      );
      process.exit(1);
    }

    console.log(
      `Querying ${TABLE_NAME}/${GSI_NAME} where ${PK_ATTR}='${company}' and ${SK_ATTR} BETWEEN '${from}' AND '${to}'...`
    );
    const items = await queryByCompanyAndDate({ company, from, to });

    if (!items.length) {
      console.log("No products found in the given range.");
      process.exit(0);
    }

    // Map to your exact Excel shape
    const excelRows = items.map(mapProductToExcelRow);

    const out = writeToExcel(excelRows, `products_${company}_${from}_to_${to}.xlsx`);
    console.log(`✅ Wrote ${excelRows.length} rows to ${out}`);
  } catch (err) {
    console.error("Error:", err?.message || err);
    process.exit(1);
  }
})();

