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
const HELIUS_API_KEY = '427a9062-a907-4b85-947f-c5bad7cf8052';
const HELIUS_API_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;
const DEFAULT_DEV_ADDRESS: string =
  'AccjANPb36AF55J2YBKQ3d6CUnnEPcaYCL9WWx2Nns3z'; // Replace with a dev wallet

const BIRDEYE_API_KEY: string = '66474efa7b2a453c8970fa744e96ffe2'; // ! IMPORTANT: Replace with your BirdEye API key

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

// --- Type Definitions for BirdEye API ---
interface BirdEyeOHLCVResponse {
    data: {
      items: {
        address: string;
        unixTime: number;
        value: number;
      }[];
    };
    success: boolean;
  }
  
  // --- End of Type Definitions ---

  async function getATHWithBirdEye(tokenAddress: string, apiKey: string): Promise<{ ath: number; athDate: string } | null> {
    console.log(`[BirdEye] Fetching ATH for ${tokenAddress}...`);
  
    const now = Math.floor(Date.now() / 1000);
    const oneYearAgo = now - 31536000; // 1 year in seconds
  
    const url = `https://public-api.birdeye.so/defi/history_price?address=${tokenAddress}&address_type=token&type=1D&time_from=${oneYearAgo}&time_to=${now}`;
  
    try {
      const response = await fetch(url, {
        headers: {
          'X-API-KEY': apiKey,
          'Accept': 'application/json',
        },
      });
  
      if (!response.ok) {
        const errorBody = await response.json();
        console.error(`[BirdEye] API Error (${response.status}):`, errorBody);
        return null;
      }
  
      const data: BirdEyeOHLCVResponse = await response.json();
  
      if (!data.success || !data.data || !data.data.items || data.data.items.length === 0) {
        console.log('[BirdEye] No historical price data found for this token.');
        return null;
      }
  
      let ath = 0;
      let athTimestamp = 0;
  
      for (const item of data.data.items) {
        if (item.value > ath) {
          ath = item.value;
          athTimestamp = item.unixTime;
        }
      }
  
      if (ath === 0) {
        console.log('[BirdEye] Could not determine ATH.');
        return null;
      }
  
      const athDate = new Date(athTimestamp * 1000).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      });
  
      return { ath, athDate };
    } catch (error: any) {
      console.error('[BirdEye] Error fetching ATH:', error.message);
      return null;
    }
  }

async function findAssetsByAuthority(wallet: string) {
  console.log(`Searching for assets where wallet is authority: ${wallet}...\n`);
  const createdAssets: HeliusAsset[] = [];
  let page = 1;
  let hasMore = true;

  try {
    while (hasMore) {
      console.log(`Fetching page ${page}...`);

      const response = await fetch(HELIUS_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'my-id',
          method: 'getAssetsByCreator',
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

    console.log('\n--- Done! ---');
    console.log(`Found a total of ${createdAssets.length} assets:`);

    for (const token of createdAssets) {
        console.log(
          `- Name: ${token.content?.metadata?.name || 'Unknown'}`
        );
        console.log(
          `  Symbol: ${token.content?.metadata?.symbol || 'N/A'}`
        );
        console.log(`  Address: ${token.id}\n`);

        const athData = await getATHWithBirdEye(token.id, BIRDEYE_API_KEY);
        if (athData) {
            console.log(
                `  ATH Price (BirdEye): $${athData.ath.toLocaleString('en-US', {
                  maximumFractionDigits: 10,
                })}`
              );
              console.log(`  ATH Date: ${athData.athDate}`);
        }
        console.log('----------------------------------------------------');
        await new Promise(resolve => setTimeout(resolve, 1000)); // 1-second delay
      }

  } catch (error: any) {
    console.error('Error fetching assets from Helius:', error.message);
  }
}

// --- Script Execution ---
async function main() {
    if (BIRDEYE_API_KEY === 'YOUR_BIRDEYE_API_KEY') {
        console.error(
          '\x1b[31m%s\x1b[0m', // Adds red color
          'Error: Please update the BIRDEYE_API_KEY variable with your API key.'
        );
        return;
      }

  const devToQuery: string = process.argv[2] || DEFAULT_DEV_ADDRESS;
  await findAssetsByAuthority(devToQuery);
}

main();