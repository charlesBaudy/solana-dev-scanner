/**
 * Moralis API All-Time-High (ATH) Finder (TypeScript)
 *
 * This script fetches the complete historical price data for a given
 * Solana token mint address from the Moralis API and identifies the
 * highest price (ATH) and the date it occurred.
 *
 * This is a 2-step process:
 * 1. Find all pairs for the token address.
 * 2. Get the OHLCV (historical) data for the best pair.
 *
 * Requirements:
 * 1. Node.js v18 or newer (for native fetch).
 * 2. A Moralis API Key.
 * 3. TypeScript and ts-node: `npm install -g typescript ts-node`
 *
 * How to Use:
 * 1. Save this file as `get_ath.ts`.
 * 2. Get a free API key from moralis.io
 * 3. Replace 'YOUR_MORALIS_KEY_HERE' with your actual API key.
 * 4. Run from your terminal:
 * ts-node get_ath.ts [TOKEN_MINT_ADDRESS]
 *
 * Example (Wrapped SOL):
 * ts-node get_ath.ts So11111111111111111111111111111111111111112
 *
 * Example (Jito):
 * ts-node get_ath.ts jtojtomepa8beP8AuQc6eXtfNgtWMvHrbJ2Tkn3fc
 */

// --- Configuration ---

// ! IMPORTANT: Replace 'YOUR_MORALIS_KEY_HERE' with your Moralis API key
const MORALIS_API_KEY: string = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IjAwY2U0NTY0LTRhMTUtNDUxMi04ODJmLWVlOGE4MDFhYmRlNiIsIm9yZ0lkIjoiNDgwODA4IiwidXNlcklkIjoiNDk0NjU0IiwidHlwZUlkIjoiMDQ2MjJjOWUtNDdjOC00N2JjLTgzNWMtODA1NDBjMzgyYmM0IiwidHlwZSI6IlBST0pFQ1QiLCJpYXQiOjE3NjI4ODI2MzAsImV4cCI6NDkxODY0MjYzMH0.8sdrB2o6Xq2zlAM0SnfsKUcYRP9PnLqSiwniVCrKqE8';

// Default token to query if none is provided (Example: Wrapped SOL)
const DEFAULT_MINT_ADDRESS: string =
  '6MBgtK4bnmrawFnvFLyGCfdgrgN6T4Cvyqk19PNbpump';

// We want to find the pair with the most common quote tokens, in order
//  of preference.
const PREFERRED_QUOTE_TOKENS: string[] = [
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'So11111111111111111111111111111111111111112', // SOL
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
];

// --- Type Definitions for Moralis API ---

interface MoralisToken {
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
}

interface MoralisPair {
  pairAddress: string;
  baseToken: string;
  quoteToken: string;
  pairLabel: string;
  pair: MoralisToken[] // [base, quote]
}

interface MoralisPairsResponse {
  pairs: MoralisPair[];
}

interface MoralisOHLCVCandle {
  timestamp: string;
  open: string; // open
  high: string; // high
  low: string; // low
  close: string; // close
  volume: string; // volume
}

interface MoralisOHLCVResponse {
  result: MoralisOHLCVCandle[];
}

interface MoralisErrorResponse {
  message?: string;
}

// --- End of Type Definitions ---

/**
 * Step 1: Find the best trading pair for the given token mint.
 * We prefer pairs against USDC, SOL, or USDT.
 * @param {string} mintAddress - The mint address of the Solana token.
 * @param {string} apiKey - The Moralis API key.
 * @returns {Promise<MoralisPair | null>} The best pair object, or null if not found.
 */
