import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({ region: "ap-south-1" });
const doc = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

const TABLE_NAME = "Catalogues";
const INDEX_NAME = "SKU-index";

// ✅ Your SKUs array
const skus  =  [
  "DR11130","TP11106","TP11318","TP11319","TP11109","TP11320","TP11321","TP11118","TP11322","TP11323",
  "TP11012","TP11324","TP11325","ST11000","TP10863","ST10633","ST11326","TP11180","TP11327","TP11147",
  "DR11131","DR11370","DR11140","DR11114","DR11328","DR11329","DR11115","DR11330","TP11024","TP11331",
  "TP11332","TP11027","DR10998","DR11333","TP11003","TP1502","TP10919","TP11334","TP11335","WC10635",
  "TP10641","TP11336","TP11337","ST10336","TP11105","TP11338","TP11011","TP11369","DR11013","DR11433",
  "DR11346","DR11347","WC11015","WC11371","DR11009","DR11348","DR11349","DR10979","DR11350","DR11351",
  "ST10980","TP10947","TP10947","TP10917","TP11367","TP11368","TP11141","DR11107","DR11364","DR11365",
  "TP11112","TP11363","DR11116","DR11361","DR11362","TP11117","TP11360","DR11031","TP11037","TP11041",
  "DR11045","DR11014","DR11366","TP11021","TP11358","TP11359","TP11026","TP10434","TP11379","TP11380",
  "TP10490","TP11375","TP11376","TP11028","ST11004","ST11357","DR10988","DR11355","DR11356","TR10704",
  "TR11381","TP10705","TP11378","ST10951","TP10952","TP10903","TP11353","TP11354","DR10906","TP10908",
  "DR10909","ST10912","ST11344","ST11345","TP10433","TP11382","TP10587","DR10854","TP10494","DR10498",
  "TP10871","TP11342","TP11343","ST10828","TP10459","TP11373","DR10838","DR11372","WC11008","WC11389",
  "SK10708","SK11377","DR10712","DR10822","DR11340","DR11341","TP10698","TP10610","ST10589","DR10502",
  "TP11423","TP11431","TP11432","TP11434","TP11435","TP11030","TP11421","TP11422","TP11424",
  "DR11425","DR11426","DR11427","ST11428","ST11429","ST11430"
];


 // replace with your list

async function updateCountForSKU(sku) {
  // 1️⃣ Query item from GSI
  const res = await doc.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      IndexName: INDEX_NAME,
      KeyConditionExpression: "#company = :company AND #sku = :sku",
      ExpressionAttributeNames: {
        "#company": "company",
        "#sku": "SKU",
      },
      ExpressionAttributeValues: {
        ":company": "FIRST_PROD",
        ":sku": sku,
      },
      Limit: 1,
    })
  );

  if (!res.Items || res.Items.length === 0) {
    console.log(`❌ SKU NOT FOUND: ${sku}`);
    return { sku, updated: false };
  }

  const item = res.Items[0];

  // 2️⃣ Update using MAIN TABLE keys (company + barcode)
  await doc.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: {
        company: item.company,
        barcode: item.barcode, // ✅ IMPORTANT FIX
      },
      UpdateExpression: "SET #count = :count",
      ExpressionAttributeNames: {
        "#count": "count",
      },
      ExpressionAttributeValues: {
        ":count": 1,
      },
      ReturnValues: "UPDATED_NEW",
    })
  );

  console.log(`✅ Updated SKU ${sku}: count = 1`);
  return { sku, updated: true };
}

async function main() {
  let updated = 0;
  let failed = 0;

  for (const sku of skus) {
    try {
      const result = await updateCountForSKU(sku);
      if (result.updated) updated++;
      else failed++;
    } catch (err) {
      console.error(`🚨 Failed for SKU ${sku}:`, err?.message || err);
      failed++;
    }
  }

  console.log("\n✅ DONE");
  console.log("Updated:", updated);
  console.log("Failed:", failed);
}

main();
