// update-one-sku.js

const AWS = require("aws-sdk");
const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");

// ---- AWS CONFIG ----
// Make sure this region matches your DynamoDB region
AWS.config.update({ region: "ap-south-1" });

const dynamodb = new AWS.DynamoDB.DocumentClient();

const TABLE_NAME = "Catalogues";
const COMPANY = "FIRST_PROD";
const INDEX_NAME = "SKU-index";
const CSV_FILE = "Untitled spreadsheet - Sheet1 (4).csv"; // change if your CSV name is different

async function main() {
  try {
    const csvPath = path.join(__dirname, CSV_FILE);
    const skus = await readCsv(csvPath);

    if (skus.length === 0) {
      console.log("❌ No SKUs found in CSV");
      return;
    }

    // ✅ Take all SKUs starting from index 3
    const remainingSkus = skus;

    // console.log(`🔁 Processing ${remainingSkus.length} SKUs starting from index 3:`);
    console.log(remainingSkus);

    for (const sku of remainingSkus) {
      console.log(`\n🔎 Processing SKU: ${sku}`);

      const items = await searchBySku(sku);

      if (!items || items.length === 0) {
        console.log(`❌ SKU not found in DynamoDB: ${sku}`);
        continue;
      }

      const original = items[0];
      const updated = updateProduct(original);

      await saveToDynamo(updated);

      // save each updated item so you can inspect them
      fs.writeFileSync(
        path.join(__dirname, `tempo-updated-${sku}.json`),
        JSON.stringify(updated, null, 2)
      );

      console.log(`✅ Updated and saved: ${sku}`);
    }

    // const sku=remainingSkus[0];
    // console.log(`\n🔎 Processing SKU: ${sku}`) ;
    //  const items = await searchBySku(sku);
    //    if (!items || items.length === 0) {
    //     console.log(`❌ SKU not found in DynamoDB: ${sku}`);
        
    //   }
    //     const original = items[0];
    //   const updated = updateProduct(original);

    //   await saveToDynamo(updated);
    //       fs.writeFileSync(
    //     path.join(__dirname, `tempo-updated-${sku}.json`),
    //     JSON.stringify(updated, null, 2)
    //   );

    //   console.log(`✅ Updated and saved: ${sku}`);
    

    console.log(`\n🎉 DONE — Updated ${remainingSkus.length} items.`);

  } catch (err) {
    console.error("🔥 Error:", err);
  }
}

// -------------------------------------
// READ CSV (takes the first column as SKU)
// -------------------------------------
function readCsv(filePath) {
  return new Promise((resolve, reject) => {
    const skus = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on("data", (row) => {
        // Take the first column value as SKU
        const sku = Object.values(row)[0];
        if (sku) skus.push(String(sku).trim());
      })
      .on("end", () => resolve(skus))
      .on("error", reject);
  });
}

// -------------------------------------
// QUERY DYNAMODB BY SKU (GSI: SKU-index)
// -------------------------------------
async function searchBySku(sku) {
  const params = {
    TableName: TABLE_NAME,
    IndexName: INDEX_NAME,
    KeyConditionExpression: "#c = :company AND #s = :skuValue",
    ExpressionAttributeNames: {
      "#c": "company",
      "#s": "SKU",
    },
    ExpressionAttributeValues: {
      ":company": COMPANY,
      ":skuValue": sku,
    },
  };

  const result = await dynamodb.query(params).promise();
  return result.Items || [];
}

// -------------------------------------
// UPDATE THE PRODUCT OBJECT
// -------------------------------------
function updateProduct(prod) {
  const now = new Date().toISOString();

  // The new status we want
  const readyStatus = {
    completedAt: now,
    isDone: true,
    name: "READY_FOR_PRODUCTION",
  };

  // Clone / update statusList
  const statusList = Array.isArray(prod.statusList) ? [...prod.statusList] : [];
  const idx = statusList.findIndex((s) => s.name === "READY_FOR_PRODUCTION");

  if (idx !== -1) {
    statusList[idx] = readyStatus;
  } else {
    statusList.push(readyStatus);
  }

  // ✅ Also update lastUpdatedStatus so it matches the latest status
  return {
    ...prod,
    currentStatus: "READY_FOR_PRODUCTION",
    gs1pk: "fprod#published",
     gs1sk: now,
    lastUpdated: now,
    UPLOAD_TO_SHOPIFY: true,
    statusList,
    lastUpdatedStatus: readyStatus,
  };
}

// -------------------------------------
// SAVE BACK TO DYNAMODB (full overwrite)
// -------------------------------------
async function saveToDynamo(item) {
  const params = {
    TableName: TABLE_NAME,
    Item: item,
  };
  await dynamodb.put(params).promise();
}

// run the script
main();