async function findBestPair(
  mintAddress: string,
  apiKey: string
): Promise<MoralisPair | null> {
  console.log(`[Step 1/2] Finding best pair for ${mintAddress}...`);
  const url = `https://solana-gateway.moralis.io/token/mainnet/${mintAddress}/pairs`;

  try {
    const response: Response = await fetch(url, {
      headers: {
        'X-API-Key': apiKey,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorBody = (await response.json()) as MoralisErrorResponse;
      console.error(
        `[Step 1/2] API Error (${response.status}): Failed to find pairs.`
      );
      console.error('Error Body:', errorBody.message || errorBody);
      return null;
    }

    const data = (await response.json()) as MoralisPairsResponse;

    if (!data.pairs || data.pairs.length === 0) {
      console.log('[Step 1/2] No trading pairs found for this token.');
      return null;
    }

    // Sort pairs by our preferred quote tokens
    const sortedPairs = data.pairs.sort((a, b) => {
      const aIndex = PREFERRED_QUOTE_TOKENS.indexOf(a.quoteToken);
      const bIndex = PREFERRED_QUOTE_TOKENS.indexOf(b.quoteToken);

      // Both are not in our preferred list, no change
      if (aIndex === -1 && bIndex === -1) return 0;
      // 'a' is not preferred, 'b' is
      if (aIndex === -1) return 1;
      // 'b' is not preferred, 'a' is
      if (bIndex === -1) return -1;
      // Both are preferred, sort by preference order (lower index is better)
      return aIndex - bIndex;
    });

    const bestPair: MoralisPair = sortedPairs[0] as MoralisPair;
    console.log(
      `[Step 1/2] Found best pair: $${bestPair.pairLabel} (Pair Address: ${bestPair.pairAddress})`
    );
    return bestPair;
  } catch (error: any) {
    console.error('[Step 1/2] Error finding pair:', error.message);
    return null;
  }
}

/**
 * Step 2: Fetches the ATH for a given token pair address.
 * @param {MoralisPair} pair - The pair object from findBestPair.
 * @param {string} apiKey - The Moralis API key.
 */
async function getTokenATH(pair: MoralisPair, apiKey: string): Promise<void> {
  console.log(`[Step 2/2] Fetching OHLCV data for pair ${pair.pairAddress}...`);

  const yearInSeconds = 31536000;

  const now = Math.round(Date.now() / 1000); // in seconds
  console.log("🚀 ~ getTokenATH ~ now:", now)
  const oneYearAgo = now - yearInSeconds;
  console.log("🚀 ~ getTokenATH ~ oneYearAgo:", oneYearAgo)

  // Use '1D' (daily) timeframe to get all history
  const url = `https://solana-gateway.moralis.io/token/mainnet/pairs/${pair.pairAddress}/ohlcv?timeframe=1d&fromDate=${oneYearAgo}&toDate=${now}&currency=usd`;

  try {
    const response: Response = await fetch(url, {
      headers: {
        'X-API-Key': apiKey,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      const errorBody = (await response.json()) as MoralisErrorResponse;
      console.error(
        `[Step 2/2] API Error (${response.status}): Failed to get OHLCV data.`
      );
      console.error('Error Body:', errorBody.message || errorBody);
      return;
    }

    const data = (await response.json()) as MoralisOHLCVResponse;
    console.log("🚀 ~ getTokenATH ~ data:", data)

    if (!data.result || data.result.length === 0) {
      console.log('[Step 2/2] No historical price data found for this pair.');
      return;
    }

    const candles: MoralisOHLCVCandle[] = data.result;
    console.log(`[Step 2/2] Data success. Found ${candles.length} items.`);

    // Iterate through all candles to find the highest "h" (high) price
    let ath: number = 0;
    let athTimestamp: string = '';

    for (const candle of candles) {
      // Prices from Moralis are strings, so we must parse them
      const highPrice: number = parseFloat(candle.high);
      if (highPrice > ath) {
        ath = highPrice;
        athTimestamp = candle.timestamp;
      }
    }

    if (ath === 0) {
      console.log('[Step 2/2] Could not determine ATH. No prices found.');
      return;
    }

    // Moralis timestamps are in ISO 8601 format (e.g., "2024-10-20T00:00:00.000Z")
    const athDate: string = new Date(athTimestamp).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });

    // --- Display Results ---
    console.log('\n--- 🚀 All-Time High (ATH) Found! (via Moralis) ---');
    console.log(`  Token: ${pair.pair[0]?.tokenName} (${pair.pair[0]?.tokenSymbol})`);
    console.log(`  Pair: ${pair.pairLabel}`);
    console.log(
      `  ATH Price: $${ath.toLocaleString('en-US', {
        maximumFractionDigits: 10,
      })}`
    );
    console.log(`  Date: ${athDate} (Timestamp: ${athTimestamp})`);
    console.log('----------------------------------------------------');
  } catch (error: any) {
    console.error(
      '[Step 2/2] An error occurred during the script execution:',
      error.message
    );
  }
}

// --- Script Execution ---

async function main() {
  if (MORALIS_API_KEY === 'YOUR_MORALIS_KEY_HERE') {
    console.error(
      '\x1b[31m%s\x1b[0m', // Adds red color
      'Error: Please update the MORALIS_API_KEY variable with your API key.'
    );
    return;
  }

  const mintToQuery: string = process.argv[2] || DEFAULT_MINT_ADDRESS;

  if (!mintToQuery) {
    console.error('Please provide a token mint address.');
    console.log('Usage: ts-node get_ath.ts [TOKEN_MINT_ADDRESS]');
    return;
  }

  // Step 1: Find the best pair
  const bestPair: MoralisPair | null = await findBestPair(
    mintToQuery,
    MORALIS_API_KEY
  );

  // Step 2: Get the ATH if a pair was found
  if (bestPair) {
    await getTokenATH(bestPair, MORALIS_API_KEY);
  } else {
    console.log('Could not find a suitable trading pair to get ATH from.');
  }
}

main();