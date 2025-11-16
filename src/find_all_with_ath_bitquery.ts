/**
 * RELIABLE Token Finder (Helius API)
 *
 * This script uses the Helius 'getAssetsByAuthority' method,
 * which is the correct and reliable way to find all tokens
 * where a given wallet is the Update Authority (the "dev").
 *
 * How to Use:
 * 1. Get a free Helius API key.
 * 2. Run:
 * ts-node find_all_helius.ts [DEV_WALLET_ADDRESS]
 */

// --- Configuration ---
const HELIUS_API_KEY = "427a9062-a907-4b85-947f-c5bad7cf8052";
const HELIUS_API_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;
const DEFAULT_DEV_ADDRESS: string =
  "AccjANPb36AF55J2YBKQ3d6CUnnEPcaYCL9WWx2Nns3z"; // Replace with a dev wallet

const BITQUERY_API_KEY: string =
  "ory_at_vE4aEKi24LxPzM1iRuJxP0Rne91WKqG-CUEKbeppZ14.Z5VyMRA0ueiheOjoc7RMhdVzdlezOVy3v3tMPaEo5j4"; // ! IMPORTANT: Replace with your BitQuery API key

const BITQUERY_GRAPHQL_ENDPOINT = "https://streaming.bitquery.io/graphql";

// We want to find the pair with the most common quote tokens, in order
//  of preference.
const PREFERRED_QUOTE_TOKENS: string[] = [
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'So11111111111111111111111111111111111111112', // SOL
  '11111111111111111111111111111111', // SOL (native)
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
];

// ---------------------

interface HeliusAsset {
  id: string; // The token's mint address
  content?: {
    metadata?: {
      name?: string;
      symbol?: string;
    };
  };
}

// --- Type Definitions for Helius API ---
interface HeliusTokenSupplyResponse {
  jsonrpc: string;
  result: {
    context: {
      slot: number;
    };
    value: {
      amount: string;
      decimals: number;
      uiAmount: number;
      uiAmountString: string;
    };
  };
  id: string;
}

// --- Type Definitions for BitQuery API ---
interface BitQueryATHResponse {
  data: {
    Solana: {
      DEXTradeByTokens: {
        max: number;
        ATH_Marketcap: number;
      }[];
    };
  };
}

// --- End of Type Definitions ---

async function getTokenSupply(tokenAddress: string): Promise<number | null> {
  console.log(`[Helius] Fetching token supply for ${tokenAddress}...`);

  try {
    const response = await fetch(HELIUS_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "my-id",
        method: "getTokenSupply",
        params: [tokenAddress],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[Helius] API Error (${response.status}):`, errorBody);
      return null;
    }

    const data: HeliusTokenSupplyResponse = await response.json();
    return data.result.value.uiAmount;
  } catch (error: any) {
    console.error("[Helius] Error fetching token supply:", error);
    return null;
  }
}

async function getATHWithBitQuery(
  tokenAddress: string,
  apiKey: string,
  totalSupply: number,
): Promise<{ ath: number; athMarketcap: number } | null> {
  console.log(`[BitQuery] Fetching ATH for ${tokenAddress}...`);

  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const sinceDate = oneYearAgo.toISOString().split(".")[0] + "Z";

  const query = `
      {
        Solana(dataset: combined) {
          DEXTradeByTokens(
            limitBy: {by: Trade_Currency_MintAddress, count: 1}
            where: {
              Trade: {
                Currency: {MintAddress: {in: ["${tokenAddress}"]}},
                Side: {Currency: {MintAddress: {in: ["${PREFERRED_QUOTE_TOKENS.join('","')}"]}}}
              },
              Block: {Time: {since: "${sinceDate}"}}
            }
          ) {
            max: quantile(of: Trade_PriceInUSD, level: 1.0)
            ATH_Marketcap: calculate(expression: "$max * ${totalSupply}")
          }
        }
      }
    `;

  try {
    const response = await fetch(BITQUERY_GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query,
        variables: {}, // Empty variables object as per the curl example
      }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        console.error(
          `[BitQuery] API Error (401): Unauthorized. Please check your API key.`, 
        );
      } else {
        const errorBody = await response.text();
        console.error(`[BitQuery] API Error (${response.status}):`, errorBody);
      }
      return null;
    }

    const data: BitQueryATHResponse = await response.json();

    if (
      !data.data ||
      !data.data.Solana ||
      !data.data.Solana.DEXTradeByTokens ||
      data.data.Solana.DEXTradeByTokens.length === 0
    ) {
      console.log("[BitQuery] No historical price data found for this token.");
      return null;
    }

    const ath = data.data.Solana.DEXTradeByTokens[0]?.max ?? -1;
    const athMarketcap =
      data.data.Solana.DEXTradeByTokens[0]?.ATH_Marketcap ?? -1;

    if ([0, -1].includes(ath) || [0, -1].includes(athMarketcap)) {
      console.log("[BitQuery] Could not determine ATH.");

      return null;
    }

    return { ath, athMarketcap };
  } catch (error: any) {
    console.error("[BitQuery] Error fetching ATH:", error);

    return null;
  }
}

async function findAssetsByAuthority(wallet: string) {
  console.log(`Searching for assets where wallet is authority: ${wallet}...
`);
  const createdAssets: HeliusAsset[] = [];
  let page = 1;
  let hasMore = true;

  try {
    while (hasMore) {
      console.log(`Fetching page ${page}...`);

      const response = await fetch(HELIUS_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "my-id",
          method: "getAssetsByCreator",
          params: {
            creatorAddress: wallet,
            page: page,
            limit: 1000,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      if (data.error) {
        throw new Error(data.error.message);
      }

      const assets: HeliusAsset[] = data.result.items;
      if (assets.length > 0) {
        createdAssets.push(...assets);
      }

      if (assets.length < 1000) {
        hasMore = false;
      } else {
        page++;
      }
    }

    console.log("\n--- Done! ---");
    console.log(`Found a total of ${createdAssets.length} assets:`);

    const results: any[] = [];

    for (const token of createdAssets) {
      const name = token.content?.metadata?.name || "Unknown";
      const symbol = token.content?.metadata?.symbol || "N/A";
      const address = token.id;

      const totalSupply = await getTokenSupply(token.id);
      if (totalSupply) {
        const athData = await getATHWithBitQuery(
          token.id,
          BITQUERY_API_KEY,
          totalSupply,
        );

        if (athData) {
          results.push({
            Name: name,
            Symbol: symbol,
            Address: address,
            "ATH Price (BitQuery)": `$${athData.ath.toLocaleString("en-US", {
              maximumFractionDigits: 10,
            })}`,
            "ATH Marketcap (BitQuery)": `$${athData.athMarketcap.toLocaleString(
              "en-US",
              {
                maximumFractionDigits: 0,
              },
            )}`,
          });
        }
      }
    }
    console.table(results);
  } catch (error: any) {
    console.error("Error fetching assets from Helius:", error.message);
  }
}

// --- Script Execution ---
async function main() {
  if (BITQUERY_API_KEY === "YOUR_BITQUERY_API_KEY") {
    console.error(
      "\x1b[31m%s\x1b[0m", // Adds red color
      "Error: Please update the BITQUERY_API_KEY variable with your API key.",
    );
    return;
  }

  const devToQuery: string = process.argv[2] || DEFAULT_DEV_ADDRESS;
  await findAssetsByAuthority(devToQuery);
}

main();