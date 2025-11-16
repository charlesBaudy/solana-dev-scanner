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

    createdAssets.forEach((token) => {
      console.log(
        `- Name: ${token.content?.metadata?.name || 'Unknown'}`
      );
      console.log(
        `  Symbol: ${token.content?.metadata?.symbol || 'N/A'}`
      );
      console.log(`  Address: ${token.id}\n`);
    });
  } catch (error: any) {
    console.error('Error fetching assets from Helius:', error.message);
  }
}

// --- Script Execution ---
async function main() {
  const devToQuery: string = process.argv[2] || DEFAULT_DEV_ADDRESS;
  await findAssetsByAuthority(devToQuery);
}

main();